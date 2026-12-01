"""Local audio worker for Agentic OS Jarvis (faster-whisper STT, edge-tts TTS, sherpa-onnx probe).

Supports both one-shot CLI invocations and persistent JSON-line stdin/stdout mode (--serve)
so faster-whisper stays warm across turns on CPU int8.
"""

from __future__ import annotations

import argparse
import asyncio
import base64
import importlib.util
import io
import json
import os
import sys
import time
import warnings
from pathlib import Path

warnings.filterwarnings("ignore")

_WHISPER_MODELS: dict[str, object] = {}


def _sherpa_root_dir() -> Path:
    local = os.environ.get("LOCALAPPDATA", "").strip()
    base = Path(local) if local else (Path.home() / ".cache")
    return base / "hermes" / "cache" / "wakewords"


def _probe_capabilities() -> dict:
    mods = {
        name: (importlib.util.find_spec(name) is not None)
        for name in ("faster_whisper", "edge_tts", "sounddevice", "sherpa_onnx", "av")
    }

    hf_cache = Path.home() / ".cache" / "huggingface" / "hub"
    whisper_cached = (
        (hf_cache / "models--Systran--faster-whisper-tiny").exists()
        or (hf_cache / "models--Systran--faster-whisper-base").exists()
        or (hf_cache / "models--openai--whisper-base").exists()
    )
    sherpa_dir = _sherpa_root_dir()
    sherpa_model = any(sherpa_dir.glob("*/tokens.txt")) if sherpa_dir.exists() else False
    return {
        "ok": True,
        "python": sys.executable,
        "modules": mods,
        "whisperBaseCached": whisper_cached,
        "whisperTinyCached": (hf_cache / "models--Systran--faster-whisper-tiny").exists(),
        "sherpaModelCached": sherpa_model,
    }


from threading import Lock

_WHISPER_LOAD_LOCK = Lock()


def _get_whisper_model(model_size: str = "tiny"):
    model_size = (model_size or "tiny").strip()
    with _WHISPER_LOAD_LOCK:
        if model_size not in _WHISPER_MODELS:
            from faster_whisper import WhisperModel

            threads = max(2, min(4, os.cpu_count() or 4))
            _WHISPER_MODELS[model_size] = WhisperModel(model_size, device="cpu", compute_type="int8", cpu_threads=threads)
        return _WHISPER_MODELS[model_size]


def _transcribe_file(audio_path: str, model_size: str = "tiny", language: str | None = None) -> dict:
    t0 = time.perf_counter()
    model = _get_whisper_model(model_size)
    kwargs = {
        "beam_size": 1,
        "vad_filter": False,
        "without_timestamps": True,
        "condition_on_previous_text": False,
    }
    if language and language.strip():
        kwargs["language"] = language.strip()
    try:
        segments, info = model.transcribe(audio_path, **kwargs)
    except Exception as exc:
        msg = str(exc)
        if "Invalid data" in msg or "1094995529" in msg:
            try:
                pcm = _decode_audio_to_16k_float32(audio_path)
                if pcm.size < 1600:
                    return {"ok": True, "text": "", "language": language or "en", "duration": 0.0, "elapsedMs": round((time.perf_counter() - t0) * 1000)}
                segments, info = model.transcribe(pcm, **kwargs)
            except Exception as inner_exc:
                raise RuntimeError(f"Unreadable audio clip ({inner_exc}); please refresh the page so the 16kHz WAV mic recorder is active.") from inner_exc
        else:
            raise
    text = " ".join((seg.text or "").strip() for seg in segments).strip()
    return {
        "ok": True,
        "text": text,
        "language": getattr(info, "language", None) or language or "en",
        "duration": round(float(getattr(info, "duration", 0.0) or 0.0), 2),
        "elapsedMs": round((time.perf_counter() - t0) * 1000),
    }


async def _edge_tts_bytes(text: str, voice: str = "en-GB-RyanNeural", rate: str = "+0%") -> bytes:
    import edge_tts

    kwargs = {"voice": voice or "en-GB-RyanNeural"}
    if rate and rate != "+0%":
        kwargs["rate"] = rate
    comm = edge_tts.Communicate(text, **kwargs)
    buf = io.BytesIO()
    async for chunk in comm.stream():
        if chunk.get("type") == "audio" and chunk.get("data"):
            buf.write(chunk["data"])
    return buf.getvalue()


async def _list_edge_voices() -> list[dict]:
    import edge_tts

    voices = await edge_tts.list_voices()
    out = []
    for v in voices:
        locale = v.get("Locale", "")
        if not locale.startswith(("en-", "ar-", "fr-")):
            continue
        out.append({
            "id": v.get("ShortName", ""),
            "name": v.get("FriendlyName", v.get("ShortName", "")),
            "locale": locale,
            "gender": v.get("Gender", ""),
        })
    return out


