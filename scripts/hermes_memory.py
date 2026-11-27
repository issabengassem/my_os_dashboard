"""Read Hermes memory and write only against the revision the dashboard loaded."""
import hashlib
import json
import os
import re
import stat
import subprocess
import sys
import tempfile
from pathlib import Path

LIMIT = 102400
FILES = ("MEMORY.md", "USER.md")
ROOT = Path(os.environ.get("HERMES_HOME") or Path.home() / ".hermes") / "memories"


def read_document(file):
    try:
        with file.open("rb") as stream:
            raw = stream.read(LIMIT + 1)
        if len(raw) > LIMIT:
            return {"state": "error", "detail": "This file exceeds the 100 KB dashboard limit. Open it on the VPS."}
        return {
            "state": "ready" if raw else "empty",
            "content": raw.decode("utf-8"),
            "bytes": len(raw),
            "revision": hashlib.sha256(raw).hexdigest(),
        }
    except FileNotFoundError:
        return {"state": "missing"}
    except PermissionError:
        return {"state": "error", "detail": "Permission denied. Check the file permissions on the Hermes VPS."}
    except UnicodeDecodeError:
        return {"state": "error", "detail": "This file is not valid UTF-8. Check its encoding on the Hermes VPS."}
    except OSError:
        return {"state": "error", "detail": "The VPS could not read this file. Check its path and retry."}


def provider_status():
    try:
        result = subprocess.run(["hermes", "memory", "status"], capture_output=True, timeout=8, check=True)
        match = re.search(r"^\s*Provider:[ \t]*(.+)$", result.stdout.decode("utf-8", "replace"), re.MULTILINE)
        if match:
            return "built-in only" if match[1].strip().startswith("(none") else match[1].strip()[:120]
    except (OSError, subprocess.SubprocessError):
        pass
    return "Unknown"


def replace_file(file, content, mode):
    with tempfile.NamedTemporaryFile(dir=file.parent, delete=False) as stream:
        temporary = Path(stream.name)
        try:
            stream.write(content)
            stream.close()
            temporary.chmod(mode)
            temporary.replace(file)
        finally:
            temporary.unlink(missing_ok=True)


def write_document(name, revision):
    if name not in FILES or not re.fullmatch(r"[a-f0-9]{64}", revision):
        return {"state": "invalid"}
    content = sys.stdin.buffer.read(LIMIT + 1)
    if len(content) > LIMIT:
        return {"state": "invalid"}
    file = ROOT / name
    current = read_document(file)
    if current.get("revision") != revision:
        return {"state": "conflict"}
    try:
        mode = stat.S_IMODE(file.stat().st_mode)
        replace_file(file.with_suffix(".md.bak"), current["content"].encode("utf-8"), mode & 0o600)
        replace_file(file, content, mode)
        return {"state": "saved", "backupBytes": current["bytes"]}
    except OSError:
        return {"state": "error"}


if sys.argv[1] == "read":
    print(json.dumps({"documents": {name: read_document(ROOT / name) for name in FILES}, "provider": provider_status()}))
else:
    print(json.dumps(write_document(*sys.argv[2:4])))
