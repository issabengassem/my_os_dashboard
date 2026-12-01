// lib/voice_service.js — Unified STT (local faster-whisper + sherpa-onnx wake) + TTS (Local SAPI -> ElevenLabs -> HeyGen Free fallback)
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const readline = require('readline');
const { spawn, execFile } = require('child_process');

const WORKER_SCRIPT = path.join(__dirname, '..', 'scripts', 'voice_worker.py');

const CURATED_ELEVENLABS_VOICES = [
  { id: 'JBFqnCBsd6RMkjVDRZzb', name: 'George (British · Jarvis)', locale: 'en-GB', gender: 'Male' },
  { id: 'nPczCjzI2devNBz1zQrb', name: 'Brian (Deep & Calm)', locale: 'en-US', gender: 'Male' },
  { id: '21m00Tcm4TlvDq8ikWAM', name: 'Rachel (Clear Narrator)', locale: 'en-US', gender: 'Female' },
  { id: 'EXAVITQu4vr4xnSDxMaL', name: 'Bella (Warm & Bright)', locale: 'en-US', gender: 'Female' },
  { id: 'pNInz6obpgDQGcFmaJgB', name: 'Adam (Balanced)', locale: 'en-US', gender: 'Male' },
  { id: 'UgBBYS2sOqTuMpoF3BR0', name: 'Mark (Natural Chat)', locale: 'en-US', gender: 'Male' },
  { id: 'EkK5I93UQWFDigLMpZcX', name: 'James (Engaging & Bold)', locale: 'en-US', gender: 'Male' },
];

const CURATED_EDGE_VOICES = [
  { id: 'en-GB-RyanNeural', name: 'Ryan (British · Jarvis)', locale: 'en-GB', gender: 'Male' },
  { id: 'en-GB-SoniaNeural', name: 'Sonia (British · Clear)', locale: 'en-GB', gender: 'Female' },
  { id: 'en-US-AndrewMultilingualNeural', name: 'Andrew (US Multilingual)', locale: 'en-US', gender: 'Male' },
  { id: 'en-US-AvaMultilingualNeural', name: 'Ava (US Multilingual)', locale: 'en-US', gender: 'Female' },
  { id: 'en-US-GuyNeural', name: 'Guy (US · Crisp)', locale: 'en-US', gender: 'Male' },
  { id: 'ar-MA-JamalNeural', name: 'Jamal (Arabic Morocco)', locale: 'ar-MA', gender: 'Male' },
  { id: 'ar-MA-MounaNeural', name: 'Mouna (Arabic Morocco)', locale: 'ar-MA', gender: 'Female' },
  { id: 'fr-FR-HenriNeural', name: 'Henri (French)', locale: 'fr-FR', gender: 'Male' },
  { id: 'fr-FR-DeniseNeural', name: 'Denise (French)', locale: 'fr-FR', gender: 'Female' },
];

const CURATED_HEYGEN_VOICES = [
  { id: '330290724a1b470fb63153f34d4c0183', name: 'Annie - Lifelike (en)', locale: 'en', gender: 'female', previewUrl: '' },
  { id: '80b17a1be1594e578b92c0ddf4a37fc8', name: 'Lewis - Imaginative & Expressive (en)', locale: 'en', gender: 'male', previewUrl: '' },
  { id: 'b5c5b28db1ea408abc7d851202983bdb', name: 'Roderic - Authoritative & Refined (en)', locale: 'en', gender: 'male', previewUrl: '' },
  { id: '31001ed1e3e54c79a88458cb03ca123a', name: 'Leanne - Expressive & Earthy (en)', locale: 'en', gender: 'female', previewUrl: '' },
  { id: '84bc506c91674034aa1d32e22903f627', name: 'Deirdre - Gentle & Instructive (en)', locale: 'en', gender: 'female', previewUrl: '' },
];

function resolvePythonExecutable() {
  const candidates = [
    process.env.JARVIS_PYTHON,
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'hermes', 'hermes-agent', 'venv', 'Scripts', 'python.exe'),
    path.join(os.homedir(), 'AppData', 'Local', 'hermes', 'hermes-agent', 'venv', 'Scripts', 'python.exe'),
    'python',
  ].filter(Boolean);
  for (const candidate of candidates) {
    if (candidate === 'python' || fs.existsSync(candidate)) return candidate;
  }
  return 'python';
}