_SHERPA_KWS_MODEL_URL = (
    "https://github.com/k2-fsa/sherpa-onnx/releases/download/kws-models/"
    "sherpa-onnx-kws-zipformer-gigaspeech-3.3M-2024-01-01.tar.bz2"
)
_SHERPA_KWS_MODEL_DIR = "sherpa-onnx-kws-zipformer-gigaspeech-3.3M-2024-01-01"
_SHERPA_SPOTTER = None
_SHERPA_KEYWORDS_FILE = None


def _find_sherpa_model_dir() -> Path | None:
    root = _sherpa_root_dir()
    preferred = root / _SHERPA_KWS_MODEL_DIR
    if (preferred / "tokens.txt").exists():
        return preferred
    if root.exists():
        for tok in sorted(root.glob("*/tokens.txt")):
            return tok.parent
    return None


def _ensure_sherpa_model() -> Path:
    existing = _find_sherpa_model_dir()
    if existing is not None:
        return existing
    import tarfile
    import urllib.request

    root = _sherpa_root_dir()
    root.mkdir(parents=True, exist_ok=True)
    archive = root / f"{_SHERPA_KWS_MODEL_DIR}.tar.bz2"
    urllib.request.urlretrieve(_SHERPA_KWS_MODEL_URL, archive)
    try:
        with tarfile.open(archive, "r:bz2") as tf:
            try:
                tf.extractall(root, filter="data")
            except TypeError:
                tf.extractall(root)
    finally:
        if archive.exists():
            archive.unlink()
    found = _find_sherpa_model_dir()
    if found is None:
        raise RuntimeError(f"sherpa KWS model unpack failed in {root}")
    return found


def _get_sherpa_spotter():
    global _SHERPA_SPOTTER, _SHERPA_KEYWORDS_FILE
    if _SHERPA_SPOTTER is not None:
        return _SHERPA_SPOTTER
    d = _find_sherpa_model_dir()
    if d is None:
        return None
    import sentencepiece as spm
    import sherpa_onnx
    import tempfile

    sp = spm.SentencePieceProcessor(model_file=str(d / "bpe.model"))
    with open(d / "tokens.txt", "r", encoding="utf-8") as tf:
        vocab = {ln.split()[0] for ln in tf if ln.strip()}

    phrases = ["hey jarvis", "jarvis", "hey hermes"]
    kw = tempfile.NamedTemporaryFile(mode="w", suffix=".txt", prefix="agentic-kws-", delete=False, encoding="utf-8")
    for p in phrases:
        toks = [t for t in sp.encode(p.upper(), out_type=str) if t in vocab]
        if not toks:
            continue
        kw.write(" ".join(toks) + f" @{p.upper().replace(' ', '_')}\n")
    kw.close()
    _SHERPA_KEYWORDS_FILE = kw.name

    def _model_file(part: str) -> str:
        hits = sorted(d.glob(f"{part}-*[!8].onnx")) or sorted(d.glob(f"{part}-*.onnx"))
        if not hits:
            raise RuntimeError(f"sherpa KWS model file missing: {d}/{part}-*.onnx")
        return str(hits[0])

    _SHERPA_SPOTTER = sherpa_onnx.KeywordSpotter(
        tokens=str(d / "tokens.txt"),
        encoder=_model_file("encoder"),
        decoder=_model_file("decoder"),
        joiner=_model_file("joiner"),
        keywords_file=_SHERPA_KEYWORDS_FILE,
        keywords_threshold=0.20,
        num_threads=1,
    )
    return _SHERPA_SPOTTER


def _decode_audio_to_16k_float32(audio_path: str):
    import av
    import numpy as np

    chunks = []
    resampler = av.audio.resampler.AudioResampler(format="flt", layout="mono", rate=16000)
    with av.open(audio_path) as container:
        for frame in container.decode(audio=0):
            for rf in resampler.resample(frame):
                arr = rf.to_ndarray()
                chunks.append(arr.reshape(-1).astype(np.float32))
        for rf in resampler.resample(None):
            arr = rf.to_ndarray()
            chunks.append(arr.reshape(-1).astype(np.float32))
    if not chunks:
        return np.zeros((0,), dtype=np.float32)
    return np.concatenate(chunks)


def _wake_check_file(audio_path: str) -> dict:
    t0 = time.perf_counter()
    spotter = _get_sherpa_spotter()
    if spotter is None:
        stt = _transcribe_file(audio_path, "tiny", None)
        return {
            "ok": True,
            "engine": "faster_whisper",
            "sherpaReady": False,
            "keyword": "",
            "text": stt.get("text", ""),
            "elapsedMs": round((time.perf_counter() - t0) * 1000),
        }

    import numpy as np

    samples = _decode_audio_to_16k_float32(audio_path)
    if samples.size == 0:
        return {"ok": True, "engine": "sherpa_onnx", "sherpaReady": True, "keyword": "", "text": "", "elapsedMs": 0}

    pad = np.zeros(int(16000 * 0.4), dtype=np.float32)
    pcm = np.concatenate([samples, pad])
    stream = spotter.create_stream()
    stream.accept_waveform(16000, pcm)
    stream.input_finished()
    matched = ""
    while spotter.is_ready(stream):
        spotter.decode_stream(stream)
        res = spotter.get_result(stream)
        if res:
            matched = str(res).replace("_", " ").lower()
            break

    text = ""
    if matched:
        stt = _transcribe_file(audio_path, "tiny", None)
        text = stt.get("text", "")

    return {
        "ok": True,
        "engine": "sherpa_onnx",
        "sherpaReady": True,
        "keyword": matched,
        "text": text,
        "elapsedMs": round((time.perf_counter() - t0) * 1000),
    }


def _prewarm_worker() -> None:
    try:
        import numpy as np

        model = _get_whisper_model("tiny")
        segments, _ = model.transcribe(np.zeros(16000, dtype=np.float32), language="en", beam_size=1, without_timestamps=True)
        list(segments)
    except Exception:
        pass
    try:
        _get_sherpa_spotter()
    except Exception:
        pass


def _handle_request(req: dict) -> dict:
    op = req.get("op")
    if op == "status":
        return _probe_capabilities()
    if op == "stt":
        audio_path = req.get("path") or ""
        if not audio_path or not os.path.isfile(audio_path):
            return {"ok": False, "error": "Audio file not found."}
        return _transcribe_file(audio_path, req.get("model") or "tiny", req.get("language"))
    if op == "wake_prepare":
        d = _ensure_sherpa_model()
        _get_sherpa_spotter()
        caps = _probe_capabilities()
        return {"ok": True, "dir": str(d), **caps}
    if op == "wake_check":
        audio_path = req.get("path") or ""
        if not audio_path or not os.path.isfile(audio_path):
            return {"ok": False, "error": "Audio file not found."}
        return _wake_check_file(audio_path)
    if op == "tts_edge":
        text = str(req.get("text") or "").strip()
        if not text:
            return {"ok": False, "error": "Empty text."}
        raw = asyncio.run(_edge_tts_bytes(text, req.get("voice") or "en-GB-RyanNeural", req.get("rate") or "+0%"))
        return {"ok": True, "mime": "audio/mpeg", "audioBase64": base64.b64encode(raw).decode("ascii")}
    if op == "edge_voices":
        return {"ok": True, "voices": asyncio.run(_list_edge_voices())}
    if op == "ping":
        return {"ok": True, "pong": True}
    return {"ok": False, "error": f"Unknown op: {op}"}


_CANCEL_LOCK = Lock()
_CANCELLED_IDS: set[int] = set()


def _mark_cancelled(req_id) -> None:
    if req_id is None:
        return
    with _CANCEL_LOCK:
        _CANCELLED_IDS.add(req_id)
        if len(_CANCELLED_IDS) > 512:
            # Keep memory bounded while retaining recent cancellation IDs
            oldest = list(_CANCELLED_IDS)[:256]
            for old_id in oldest:
                _CANCELLED_IDS.discard(old_id)


def _consume_cancelled(req_id) -> bool:
    if req_id is None:
        return False
    with _CANCEL_LOCK:
        if req_id in _CANCELLED_IDS:
            _CANCELLED_IDS.discard(req_id)
            return True
    return False


def _serve_loop() -> int:
    import queue
    import threading

    work_q: queue.Queue = queue.Queue()

    def _stdin_reader() -> None:
        try:
            for raw_line in sys.stdin:
                line = raw_line.strip()
                if not line:
                    continue
                try:
                    req = json.loads(line)
                except Exception as exc:
                    work_q.put((None, {"_parse_error": str(exc)}))
                    continue
                if isinstance(req, dict) and req.get("op") == "cancel":
                    _mark_cancelled(req.get("cancelId"))
                    continue
                work_q.put((req.get("id") if isinstance(req, dict) else None, req))
        finally:
            work_q.put((None, None))

    threading.Thread(target=_prewarm_worker, daemon=True).start()
    threading.Thread(target=_stdin_reader, daemon=True).start()

    while True:
        req_id, req = work_q.get()
        if req is None:
            break
        try:
            if isinstance(req, dict) and "_parse_error" in req:
                res = {"ok": False, "error": req["_parse_error"]}
            elif _consume_cancelled(req_id):
                res = {"ok": False, "cancelled": True, "error": "Cancelled"}
            else:
                res = _handle_request(req)
        except Exception as exc:
            res = {"ok": False, "error": str(exc)}
        res["id"] = req_id
        sys.stdout.write(json.dumps(res, ensure_ascii=True) + "\n")
        sys.stdout.flush()
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--serve", action="store_true", help="Run persistent JSON-line worker on stdin/stdout")
    parser.add_argument("--status", action="store_true", help="Print audio capabilities JSON")
    parser.add_argument("--edge-voices", action="store_true", help="List Edge TTS voices JSON")
    args = parser.parse_args()

    if args.serve:
        return _serve_loop()
    if args.status:
        print(json.dumps(_probe_capabilities()))
        return 0
    if args.edge_voices:
        print(json.dumps({"ok": True, "voices": asyncio.run(_list_edge_voices())}))
        return 0
    parser.print_help()
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