function readEnvKey(name, overrideKey) {
  if (overrideKey && typeof overrideKey === 'string' && overrideKey.trim()) return overrideKey.trim();
  if (process.env[name] && process.env[name].trim()) return process.env[name].trim();
  try {
    const envPath = path.join(__dirname, '..', '.env');
    if (fs.existsSync(envPath)) {
      const m = fs.readFileSync(envPath, 'utf8').match(new RegExp(`^${name}\\s*=\\s*(.*)$`, 'm'));
      if (m) {
        const val = m[1].replace(/^["']|["']$/g, '').trim();
        if (val) process.env[name] = val;
        return val;
      }
    }
  } catch { /* ignore */ }
  return '';
}

async function httpsRequestBuffer(urlStr, options = {}, body = null, timeoutMs = 60000) {
  const headers = Object.assign({}, options.headers || {});
  const deadline = AbortSignal.timeout(timeoutMs);
  const resp = await fetch(urlStr, {
    method: options.method || 'GET',
    headers,
    body: body || undefined,
    signal: options.signal ? AbortSignal.any([options.signal, deadline]) : deadline,
  });
  const arr = await resp.arrayBuffer();
  return {
    status: resp.status || 500,
    headers: Object.fromEntries(resp.headers.entries()),
    buffer: Buffer.from(arr),
  };
}

function createVoiceService({ mediaVoiceDir } = {}) {
  const voiceSaveDir = mediaVoiceDir || path.join(__dirname, '..', 'data', 'media', 'voice');
  let workerProc = null;
  let workerRl = null;
  let nextReqId = 1;
  const pending = new Map();
  let capabilitiesCache = null;
  const voicesCache = new Map(); // provider -> { at, voices }

  function rejectAllPending(reason) {
    for (const [, item] of pending) {
      clearTimeout(item.timer);
      item.reject(new Error(reason));
    }
    pending.clear();
  }

  function ensureWorker() {
    if (workerProc && !workerProc.killed) return workerProc;
    const py = resolvePythonExecutable();
    workerProc = spawn(py, ['-u', WORKER_SCRIPT, '--serve'], {
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
    });
    workerRl = readline.createInterface({ input: workerProc.stdout });
    workerRl.on('line', (line) => {
      let msg;
      try { msg = JSON.parse(line); } catch { return; }
      const item = pending.get(msg.id);
      if (!item) return;
      pending.delete(msg.id);
      clearTimeout(item.timer);
      if (msg.ok === false) item.reject(new Error(msg.error || 'Voice worker error'));
      else item.resolve(msg);
    });
    workerProc.stderr.on('data', () => {});
    workerProc.on('exit', (code) => {
      workerProc = null;
      workerRl = null;
      rejectAllPending(`Voice worker exited (${code ?? 'signal'})`);
    });
    workerProc.on('error', (err) => {
      workerProc = null;
      workerRl = null;
      rejectAllPending(`Voice worker failed: ${err.message}`);
    });
    return workerProc;
  }

  function callWorker(payload, timeoutMs = 45000, signal = null) {
    if (signal?.aborted) {
      return Promise.reject(new Error('Voice worker request cancelled'));
    }
    return new Promise((resolve, reject) => {
      let proc;
      try { proc = ensureWorker(); } catch (err) { return reject(err); }
      const id = nextReqId++;
      const cleanup = () => {
        clearTimeout(timer);
        if (signal && onAbort) {
          try { signal.removeEventListener('abort', onAbort); } catch {}
        }
      };
      const timer = setTimeout(() => {
        if (!pending.has(id)) return;
        pending.delete(id);
        cleanup();
        try { if (proc.stdin.writable) proc.stdin.write(JSON.stringify({ op: 'cancel', cancelId: id }) + '\n', 'utf8'); } catch {}
        reject(new Error('Voice worker request timed out'));
      }, timeoutMs);
      const onAbort = () => {
        if (!pending.has(id)) return;
        pending.delete(id);
        cleanup();
        try { if (proc.stdin.writable) proc.stdin.write(JSON.stringify({ op: 'cancel', cancelId: id }) + '\n', 'utf8'); } catch {}
        reject(new Error('Voice worker request cancelled'));
      };
      if (signal) signal.addEventListener('abort', onAbort, { once: true });
      pending.set(id, {
        resolve: (msg) => { cleanup(); resolve(msg); },
        reject: (err) => { cleanup(); reject(err); },
        timer,
      });
      proc.stdin.write(JSON.stringify({ ...payload, id }) + '\n', 'utf8');
    });
  }

  function close() {
    rejectAllPending('Voice service closed');
    if (workerProc && !workerProc.killed) {
      try { workerProc.kill(); } catch {}
    }
    workerProc = null;
  }

  async function getCapabilities(force = false) {
    if (!force && capabilitiesCache && Date.now() - capabilitiesCache.at < 60000) {
      return capabilitiesCache.data;
    }
    let workerCaps = { ok: false, modules: {}, whisperBaseCached: false, sherpaModelCached: false };
    try {
      workerCaps = await callWorker({ op: 'status' }, 10000);
    } catch (err) {
      workerCaps.error = err.message;
    }
    const data = {
      ...workerCaps,
      elevenlabsConfigured: !!readEnvKey('ELEVENLABS_API_KEY'),
      heygenConfigured: !!readEnvKey('HEYGEN_API_KEY'),
    };
    capabilitiesCache = { at: Date.now(), data };
    return data;
  }

  async function prepareSherpaWake() {
    capabilitiesCache = null;
    return await callWorker({ op: 'wake_prepare' }, 240000);
  }

  async function checkWakeBase64({ audioBase64, mimeType = 'audio/webm', signal = null }) {
    if (!audioBase64 || typeof audioBase64 !== 'string') {
      throw new Error('Missing audio data.');
    }
    const clean = audioBase64.replace(/^data:[^;]+;base64,/, '').trim();
    const buf = Buffer.from(clean, 'base64');
    if (!buf.length || buf.length > 10 * 1024 * 1024) {
      throw new Error('Wake clip must be between 1 byte and 10 MB.');
    }
    const ext = /wav/i.test(mimeType) ? 'wav' : /ogg/i.test(mimeType) ? 'ogg' : /mp4|m4a/i.test(mimeType) ? 'm4a' : 'webm';
    const tmpDir = path.join(os.tmpdir(), 'agentic_os_voice');
    fs.mkdirSync(tmpDir, { recursive: true });
    const tmpFile = path.join(tmpDir, `wake_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.${ext}`);
    fs.writeFileSync(tmpFile, buf);
    try {
      return await callWorker({ op: 'wake_check', path: tmpFile }, 90000, signal);
    } finally {
      fs.unlink(tmpFile, () => {});
    }
  }

  async function transcribeBase64({ audioBase64, mimeType = 'audio/webm', model = 'tiny', language = '', signal = null }) {
    if (!audioBase64 || typeof audioBase64 !== 'string') {
      throw new Error('Missing audio data.');
    }
    const clean = audioBase64.replace(/^data:[^;]+;base64,/, '').trim();
    const buf = Buffer.from(clean, 'base64');
    if (!buf.length || buf.length > 15 * 1024 * 1024) {
      throw new Error('Audio clip must be between 1 byte and 15 MB.');
    }
    const ext = /wav/i.test(mimeType) ? 'wav' : /ogg/i.test(mimeType) ? 'ogg' : /mp4|m4a/i.test(mimeType) ? 'm4a' : 'webm';
    const tmpDir = path.join(os.tmpdir(), 'agentic_os_voice');
    fs.mkdirSync(tmpDir, { recursive: true });
    const tmpFile = path.join(tmpDir, `stt_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.${ext}`);
    fs.writeFileSync(tmpFile, buf);
    try {
      return await callWorker({ op: 'stt', path: tmpFile, model, language }, 90000, signal);
    } finally {
      fs.unlink(tmpFile, () => {});
    }
  }

  function listSapiVoices() {
    if (process.platform !== 'win32') return Promise.resolve([]);
    return new Promise((resolve) => {
      const cmd = "Add-Type -AssemblyName System.Speech; $s=New-Object System.Speech.Synthesis.SpeechSynthesizer; $s.GetInstalledVoices() | ForEach-Object { $v=$_.VoiceInfo; \"$($v.Name)|$($v.Culture.Name)|$($v.Gender)\" }; $s.Dispose()";
      execFile('powershell.exe', ['-NoProfile', '-Command', cmd], { windowsHide: true, timeout: 10000 }, (err, stdout) => {
        if (err || !stdout) return resolve([{ id: 'Microsoft David Desktop', name: 'Microsoft David (Local Offline)', locale: 'en-US', gender: 'Male' }]);
        const list = String(stdout).split(/\r?\n/).map(l => l.trim()).filter(Boolean).map(line => {
          const [id, locale, gender] = line.split('|');
          return { id, name: `${id} (${locale || 'local'})`, locale: locale || 'en-US', gender: gender || '' };
        });
        resolve(list.length ? list : [{ id: 'Microsoft David Desktop', name: 'Microsoft David (Local Offline)', locale: 'en-US', gender: 'Male' }]);
      });
    });
  }

  function synthesizeSapi(text, voiceId = '', signal) {
    if (process.platform !== 'win32') return Promise.reject(new Error('Windows SAPI is only available on Windows.'));
    const tmpDir = path.join(os.tmpdir(), 'agentic_os_voice');
    fs.mkdirSync(tmpDir, { recursive: true });
    const tmpWav = path.join(tmpDir, `sapi_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.wav`);
    const safeTextB64 = Buffer.from(text.slice(0, 4000), 'utf8').toString('base64');
    const safeVoiceB64 = Buffer.from(String(voiceId || ''), 'utf8').toString('base64');
    const ps = [
      'Add-Type -AssemblyName System.Speech;',
      '$s=New-Object System.Speech.Synthesis.SpeechSynthesizer;',
      `$v=[System.Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${safeVoiceB64}'));`,
      'if($v){ try{$s.SelectVoice($v)}catch{} };',
      `$t=[System.Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${safeTextB64}'));`,
      `$s.SetOutputToWaveFile('${tmpWav.replace(/'/g, "''")}');`,
      '$s.Speak($t);',
      '$s.Dispose();',
    ].join(' ');
    return new Promise((resolve, reject) => {
      execFile('powershell.exe', ['-NoProfile', '-Command', ps], { windowsHide: true, timeout: 30000, signal }, (err) => {
        if (err || !fs.existsSync(tmpWav)) {
          fs.unlink(tmpWav, () => {});
          return reject(new Error(err ? err.message : 'SAPI failed to write WAV'));
        }
        try {
          const buf = fs.readFileSync(tmpWav);
          resolve({ buffer: buf, mimeType: 'audio/wav', ext: 'wav', usedVoice: voiceId || 'Windows SAPI' });
        } finally {
          fs.unlink(tmpWav, () => {});
        }
      });
    });
  }

  async function listVoices(provider = 'auto', overrideKey = '') {
    const p = String(provider || 'auto').toLowerCase();
    const cached = voicesCache.get(p);
    if (cached && Date.now() - cached.at < 600000 && !overrideKey) {
      return cached.voices;
    }

    let voices = [];
    if (p === 'sapi' || p === 'auto') {
      voices = await listSapiVoices();
    } else if (p === 'edge') {
      try {
        const res = await callWorker({ op: 'edge_voices' }, 15000);
        const raw = Array.isArray(res.voices) ? res.voices : [];
        const seen = new Set(CURATED_EDGE_VOICES.map(v => v.id));
        voices = [
          ...CURATED_EDGE_VOICES,
          ...raw.filter(v => v.id && !seen.has(v.id)).slice(0, 60),
        ];
      } catch {
        voices = CURATED_EDGE_VOICES;
      }
    } else if (p === 'elevenlabs') {
      const apiKey = readEnvKey('ELEVENLABS_API_KEY', overrideKey);
      if (!apiKey) throw new Error('ELEVENLABS_API_KEY is not configured.');
      const resp = await httpsRequestBuffer('https://api.elevenlabs.io/v1/voices', {
        method: 'GET',
        headers: { 'xi-api-key': apiKey, 'Accept': 'application/json' },
      }, null, 20000);
      if (resp.status === 401 || resp.status === 403) {
        voices = CURATED_ELEVENLABS_VOICES;
      } else if (resp.status >= 400) {
        throw new Error(`ElevenLabs voices returned HTTP ${resp.status}`);
      } else {
        const parsed = JSON.parse(resp.buffer.toString('utf8'));
        voices = (parsed.voices || []).map(v => ({
          id: v.voice_id,
          name: v.name,
          category: v.category || 'premade',
          locale: v.labels?.accent || v.labels?.language || 'en',
          previewUrl: v.preview_url || '',
        }));
      }
    } else if (p === 'heygen') {
      const apiKey = readEnvKey('HEYGEN_API_KEY', overrideKey);
      if (!apiKey) throw new Error('HEYGEN_API_KEY is not configured.');
      try {
        const resp = await httpsRequestBuffer('https://api.heygen.com/v3/models/audio/voices?type=public', {
          method: 'GET',
          headers: { 'x-api-key': apiKey, 'Accept': 'application/json' },
        }, null, 30000);
        if (resp.status === 401 || resp.status === 403) {
          throw new Error(`HeyGen API key rejected (HTTP ${resp.status}).`);
        }
        if (resp.status >= 400) {
          voices = CURATED_HEYGEN_VOICES;
        } else {
          const parsed = JSON.parse(resp.buffer.toString('utf8'));
          const data = parsed.data || parsed;
          const list = Array.isArray(data) ? data : (data.voices || []);
          const active = list
            .filter(v => (v.status || 'ACTIVE') === 'ACTIVE')
            .slice(0, 100)
            .map(v => ({
              id: v.voice_id,
              name: `${v.name || '(unnamed)'}${v.language ? ` (${v.language})` : ''}`,
              locale: v.language || '',
              gender: v.gender || '',
              previewUrl: v.preview_audio || '',
            }));
          voices = active.length ? active : CURATED_HEYGEN_VOICES;
        }
      } catch (err) {
        if (/API key rejected/i.test(err.message)) throw err;
        voices = CURATED_HEYGEN_VOICES;
      }
    } else {
      throw new Error(`Unsupported TTS provider: ${provider}`);
    }

    voicesCache.set(p, { at: Date.now(), voices });
    return voices;
  }

  async function synthesizeSingle({
    cleanText,
    provider,
    voiceId = '',
    modelId = '',
    language = '',
    rate = '+0%',
    apiKey = '',
    signal,
  }) {
    const p = String(provider || 'sapi').toLowerCase();
    let audioBuffer;
    let mimeType = 'audio/mpeg';
    let ext = 'mp3';
    let usedVoice = voiceId;

    if (p === 'sapi') {
      const s = await synthesizeSapi(cleanText, voiceId, signal);
      audioBuffer = s.buffer;
      mimeType = s.mimeType;
      ext = s.ext;
      usedVoice = s.usedVoice;
    } else if (p === 'edge') {
      usedVoice = voiceId || 'en-GB-RyanNeural';
      const clipped = cleanText.slice(0, 6000);
      const res = await callWorker({ op: 'tts_edge', text: clipped, voice: usedVoice, rate }, 30000, signal);
      audioBuffer = Buffer.from(res.audioBase64 || '', 'base64');
      mimeType = 'audio/mpeg';
      ext = 'mp3';
    } else if (p === 'elevenlabs') {
      const key = readEnvKey('ELEVENLABS_API_KEY', apiKey);
      if (!key) throw new Error('ELEVENLABS_API_KEY is not configured.');
      // Default to George (JBFqnCBsd6RMkjVDRZzb — warm British Jarvis tone) if none selected
      usedVoice = voiceId || 'JBFqnCBsd6RMkjVDRZzb';
      const model = modelId || 'eleven_flash_v2_5';
      const payload = JSON.stringify({
        text: cleanText.slice(0, 5000),
        model_id: model,
        voice_settings: { stability: 0.5, similarity_boost: 0.78 },
      });
      const resp = await httpsRequestBuffer(
        `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(usedVoice)}?output_format=mp3_44100_128`,
        {
          method: 'POST',
          signal,
          headers: {
            'xi-api-key': key,
            'Content-Type': 'application/json',
            'Accept': 'audio/mpeg',
          },
        },
        payload,
        45000
      );
      if (resp.status >= 400) {
        let detail = '';
        try { detail = JSON.parse(resp.buffer.toString('utf8')).detail?.message || ''; } catch {}
        const hint = /text_to_speech/i.test(detail) ? ' Enable text_to_speech permission on your ElevenLabs key or switch to Local Windows Voice / HeyGen.' : '';
        throw new Error(`ElevenLabs HTTP ${resp.status}${detail ? ': ' + detail : ''}.${hint}`);
      }
      audioBuffer = resp.buffer;
      mimeType = 'audio/mpeg';
      ext = 'mp3';
    } else if (p === 'heygen') {
      // Exact pattern from C:\Bureau\BENGASSEM-EA\heygen-voice\generate_speech.py (free model only)
      const key = readEnvKey('HEYGEN_API_KEY', apiKey);
      if (!key) throw new Error('HEYGEN_API_KEY is not configured.');
      if (cleanText.length > 10000) throw new Error('HeyGen text must be at most 10,000 characters.');
      if (!usedVoice) {
        const list = await listVoices('heygen', key);
        if (!list.length) throw new Error('No active HeyGen voices found.');
        usedVoice = list[0].id;
      }
      const bodyObj = {
        model: 'heygen-voice-1-turbo-free',
        voice_id: usedVoice,
        text: cleanText,
      };
      if (language && language.trim()) bodyObj.language = language.trim().toLowerCase();
      const resp = await httpsRequestBuffer(
        'https://api.heygen.com/v3/models/audio/tts',
        {
          method: 'POST',
          signal,
          headers: {
            'x-api-key': key,
            'Content-Type': 'application/json',
            'Accept': 'application/json',
          },
        },
        JSON.stringify(bodyObj),
        120000
      );
      if (resp.status >= 400) {
        throw new Error(`HeyGen returned HTTP ${resp.status}; no paid-model fallback attempted.`);
      }
      const parsed = JSON.parse(resp.buffer.toString('utf8'));
      const audioUrl = parsed?.data?.audio_url;
      if (!audioUrl) throw new Error('HeyGen response did not contain data.audio_url.');
      const dl = await httpsRequestBuffer(audioUrl, { method: 'GET', signal }, null, 120000);
      if (dl.status >= 400 || !dl.buffer.length) {
        throw new Error(`HeyGen audio download failed (HTTP ${dl.status}).`);
      }
      audioBuffer = dl.buffer;
      const ctype = String(dl.headers['content-type'] || '');
      if (ctype.includes('mpeg') || audioUrl.includes('.mp3')) {
        mimeType = 'audio/mpeg';
        ext = 'mp3';
      } else {
        mimeType = 'audio/wav';
        ext = 'wav';
      }
    } else {
      throw new Error(`Unsupported TTS provider: ${provider}`);
    }

    return { provider: p, usedVoice, audioBuffer, mimeType, ext };
  }

  async function synthesize({
    text,
    provider = 'auto',
    voiceId = '',
    modelId = '',
    language = '',
    rate = '+0%',
    apiKey = '',
    apiKeys = {},
    allowFallback = true,
    save = false,
    signal,
  }) {
    const cleanText = String(text || '').replace(/\s+/g, ' ').trim();
    if (!cleanText) throw new Error('Text must not be empty.');

    const requested = String(provider || 'auto').toLowerCase();
    // Priority stack: Local Windows Voice (free offline) -> ElevenLabs Direct API -> HeyGen Free (last fallback)
    const chain = requested === 'auto'
      ? ['sapi', 'elevenlabs', 'heygen']
      : (requested === 'edge' && allowFallback)
        ? ['edge', 'sapi', 'heygen']
        : (requested === 'elevenlabs' && allowFallback)
          ? ['elevenlabs', 'edge', 'sapi', 'heygen']
          : [requested];

    let chosen = null;
    const errors = [];
    for (let i = 0; i < chain.length; i++) {
      signal?.throwIfAborted();
      const candidate = chain[i];
      const candKey = candidate === 'elevenlabs'
        ? (apiKeys.elevenlabs || (requested === 'elevenlabs' ? apiKey : ''))
        : candidate === 'heygen'
          ? (apiKeys.heygen || (requested === 'heygen' ? apiKey : ''))
          : apiKey;
      const candVoice = i === 0 ? voiceId : '';
      try {
        chosen = await synthesizeSingle({
          cleanText,
          provider: candidate,
          voiceId: candVoice,
          modelId,
          language,
          rate,
          apiKey: candKey,
          signal,
        });
        break;
      } catch (err) {
        errors.push(`${candidate}: ${err.message}`);
      }
    }

    signal?.throwIfAborted();
    if (!chosen) {
      throw new Error(errors.join(' | ') || `TTS failed for ${requested}`);
    }

    const { provider: p, usedVoice, audioBuffer, mimeType, ext } = chosen;
    let savedUrl = '';
    let savedPath = '';
    if (save) {
      fs.mkdirSync(voiceSaveDir, { recursive: true });
      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      const safeSlug = String(usedVoice || p).replace(/[^A-Za-z0-9_-]+/g, '-').slice(0, 32) || p;
      const filename = `${stamp}-${p}-${safeSlug}.${ext}`;
      savedPath = path.join(voiceSaveDir, filename);
      fs.writeFileSync(savedPath, audioBuffer);
      savedUrl = `/media/voice/${filename}`;
    }

    return {
      ok: true,
      provider: p,
      fallbackFrom: p !== requested && requested !== 'auto' ? requested : '',
      voiceId: usedVoice,
      mimeType,
      bytes: audioBuffer.length,
      buffer: audioBuffer,
      savedUrl,
      savedPath,
    };
  }

  return {
    warm: ensureWorker,
    getCapabilities,
    transcribeBase64,
    prepareSherpaWake,
    checkWakeBase64,
    listVoices,
    synthesize,
    readEnvKey,
    close,
  };
}

module.exports = { createVoiceService, CURATED_EDGE_VOICES };
