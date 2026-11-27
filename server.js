const express = require('express');
const path = require('path');
const os = require('os');
const fs = require('fs');
const { createHash } = require('crypto');
const { exec, execFile, spawn } = require('child_process');

// Zero-dependency .env loader: a local .env file wins when present,
// process.env is the fallback when it isn't. Never logs values.
(function loadDotEnv() {
  try {
    const p = path.join(__dirname, '.env');
    if (!fs.existsSync(p)) return;
    for (const line of fs.readFileSync(p, 'utf8').split('\n')) {
      if (/^\s*(#|$)/.test(line)) continue;
      const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
      if (!m) continue;
      let v = m[2];
      const q = v.match(/^(['"])(.*)\1$/s);
      if (q) v = q[2];
      process.env[m[1]] = v;
    }
  } catch { /* fall back to process.env */ }
})();

const app = express();
// Express 4 does not forward rejected async route handlers to error middleware.
for (const method of ['get', 'post', 'put', 'patch', 'delete']) {
  const register = app[method].bind(app);
  app[method] = (route, ...handlers) => register(route, ...handlers.map(handler => {
    if (typeof handler !== 'function') return handler;
    return (req, res, next) => {
      try { Promise.resolve(handler(req, res, next)).catch(next); }
      catch (error) { next(error); }
    };
  }));
}
const PORT = process.env.DASH_PORT || process.env.PORT || 3000;
const LOG_FILE = path.join(__dirname, 'runs.log');
const PUBLIC_DIR = path.join(__dirname, 'public');
const AI_OS_DIR = process.env.AI_OS_DIR || 'C:\\Users\\INSPIRON 5410\\OneDrive\\Documents\\ChatGPT\\AI OS';
const BRAIN_STATIC = path.join(__dirname, 'data', 'second-brain');
const secondBrain = require('./lib/second_brain').createSecondBrain({
  aiOsDir: AI_OS_DIR,
  eaDir: process.env.EA_MEMORY_DIR || 'C:\\Bureau\\BENGASSEM-EA',
  outputDir: BRAIN_STATIC
});

// ---- Hermes VPS config (no secrets in code — key path only, overridable via env) ----
const HERMES = {
  host: process.env.HERMES_HOST || '104.248.37.168',
  user: process.env.HERMES_USER || 'hermes',
  key: process.env.HERMES_KEY || path.join(os.homedir(), '.ssh', 'hermes_ed25519'),
};

function sshBase() {
  // BatchMode: never prompt for password; key auth only
  return `ssh -i "${HERMES.key}" -o BatchMode=yes -o ConnectTimeout=8 -o StrictHostKeyChecking=accept-new ${HERMES.user}@${HERMES.host}`;
}
// POSIX single-quote escaping for the remote command argument
function shQuote(s) {
  return `'${String(s).replace(/'/g, `'\\''`)}'`;
}
// Run a command on the VPS via SSH without going through cmd.exe quoting.
// Uses execFile argv (no shell) so POSIX single-quotes survive intact on
// Windows, where exec(cmd) would mangle them and the remote side sees
// "hermes serve --status " as one binary name -> command not found.
function sshExec(remote, opts, cb) {
  if (typeof opts === 'function') { cb = opts; opts = {}; }
  const args = [
    '-i', HERMES.key,
    '-o', 'BatchMode=yes',
    '-o', `ConnectTimeout=${opts.connectTimeout || 8}`,
    '-o', 'StrictHostKeyChecking=accept-new',
    `${HERMES.user}@${HERMES.host}`,
    remote,
  ];
  return execFile('ssh', args, { timeout: opts.timeout || 25000, maxBuffer: opts.maxBuffer || 512 * 1024 }, cb);
}

// ---- local exposure (P0): localhost-only by default, optional token ----
const BIND_HOST = process.env.BIND_HOST || '127.0.0.1';
const DASH_TOKEN = process.env.DASH_TOKEN || '';
// One VPS chat at a time — parallel sends would stack SSH sessions + bills.
let hermesBusySince = 0;

// ---- middleware ----
app.use('/api/design/upload-reference', express.json({ limit: '14mb' }));
app.use('/api/jarvis/stt', express.json({ limit: '16mb' }));
app.use('/api/jarvis/wake/check', express.json({ limit: '16mb' }));
app.use(express.json({ limit: '200kb' }));
app.use(express.static(PUBLIC_DIR));
app.use('/media', express.static(path.join(__dirname, 'data', 'media')));
const TUIGLO_PUBLIC = path.join('C:', 'Bureau', 'My Business', '02-WEBSITE', 'tuiglo-store', 'public');
if (fs.existsSync(TUIGLO_PUBLIC)) {
  app.use('/tuiglo-assets', express.static(TUIGLO_PUBLIC));
  app.use('/products', express.static(path.join(TUIGLO_PUBLIC, 'products')));
  app.use('/brand', express.static(path.join(TUIGLO_PUBLIC, 'brand')));
  app.use('/hero', express.static(path.join(TUIGLO_PUBLIC, 'hero')));
}

// Proxy store routes to local Next.js (port 3002) or Netlify so iframe never shows dashboard on cart/categories
const TUIGLO_STORE_PATHS = ['/cart', '/backpacks', '/lunch-boxes', '/cross-body-bags', '/checkout'];
TUIGLO_STORE_PATHS.forEach(p => {
  app.get(p, async (req, res) => {
    const targetUrl = `http://127.0.0.1:3002${req.originalUrl}`;
    try {
      const fetchRes = await fetch(targetUrl);
      if (fetchRes.ok) {
        const contentType = fetchRes.headers.get('content-type') || 'text/html';
        res.setHeader('content-type', contentType);
        const body = await fetchRes.text();
        return res.send(body);
      }
    } catch (e) {}
    return res.redirect(`https://tuiglo.netlify.app${req.originalUrl}`);
  });
});

app.use('/_next', async (req, res) => {
  const targetUrl = `http://127.0.0.1:3002/_next${req.url}`;
  try {
    const fetchRes = await fetch(targetUrl);
    res.status(fetchRes.status);
    fetchRes.headers.forEach((val, key) => {
      if (key !== 'transfer-encoding') res.setHeader(key, val);
    });
    const buf = Buffer.from(await fetchRes.arrayBuffer());
    return res.send(buf);
  } catch (e) {
    return res.status(404).send('Not found');
  }
});

const PREVIEW_PORT = Number(process.env.DASH_PREVIEW_PORT || (Number(PORT) === 3000 ? 3003 : Number(PORT) + 3));
const PREVIEW_ASSET_MAP = require('./public/vendor/site-preview/assets.json');
app.get('/preview-config.js', (_req,res) => res.type('js').send(`window.storePreviewOrigin = ${JSON.stringify(`http://${BIND_HOST}:${PREVIEW_PORT}`)}; window.previewAssetMap = ${JSON.stringify(PREVIEW_ASSET_MAP)};`));
require('./lib/tuiglo_proxy')(app,{host:BIND_HOST,port:PREVIEW_PORT,publicDir:PUBLIC_DIR});

// AI Services (OpenRouter, DeepSeek Official Direct, Higgsfield AI, Kie.ai)
const openrouterService = require('./lib/openrouter_service');
const deepseekService = require('./lib/deepseek_service');
const higgsfieldService = require('./lib/higgsfield_service');
const kieService = require('./lib/kie_service');


// Token gate for all API routes (static HTML has no secrets, stays open).
// Set DASH_TOKEN env to require header `x-dash-token` on every /api call.
app.use('/api', (_req, res, next) => {
  const sendJson = res.json.bind(res);
  res.json = body => {
    if (body && typeof body === 'object' && !Array.isArray(body)) {
      const success = typeof body.success === 'boolean' ? body.success
        : typeof body.ok === 'boolean' ? body.ok : res.statusCode < 400;
      const data = { ...body };
      delete data.success;
      delete data.error;
      return sendJson({ ...body, success, ...(success ? { data } : { error: String(body.error || 'Request failed') }) });
    }
    return sendJson({ success: res.statusCode < 400, data: body });
  };
  next();
});
app.use('/api', (req, res, next) => {
  if (req.path === '/config') return next();
  const headerValid = !!DASH_TOKEN && req.headers['x-dash-token'] === DASH_TOKEN;
  const previewCookie = `preview_session=${createHash('sha256').update(DASH_TOKEN).digest('hex')}`;
  const previewGet = req.method === 'GET' && /^\/websites\/[a-zA-Z0-9_-]+\/preview$/.test(req.path);
  const cookieValid = previewGet && String(req.headers.cookie || '').split(';').some(part=>part.trim()===previewCookie);
  if (DASH_TOKEN && !headerValid && !cookieValid) {
    return res.status(401).json({ ok: false, error: 'Unauthorized — missing or bad x-dash-token.' });
  }
  if (headerValid) res.cookie('preview_session',createHash('sha256').update(DASH_TOKEN).digest('hex'),{httpOnly:true,sameSite:'strict',path:'/api/websites',maxAge:30*60*1000});
  next();
});

// All write routes receive an object; reject malformed types before handlers run.
app.use('/api', (req, res, next) => {
  if (['POST', 'PUT', 'PATCH'].includes(req.method)) {
    if (req.body == null) req.body = {};
    if (typeof req.body !== 'object' || Array.isArray(req.body)) return res.status(400).json({ok:false,error:'Expected a JSON object.'});
    const unsafe = value => value && typeof value === 'object' && Object.entries(value).some(([key,v]) => ['__proto__','constructor','prototype'].includes(key) || unsafe(v));
    if (unsafe(req.body)) return res.status(400).json({ok:false,error:'Unsupported object key.'});
  }
  next();
});
app.param('id', (req,res,next,id) => /^[a-zA-Z0-9_-]{1,200}$/.test(id) ? next() : res.status(400).json({ok:false,error:'Invalid identifier.'}));
// Public client config (no secrets): does the UI need a token?
app.get('/api/config', (req, res) => {
  res.json({
    ok: true,
    authRequired: !!DASH_TOKEN,
    bind: BIND_HOST,
    host: HERMES.host,
    user: HERMES.user,
    openrouterConfigured: !!process.env.OPENROUTER_API_KEY,
    deepseekConfigured: !!deepseekService.getApiKey(),
    higgsfieldConfigured: !!(process.env.HIGGSFIELD_API_KEY_ID && process.env.HIGGSFIELD_API_SECRET),
    kieConfigured: !!process.env.KIE_AI_API_KEY,
    elevenlabsConfigured: !!process.env.ELEVENLABS_API_KEY,
    heygenConfigured: !!process.env.HEYGEN_API_KEY
  });
});

// Update environment keys in .env and runtime
app.post('/api/settings/keys', (req, res) => {
  const { openrouterKey, deepseekKey, higgsfieldKeyId, higgsfieldSecret, kieKey, elevenlabsKey, heygenKey } = req.body || {};
  if (Object.values(req.body).some(v => typeof v !== 'string' || /[\r\n\"']/.test(v) || v.length > 2000)) return res.status(400).json({ok:false,error:'Invalid API key format.'});
  const envPath = path.join(__dirname, '.env');
  let envContent = fs.existsSync(envPath) ? fs.readFileSync(envPath, 'utf8') : '';

  function setEnvVar(name, val) {
    if (typeof val !== 'string') return;
    process.env[name] = val;
    const re = new RegExp(`^${name}\\s*=.*$`, 'm');
    if (re.test(envContent)) {
      envContent = envContent.replace(re, () => `${name}="${val}"`);
    } else {
      envContent += `\n${name}="${val}"`;
    }
  }

  if (typeof openrouterKey === 'string') {
    setEnvVar('OPENROUTER_API_KEY', openrouterKey.trim());
  }
  if (typeof deepseekKey === 'string') {
    setEnvVar('DEEPSEEK_API_KEY', deepseekKey.trim());
  }
  if (typeof higgsfieldKeyId === 'string') {
    setEnvVar('HIGGSFIELD_API_KEY_ID', higgsfieldKeyId.trim());
  }
  if (typeof higgsfieldSecret === 'string') {
    setEnvVar('HIGGSFIELD_API_SECRET', higgsfieldSecret.trim());
  }
  if (process.env.HIGGSFIELD_API_KEY_ID && process.env.HIGGSFIELD_API_SECRET) {
    setEnvVar('HIGGSFIELD_API_KEY', `${process.env.HIGGSFIELD_API_KEY_ID}:${process.env.HIGGSFIELD_API_SECRET}`);
  }
  if (higgsfieldKeyId === '' || higgsfieldSecret === '') setEnvVar('HIGGSFIELD_API_KEY','');
  if (typeof kieKey === 'string') {
    setEnvVar('KIE_AI_API_KEY', kieKey.trim());
  }
  if (typeof elevenlabsKey === 'string') {
    setEnvVar('ELEVENLABS_API_KEY', elevenlabsKey.trim());
  }
  if (typeof heygenKey === 'string') {
    setEnvVar('HEYGEN_API_KEY', heygenKey.trim());
  }

  try {
    fs.writeFileSync(envPath, envContent.trim() + '\n', 'utf8');
    res.json({
      ok: true,
      openrouterConfigured: !!process.env.OPENROUTER_API_KEY,
      deepseekConfigured: !!deepseekService.getApiKey(),
      higgsfieldConfigured: !!(process.env.HIGGSFIELD_API_KEY_ID && process.env.HIGGSFIELD_API_SECRET),
      kieConfigured: !!process.env.KIE_AI_API_KEY,
      elevenlabsConfigured: !!process.env.ELEVENLABS_API_KEY,
      heygenConfigured: !!process.env.HEYGEN_API_KEY
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: 'Failed to write .env: ' + err.message });
  }
});

// Ensure log file exists
if (!fs.existsSync(LOG_FILE)) {
  fs.writeFileSync(LOG_FILE, '', 'utf8');
}

// Allow only safe skill / model tokens to prevent shell injection.
// Skills: letters, numbers, dash, underscore. Models: same + dot.
const SAFE_TOKEN = /^[a-zA-Z0-9._-]+$/;

function sanitizeSkill(raw) {
  if (typeof raw !== 'string') return null;
  const s = raw.trim().replace(/^\//, '');
  if (!s || s.length > 80 || !SAFE_TOKEN.test(s)) return null;
  return s;
}

function sanitizeModel(raw) {
  if (raw == null || raw === '') return 'claude-sonnet-5';
  if (typeof raw !== 'string') return null;
  const m = raw.trim();
  if (!m || m.length > 60 || !SAFE_TOKEN.test(m)) return null;
  return m;
}

function appendLog({ skill, model, status, detail }) {
  const ts = new Date().toISOString();
  const cleanDetail = String(detail || '')
    .replace(/\r/g, ' ')
    .replace(/\n/g, ' | ')
    .slice(0, 500);
  const line = `[${ts}] skill=${skill} model=${model} status=${status}${cleanDetail ? ' :: ' + cleanDetail : ''}\n`;
  // Rotate at ~1MB (keep one backup), then append async — never block the loop.
  try {
    let size = 0;
    try { size = fs.statSync(LOG_FILE).size; } catch { /* missing file */ }
    if (size > 1000000) { try { fs.renameSync(LOG_FILE, LOG_FILE + '.1'); } catch { /* keep writing */ } }
  } catch { /* logging must never crash a request */ }
  fs.appendFile(LOG_FILE, line, 'utf8', () => {});
  return line;
}

// ---- Hermes OS data (Hermes-only, no OpenClaw) ----

const MODELS = [
  'gpt-6-luna', 'gpt-6.2-sol', 'gpt-6.2-astra', 'gpt-6.1-sol', 'gpt-6.1-terra',
  'gpt-6-astra', 'gpt-6-sol', 'gpt-5.6-luna',
  'deepseek-v4-flash', 'gemini-3.6-flash',
  'deepseek-v4-pro', 'gemini-flash-lite-latest', 'gpt-5.6-sol',
  'deepseek/deepseek-v4-flash-0731', 'google/gemini-2.5-flash',
  'deepseek/deepseek-chat', 'deepseek/deepseek-reasoner',
  'openai/gpt-5.6-luna'
];
// Single source of truth for real VPS + Cloud fallback models.
const VPS_PROVIDERS = {
  'gpt-6-luna': 'openai-codex',
  'gpt-6.2-sol': 'openai-codex',
  'gpt-6.2-astra': 'openai-codex',
  'gpt-6.1-sol': 'openai-codex',
  'gpt-6.1-terra': 'openai-codex',
  'gpt-6-astra': 'openai-codex',
  'gpt-6-sol': 'openai-codex',
  'gpt-5.6-luna': 'openai-codex',
  'gpt-5.6-sol': 'openai-codex',
  'deepseek-v4-flash': 'deepseek',
  'deepseek-v4-pro': 'deepseek',
  'gemini-3.6-flash': 'gemini',
  'gemini-flash-lite-latest': 'gemini',
  'deepseek/deepseek-v4-flash-0731': 'openrouter',
  'google/gemini-2.5-flash': 'openrouter',
  'deepseek/deepseek-chat': 'openrouter',
  'deepseek/deepseek-reasoner': 'openrouter',
  'openai/gpt-5.6-luna': 'openrouter',
};

const OPENROUTER_FALLBACK_MODELS = [
  'deepseek/deepseek-v4-flash-0731',
  'google/gemini-2.5-flash',
  'openai/gpt-5.6-luna',
];

function isModelOrLimitError(text) {
  const s = String(text || '').trim();
  if (!s) return true;
  return /^(?:error:|⚠)|gateway disconnected|rate[_\s-]?limit|usage\s*limit|quota\s*exceeded|context[_\s-]?length|maximum context|all providers failed|model[_\s-]?not[_\s-]?found|http\s*(?:401|402|403|429|5\d\d)\b/i.test(s);
}

function initSse(res) {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  if (typeof res.flushHeaders === 'function') res.flushHeaders();
  return (event, data) => {
    if (res.writableEnded || res.destroyed) return;
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };
}

function buildChatMessages({ message = '', messages = [], profile = 'default', useBrain = true } = {}) {
  const msgs = Array.isArray(messages) ? messages.map(m => ({ role: m.role, content: String(m.content || '') })) : [];
  const rawProfile = typeof profile === 'string' ? profile.trim() : '';
  const persona = HERMES_BOT_PERSONAS[rawProfile];
  if (persona?.system) {
    const idx = msgs.findIndex(m => m && m.role === 'system');
    if (idx >= 0) {
      msgs[idx].content = `${persona.system}\n\n${msgs[idx].content}`;
    } else {
      msgs.unshift({ role: 'system', content: persona.system });
    }
  }
  const query = message || (msgs.length > 0 ? msgs[msgs.length - 1].content : '');
  const brainSnippet = (useBrain && query) ? buildKnowledgeContext(query) : '';
  if (msgs.filter(m => m.role !== 'system').length === 0 && message) {
    msgs.push({ role: 'user', content: message + (brainSnippet || '') });
  } else if (msgs.length > 0 && brainSnippet) {
    const last = msgs[msgs.length - 1];
    if (last.role === 'user') last.content += brainSnippet;
  }
  return { msgs, grounded: !!brainSnippet };
}

function buildFallbackCandidates({ preferModel = '', openrouterKey = '', skipDirectDeepSeek = false } = {}) {
  const out = [];
  if (!skipDirectDeepSeek && deepseekService.getApiKey()) {
    out.push({ provider: 'deepseek', model: 'deepseek-v4-flash', via: 'deepseek-api', label: 'DeepSeek V4 Flash Direct' });
  }
  if (openrouterService.getApiKey(openrouterKey)) {
    for (const m of OPENROUTER_FALLBACK_MODELS) {
      if (m !== preferModel) out.push({ provider: 'openrouter', model: m, via: 'openrouter', label: m });
    }
  }
  return out;
}

async function runCloudFallback({ messages, preferModel = '', openrouterKey = '', signal = null, timeoutMs = 18000, onToken = null, onStatus = null, skipDirectDeepSeek = false }) {
  const candidates = buildFallbackCandidates({ preferModel, openrouterKey, skipDirectDeepSeek });
  if (!candidates.length) {
    throw new Error('No fallback provider API keys configured (DEEPSEEK_API_KEY / OPENROUTER_API_KEY).');
  }
  let lastErr;
  for (const cand of candidates) {
    let emitted = 0;
    try {
      if (typeof onStatus === 'function') onStatus('fallback', `Streaming via ${cand.label}…`);
      const emit = onToken ? (tok) => { emitted++; onToken(tok); } : null;
      const result = cand.provider === 'deepseek'
        ? await deepseekService.streamChatCompletion({ messages, model: cand.model, signal, timeoutMs, onToken: emit })
        : await openrouterService.streamChatCompletion({ messages, model: cand.model, apiKey: openrouterKey, signal, timeoutMs, onToken: emit });
      return { content: result.content, model: result.model, via: cand.via, usage: result.usage };
    } catch (err) {
      lastErr = err;
      if (emitted > 0 || signal?.aborted) throw err;
    }
  }
  throw lastErr || new Error('All cloud fallback models failed.');
}

function streamHermesVps({ remote, firstTokenTimeoutMs = 20000, totalTimeoutMs = 240000, signal = null, onToken = null, onStatus = null }) {
  return new Promise((resolve, reject) => {
    if (hermesBusySince) {
      const wait = Math.max(1, Math.round((300000 - (Date.now() - hermesBusySince)) / 1000));
      const busyErr = new Error(`VPS busy — another chat is running (~${wait}s left).`);
      busyErr.isBusy = true;
      return reject(busyErr);
    }

    hermesBusySince = Date.now();
    let released = false;
    let settled = false;
    let hasToken = false;
    let output = '';
    let sessionId = null;
    let buf = '';
    const nonJsonLines = [];
    const errChunks = [];

    const release = () => {
      if (!released) {
        released = true;
        hermesBusySince = 0;
      }
    };

    const args = [
      '-i', HERMES.key,
      '-o', 'BatchMode=yes',
      '-o', 'ConnectTimeout=6',
      '-o', 'StrictHostKeyChecking=accept-new',
      `${HERMES.user}@${HERMES.host}`,
      remote,
    ];
    const child = spawn('ssh', args, { stdio: ['ignore', 'pipe', 'pipe'] });

    let firstTimer = null;
    let totalTimer = null;
    const cleanup = () => {
      if (firstTimer) { clearTimeout(firstTimer); firstTimer = null; }
      if (totalTimer) { clearTimeout(totalTimer); totalTimer = null; }
      if (signal && onAbort) { try { signal.removeEventListener('abort', onAbort); } catch {} }
      release();
    };
    const fail = (err) => {
      if (settled) return;
      settled = true;
      try { child.kill(); } catch {}
      cleanup();
      reject(err);
    };
    const onAbort = () => fail(new Error('Stream aborted by client'));
    if (signal) {
      if (signal.aborted) return fail(new Error('Stream aborted by client'));
      signal.addEventListener('abort', onAbort, { once: true });
    }

    if (typeof onStatus === 'function') onStatus('connecting', 'Connected to Hermes VPS — awaiting first token…');

    if (firstTokenTimeoutMs > 0) {
      firstTimer = setTimeout(() => {
        if (!hasToken) fail(new Error(`Hermes VPS first-token timeout after ${Math.round(firstTokenTimeoutMs / 1000)}s`));
      }, firstTokenTimeoutMs);
    }
    if (totalTimeoutMs > 0) {
      totalTimer = setTimeout(() => {
        fail(new Error(`Hermes VPS execution timeout after ${Math.round(totalTimeoutMs / 1000)}s`));
      }, totalTimeoutMs);
    }

    const handleLine = (rawLine) => {
      const cleanLine = String(rawLine || '').replace(/\x1B\[[0-9;]*[a-zA-Z]/g, '').trim();
      if (!cleanLine) return;
      if (cleanLine.startsWith('{')) {
        try {
          const evt = JSON.parse(cleanLine);
          if (evt.session_id || evt.sessionId) sessionId = evt.session_id || evt.sessionId;
          const delta = evt.type === 'text' ? evt.text : (typeof evt.delta === 'string' ? evt.delta : '');
          if (delta) {
            if (!hasToken) {
              hasToken = true;
              if (firstTimer) { clearTimeout(firstTimer); firstTimer = null; }
              if (typeof onStatus === 'function') onStatus('streaming', 'Streaming from Hermes VPS…');
            }
            output += delta;
            if (typeof onToken === 'function') onToken(delta);
            return;
          }
          if (evt.type === 'result') {
            const finalText = typeof evt.text === 'string' ? evt.text : (typeof evt.output === 'string' ? evt.output : '');
            if (!output && finalText) {
              hasToken = true;
              if (firstTimer) { clearTimeout(firstTimer); firstTimer = null; }
              output = finalText;
              if (typeof onToken === 'function') onToken(finalText);
            }
            if (evt.error) errChunks.push(String(evt.error));
            return;
          }
          if (evt.error) errChunks.push(typeof evt.error === 'string' ? evt.error : JSON.stringify(evt.error));
          return;
        } catch { /* fall through to plain text */ }
      }
      const sidMatch = cleanLine.match(/^session_id:\s*(\S+)/i) || cleanLine.match(/Session:\s*(\S+)/);
      if (sidMatch) { sessionId = sidMatch[1]; return; }
      nonJsonLines.push(cleanLine);
    };

    child.stdout.on('data', (chunk) => {
      buf += chunk.toString('utf8');
      const lines = buf.split(/\r?\n/);
      buf = lines.pop() || '';
      for (const line of lines) handleLine(line);
    });
    child.stderr.on('data', (chunk) => {
      errChunks.push(chunk.toString('utf8').replace(/\x1B\[[0-9;]*[a-zA-Z]/g, ''));
    });
    child.on('error', (err) => fail(err));
    child.on('close', (code) => {
      if (buf.trim()) handleLine(buf);
      if (settled) return;
      settled = true;
      cleanup();
      const plainOut = nonJsonLines.filter(l => !/^.+[Rr]esumed session [A-Za-z0-9_-]+/.test(l)).join('\n').trim();
      const stderrText = errChunks.join('\n').trim();
      const combined = (output || plainOut).trim();
      if (!output && plainOut && !isModelOrLimitError(plainOut)) {
        output = plainOut;
        if (typeof onToken === 'function') onToken(plainOut);
      }
      if ((code !== 0 && !output) || !combined || (!output && isModelOrLimitError(combined || stderrText))) {
        return reject(new Error((stderrText || combined || `SSH exit ${code}`).slice(0, 800)));
      }
      resolve({ output: output || combined, sessionId });
    });
  });
}
const EFFORTS = ['MINIMAL', 'LOW', 'MEDIUM', 'HIGH', 'XHIGH'];
// Effort → real VPS knob: max tool-calling iterations per turn.
const EFFORT_TURNS = { MINIMAL: 10, LOW: 25, MEDIUM: 60, HIGH: 90, XHIGH: 150 };

// Real VPS session list (cached 60s to avoid an SSH call on every click)
let chatsCache = { at: 0, data: [] };
function parseSessionsList(raw) {
  const out = [];
  for (const line of String(raw || '').split('\n')) {
    if (!line.trim()) continue;
    if (/Last Active/.test(line) || /^[─\-\s]+$/.test(line)) continue;
    const parts = line.trim().split(/\s{2,}/);
    if (parts.length < 4) continue;
    const id = parts[parts.length - 1].trim();
    const age = parts[parts.length - 2].trim();
    const workspace = parts[parts.length - 3].trim();
    const title = parts.slice(0, parts.length - 3).join(' ').trim();
    if (!/^[A-Za-z0-9_-]+$/.test(id)) continue;
    out.push({ id, title: title === '—' || !title ? '' : title, age, workspace: workspace === '—' ? '' : workspace });
  }
  return out.slice(0, 30);
}

// Parse `hermes sessions export --format md` into [{role, at, text}]
function parseSessionMd(md) {
  const msgs = [];
  const re = /^### (User|Assistant) — (.*?)$/gm;
  let m;
  const heads = [];
  while ((m = re.exec(md))) heads.push({ role: m[1] === 'User' ? 'user' : 'bot', at: m[2].trim(), idx: m.index, end: m.index + m[0].length });
  for (let i = 0; i < heads.length && msgs.length < 100; i++) {
    let body = md.slice(heads[i].end, i + 1 < heads.length ? heads[i + 1].idx : md.length);
    body = body.replace(/^## Export verification[\s\S]*$/m, '').trim();
    if (body) msgs.push({ role: heads[i].role, at: heads[i].at, text: body.slice(0, 4000) });
  }
  return msgs;
}

const CONNECTIONS = [
  'API', 'OpenAI Codex', 'Telegram', 'Notion', 'Gmail',
  'Google Drive', 'Google Calendar', 'Obsidian',
  'Supabase', 'Granola', 'Higgsfield', 'Stitch'
];

// Skill discovery: project-local ./skills first, then ISSA's own
// ~/.claude/skills. Both accept a folder with SKILL.md OR a loose .md
// file (slug = filename). SKILLS_DIR env overrides both outright.
const SKILLS_DIRS = process.env.SKILLS_DIR ? [process.env.SKILLS_DIR] : [
  path.join(__dirname, 'skills'),
  path.join(AI_OS_DIR, '.claude', 'skills'),
  path.join(AI_OS_DIR, 'skills'),
  path.join(os.homedir(), '.claude', 'skills'),
];

function readSkillDesc(mdPath) {
  try {
    if (!fs.existsSync(mdPath)) return '';
    const head = fs.readFileSync(mdPath, 'utf8').slice(0, 1200);
    const fm = head.match(/description:\s*[|>]?\s*([\s\S]*?)(?:\n\w[\w-]*:\s|\n---)/);
    if (fm && fm[1].trim()) return fm[1].replace(/\s+/g, ' ').trim().slice(0, 220);
    // No frontmatter: first meaningful lines.
    const lines = head.split('\n').map(x => x.replace(/^#+\s*/, '').replace(/^>\s*/, '').trim())
      .filter(x => x && !/^---$/.test(x));
    return lines.slice(0, 3).join(' ').slice(0, 220);
  } catch { return ''; }
}

function loadRealSkills() {
  const seen = new Map(); // slug-lower -> skill (earlier dirs win)
  for (let di = 0; di < SKILLS_DIRS.length; di++) {
    const base = SKILLS_DIRS[di];
    let entries = [];
    try {
      if (!fs.existsSync(base)) continue;
      entries = fs.readdirSync(base, { withFileTypes: true });
    } catch { continue; }
    for (const d of entries) {
      const full = path.join(base, d.name);
      let slug = null, md = null, isDir = false;
      if (d.isDirectory()) { slug = d.name; md = path.join(full, 'SKILL.md'); isDir = true; }
      else if (d.isSymbolicLink()) {
        try { if (!fs.statSync(full).isDirectory()) continue; }
        catch { continue; }
        slug = d.name; md = path.join(full, 'SKILL.md'); isDir = true;
      }
      else if (/\.md$/i.test(d.name) && !/^(skill|readme)\.md$/i.test(d.name)) {
        slug = d.name.replace(/\.md$/i, ''); md = full;
      }
      else continue;
      if (!/^[A-Za-z0-9_-]+$/.test(slug) || seen.has(slug.toLowerCase())) continue;
      const localBase = path.join(__dirname, 'skills');
      let src = 'claude';
      if (!process.env.SKILLS_DIR && base === localBase) src = 'local';
      else if (base.startsWith(AI_OS_DIR)) src = 'ai-os';
      seen.set(slug.toLowerCase(), {
        slug, title: slug,
        desc: readSkillDesc(md) || (src === 'ai-os' ? 'AI OS knowledge skill.' : 'Local Claude skill.'),
        source: src,
        dir: isDir,
        hasDocs: !!(md && fs.existsSync(md)),
      });
    }
  }
  return {
    skills: [...seen.values()],
    dirs: SKILLS_DIRS.filter(b => { try { return fs.existsSync(b); } catch { return false; } }),
  };
}

// In-memory SWR cache for skills
let skillsCache = { at: 0, data: null };
function getSkillsWithSWR(force = false) {
  const isFresh = skillsCache.data && (Date.now() - skillsCache.at < 60000);
  if (!skillsCache.data || force) {
    skillsCache = { at: Date.now(), data: loadRealSkills() };
    return skillsCache.data;
  }
  if (!isFresh) {
    setImmediate(() => {
      skillsCache = { at: Date.now(), data: loadRealSkills() };
    });
  }
  return skillsCache.data;
}

// Skills index
app.get('/api/skills', (req, res) => {
  const result = getSkillsWithSWR(req.query.fresh === '1');
  res.json(Object.assign({ ok: true }, result));
});

// View full skill markdown documentation (cached in-memory)
const skillDocsCache = new Map(); // slug -> {at, path, content}
app.get('/api/skills/:slug/content', (req, res) => {
  const slug = String(req.params.slug || '').trim();
  if (!/^[A-Za-z0-9_-]+$/.test(slug)) return res.status(400).json({ ok: false, error: 'Invalid slug' });
  const cached = skillDocsCache.get(slug);
  if (cached && (Date.now() - cached.at < 300000)) {
    return res.json({ ok: true, slug, path: cached.path, content: cached.content, cached: true });
  }
  for (const base of SKILLS_DIRS) {
    const full = path.join(base, slug);
    const candidate1 = path.join(full, 'SKILL.md');
    const candidate2 = path.join(base, `${slug}.md`);
    if (fs.existsSync(candidate1)) {
      const content = fs.readFileSync(candidate1, 'utf8');
      skillDocsCache.set(slug, { at: Date.now(), path: candidate1, content });
      return res.json({ ok: true, slug, path: candidate1, content });
    }
    if (fs.existsSync(candidate2)) {
      const content = fs.readFileSync(candidate2, 'utf8');
      skillDocsCache.set(slug, { at: Date.now(), path: candidate2, content });
      return res.json({ ok: true, slug, path: candidate2, content });
    }
  }
  res.status(404).json({ ok: false, error: 'Skill documentation not found.' });
});

// ---- Second Brain knowledge cache & helpers ----
let secondBrainGraphCache = null;
let secondBrainNotesCache = null;
function getSecondBrainGraph() {
  if (secondBrainGraphCache) return secondBrainGraphCache;
  try {
    const graphFile = path.join(BRAIN_STATIC, 'data', 'graph.json');
    if (fs.existsSync(graphFile)) {
      secondBrainGraphCache = JSON.parse(fs.readFileSync(graphFile, 'utf8'));
      return secondBrainGraphCache;
    }
  } catch (err) {
    console.error('Failed to load Second Brain graph:', err.message);
  }
  return null;
}

function searchSecondBrain(query, limit = 5) {
  const g = getSecondBrainGraph();
  if (!g || !Array.isArray(g.nodes)) return [];
  const q = String(query || '').toLowerCase().trim();
  if (!q) return g.nodes.slice(0, limit);
  const terms = q.split(/\s+/).filter(Boolean);
  if (!secondBrainNotesCache) {
    try { secondBrainNotesCache = JSON.parse(fs.readFileSync(path.join(BRAIN_STATIC, 'data', 'notes.json'), 'utf8')); }
    catch { secondBrainNotesCache = {}; }
  }
  return g.nodes
    .map(n => {
      const title = (n.title || '').toLowerCase();
      const summary = (n.summary || '').toLowerCase();
      const tags = (n.tags || []).join(' ').toLowerCase();
      const body = secondBrainNotesCache[n.id]?.markdown || '';
      const text = body.toLowerCase();
      let score = 0;
      for (const t of terms) {
        if (title.includes(t)) score += 5;
        if (tags.includes(t)) score += 3;
        if (summary.includes(t)) score += 1;
        if (text.includes(t)) score += 1;
      }
      const positions = terms.map(term => n.kind === 'history' ? text.lastIndexOf(term) : text.indexOf(term)).filter(index => index >= 0);
      const firstMatch = positions.length ? (n.kind === 'history' ? Math.max(...positions) : Math.min(...positions)) : undefined;
      const start = firstMatch === undefined ? 0 : Math.max(0, body.lastIndexOf('\n', firstMatch) + 1);
      const excerpt = firstMatch === undefined ? n.summary : body.slice(start, firstMatch + 900);
      return { n: { ...n, summary: excerpt }, score };
    })
    .filter(x => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(x => x.n);
}

function buildKnowledgeContext(userMessage) {
  const matches = searchSecondBrain(userMessage, 4);
  if (!matches.length) return '';
  const snippets = matches.map(m => `[Source: ${m.source} | Note: ${m.title}]: ${m.summary || ''}`).join('\n');
  return `\n\n[AI OS Second Brain Context for Issa]:\n${snippets}\n[End AI OS Context]\n`;
}

// ---- Second Brain API routes & app hosting ----
let sbStatsCache = { at: 0, data: null };
app.get(['/api/second-brain/stats', '/api/brain'], (req, res) => {
  const g = getSecondBrainGraph();
  if (!g) {
    return res.status(404).json({ ok: false, error: 'Second Brain graph.json not found in ' + BRAIN_STATIC });
  }
  const nodes = g.nodes || [];
  const sources = g.sources || [];

  if (req.query.fresh !== '1' && sbStatsCache.data && (Date.now() - sbStatsCache.at < 20000)) {
    return res.json(Object.assign({ cached: true }, sbStatsCache.data));
  }

  let changes;
  try { changes = secondBrain.changes(); } catch (error) {
    if (sbStatsCache.data) return res.json(Object.assign({ cached: true }, sbStatsCache.data));
    return res.status(500).json({ ok: false, error: error.message });
  }

  const payload = {
    ok: true,
    name: g.brain?.name || 'Issa second brain',
    generatedAt: g.generatedAt,
    notesCount: nodes.length,
    sourcesCount: sources.length,
    connectionsCount: (g.links || []).length,
    ...changes,
    sources: sources.map(s => ({ id: s.id, label: s.label, color: s.color, blurb: s.blurb, type: s.type })),
    categories: sources.map(source => source.label)
  };
  sbStatsCache = { at: Date.now(), data: payload };
  res.json(payload);
});

app.get('/api/second-brain/search', (req, res) => {
  const q = req.query.q || '';
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 50);
  const results = searchSecondBrain(q, limit);
  res.json({ ok: true, query: q, count: results.length, results });
});

// Rebuild & sync Second Brain from latest markdown files
function rebuildSecondBrain(cb) {
  secondBrain.rebuild().then(result => {
    secondBrainGraphCache = null;
    secondBrainNotesCache = null;
    sbStatsCache = { at: 0, data: null };
    appendLog({ skill: 'second-brain', model: 'rebuild', status: 'done', detail: `Indexed ${result.notesCount} notes, ${result.connectionsCount} connections` });
    cb(null, result);
  }, cb);
}

app.post('/api/second-brain/rebuild', (req, res) => {
  rebuildSecondBrain((err, result) => {
    if (err) {
      appendLog({ skill: 'second-brain', model: 'rebuild', status: 'failed', detail: err.message });
      return res.status(500).json({ ok: false, error: err.message });
    }
    res.json(result);
  });
});

// Serve Second Brain static web application with rewritten resource paths
app.get(['/second-brain', '/second-brain/', '/second-brain/index.html'], (req, res) => {
  const indexPath = path.join(BRAIN_STATIC, 'index.html');
  if (!fs.existsSync(indexPath)) {
    return res.status(404).send('Second Brain app not found at ' + indexPath);
  }
  let html = fs.readFileSync(indexPath, 'utf8');
  html = html
    .replace(/<link rel="preconnect" href="https:\/\/fonts\.(?:googleapis|gstatic)\.com"[^>]*>/g, '')
    .replace(/<link href="https:\/\/fonts\.googleapis\.com\/css2\?[^>]*rel="stylesheet"[^>]*>/g, '<link rel="stylesheet" href="/vendor/design/fonts.css" />')
    .replace(/href="\/style\.css"/g, 'href="/second-brain/style.css"')
    .replace(/src="\/static-bridge\.js"/g, 'src="/second-brain/static-bridge.js"')
    .replace(/src="\/dist\/app\.js"/g, 'src="/second-brain/dist/app.js"');
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.send(html);
});

app.get('/second-brain/static-bridge.js', (req, res) => {
  const bridgePath = path.join(BRAIN_STATIC, 'static-bridge.js');
  if (!fs.existsSync(bridgePath)) {
    return res.status(404).send('static-bridge.js not found.');
  }
  let js = fs.readFileSync(bridgePath, 'utf8');
  js = js
    .replace(/'\/data\/graph\.json'/g, "'/second-brain/data/graph.json'")
    .replace(/'\/data\/notes\.json'/g, "'/second-brain/data/notes.json'")
    .replace(/url\.pathname === '\/api\/graph'/g, "(url.pathname === '/api/graph' || url.pathname === '/second-brain/api/graph')")
    .replace(/url\.pathname === '\/api\/node'/g, "(url.pathname === '/api/node' || url.pathname === '/second-brain/api/node')");
  res.setHeader('Content-Type', 'text/javascript; charset=utf-8');
  res.send(js);
});

// Support direct /api/graph and /api/node queries from static bridge
app.get(['/api/graph', '/second-brain/api/graph'], (req, res) => {
  const f = path.join(BRAIN_STATIC, 'data', 'graph.json');
  if (!fs.existsSync(f)) return res.status(404).json({ ok: false, error: 'Graph not found' });
  res.json(JSON.parse(fs.readFileSync(f, 'utf8')));
});

app.get(['/api/node', '/second-brain/api/node'], (req, res) => {
  const f = path.join(BRAIN_STATIC, 'data', 'notes.json');
  if (!fs.existsSync(f)) return res.status(404).json({ ok: false, error: 'Notes not found' });
  const id = req.query.id;
  try {
    const notes = JSON.parse(fs.readFileSync(f, 'utf8'));
    const note = notes[id];
    if (!note) return res.status(404).json({ ok: false, error: 'Unknown note.' });
    res.json(note);
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// Serve assets inside /second-brain (data, dist, css, etc.)
app.use('/second-brain', express.static(BRAIN_STATIC));

function hermesMockAnswer(message, model, effort) {
  const q = (message || '').slice(0, 140);
  return [
    `HERMES · ${model} · effort ${effort}`,
    ``,
    `Got it — "${q}". Ranked low → high signal (live public counts):`,
    ``,
    `1. ~61K likes · 21.3M views · Jul 24 — Claude Opus 5 is OUT NOW. "close to Fable 5 at half the price."`,
    `   https://x.com/claudeai/status/2080699495453528290`,
    `2. ~39K likes · 13.8M views · Jul 19 — Kimi Moonshot capacity pause (outside 5-day window, still worth knowing).`,
    `   https://x.com/Kimi_Moonshot/status/2078855608565207130`,
    `3. Opus 5 tops AA Index (−61), ahead of GPT-5.6 Sol / Kimi K3 (57) / Opus 4.8.`,
    `   https://x.com/claudeai/status/2080699497064083942`,
    ``,
    `Want a pure Kimi-only ladder, or a Reddit version next?`,
    ``,
    `[mock — connect the real Hermes agent / claude CLI for live results]`
  ].join('\n');
}

// ---- routes ----

// Health / status for the header badge
app.get('/api/status', (req, res) => {
  res.json({ ok: true, status: 'ready', agent: 'hermes', time: new Date().toISOString() });
});

// Dashboard stats — real numbers from runs.log, greeting by time of day.
// ?range=1|7|28 filters totals; always returns 28 daily buckets for charts.
const statsCache = new Map(); // range -> {at, data}
app.get('/api/stats', (req, res) => {
  const rq = parseInt(req.query.range, 10);
  const range = [1, 7, 28].includes(rq) ? rq : 28;
  const cached = statsCache.get(range);
  if (cached && (Date.now() - cached.at < 15000)) {
    return res.json(cached.data);
  }
  const h = new Date().getHours();
  const daypart = h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
  let lines = [];
  try {
    const content = fs.existsSync(LOG_FILE) ? fs.readFileSync(LOG_FILE, 'utf8') : '';
    lines = content.split('\n').filter(Boolean).map(l => {
      const m = l.match(/^\[(.*?)\]/);
      let ts = 0;
      if (m) { const t = Date.parse(m[1]); if (!isNaN(t)) ts = t; }
      return { l, ts };
    });
  } catch { /* keep empty */ }
  const now = Date.now();
  const cutoff = now - range * 86400000;
  const inRange = lines.filter(x => x.ts >= cutoff);
  const cnt = (re) => inRange.filter(x => re.test(x.l)).length;
  const total = inRange.length;
  const done = cnt(/status=done/);
  const failed = cnt(/status=failed/);
  const vpsChats = inRange.filter(x => /skill=hermes-vps/.test(x.l) && /status=done/.test(x.l)).length;
  // 28 daily buckets (oldest → today) for sparklines / week bars.
  const dayStart = new Date(); dayStart.setHours(0, 0, 0, 0);
  const t0 = dayStart.getTime();
  const bucketsAll = [], bucketsDone = [], bucketsVps = [];
  for (let i = 27; i >= 0; i--) {
    const d0 = t0 - i * 86400000, d1 = d0 + 86400000;
    const day = lines.filter(x => x.ts >= d0 && x.ts < d1);
    bucketsAll.push(day.length);
    bucketsDone.push(day.filter(x => /status=done/.test(x.l)).length);
    bucketsVps.push(day.filter(x => /skill=hermes-vps/.test(x.l) && /status=done/.test(x.l)).length);
  }
  const weekTotal = bucketsAll.slice(-7).reduce((a, b) => a + b, 0);
  const responseData = {
    ok: true,
    range,
    greeting: `${daypart}, ISSA.`,
    subtitle: 'Today at a glance.',
    cwd: __dirname,
    total, done, failed, vpsChats, weekTotal,
    bucketsAll, bucketsDone, bucketsVps,
    models: MODELS,
    efforts: EFFORTS,
    vpsModels: Object.entries(VPS_PROVIDERS).map(([id, provider]) => ({ id, provider })),
  };
  statsCache.set(range, { at: Date.now(), data: responseData });
  res.json(responseData);
});

// Real chat list from the VPS session store (with Stale-While-Revalidate)
let chatsRefreshing = false;
function refreshChats(cb) {
  if (chatsRefreshing) return cb && cb(null, chatsCache.data);
  if (typeof statusTrip !== 'undefined' && Date.now() < statusTrip.until) {
    return cb && cb(new Error('VPS temporarily unreachable (circuit open)'), chatsCache.data);
  }
  chatsRefreshing = true;
  sshExec('hermes sessions list --limit 20 2>&1', { timeout: 22000, connectTimeout: 6, maxBuffer: 512 * 1024 }, (error, stdout, stderr) => {
    chatsRefreshing = false;
    if (error && !String(stdout || '').trim()) {
      if (cb) cb(error);
      return;
    }
    const out = String(stdout || stderr || '');
    chatsCache = { at: Date.now(), data: parseSessionsList(out) };
    if (cb) cb(null, chatsCache.data);
  });
}

app.get('/api/chats', (req, res) => {
  // SWR: If we have cached chats, return immediately
  if (chatsCache.data && chatsCache.data.length > 0 && req.query.fresh !== '1') {
    res.json({ ok: true, chats: chatsCache.data, cached: true });
    // If older than 45s, refresh in background
    if (Date.now() - chatsCache.at > 45000) {
      refreshChats();
    }
    return;
  }
  refreshChats((error, data) => {
    if (error && (!data || !data.length)) {
      return res.json({ ok: false, offline: true, chats: [], error: 'VPS unreachable: ' + String(error.message || error).slice(0, 200) });
    }
    res.json({ ok: true, chats: chatsCache.data });
  });
});

// Real transcript of one VPS session (exported as markdown, parsed to messages)
const transcriptCache = new Map(); // id -> {at, messages}, 5-min TTL
app.get('/api/chats/:id', (req, res) => {
  const id = req.params.id;
  if (!/^[A-Za-z0-9_-]+$/.test(id)) return res.status(400).json({ ok: false, error: 'Bad session id.' });
  const hit = transcriptCache.get(id);
  if (hit && Date.now() - hit.at < 300000) {
    return res.json({ ok: true, id, messages: hit.messages, cached: true });
  }
  const tmp = `/tmp/hermes-exp-${id}`;
  const remote = `rm -rf ${tmp} && mkdir -p ${tmp} && hermes sessions export --session-id ${id} --format md ${tmp} >/dev/null 2>&1; cat ${tmp}/${id}-session.md 2>&1`;
  sshExec(remote, { timeout: 60000, maxBuffer: 2 * 1024 * 1024 }, (error, stdout, stderr) => {
    if (error) {
      return res.status(502).json({ ok: false, error: 'VPS unreachable: ' + String(stderr || error.message || error).slice(0, 200) });
    }
    const out = String(stdout || stderr || '');
    if (!/## Messages/.test(out)) {
      return res.status(404).json({ ok: false, error: 'No transcript for this session.' });
    }
    const messages = parseSessionMd(out);
    transcriptCache.set(id, { at: Date.now(), messages });
    res.json({ ok: true, id, messages });
  });
});

// ---- P2: real memory, cron, costs (all read-only, SSH to VPS) ----

// Live Hermes memory: provider status + built-in MEMORY.md / USER.md (SWR cache)
let memoryCache = { at: 0, data: { provider: 'built-in only', files: [], sections: [], memoryChars: 0, memory: '', user: '' } };
let memoryRefreshing = false;

function refreshMemory(cb) {
  if (memoryRefreshing) return cb && cb(null, memoryCache.data);
  memoryRefreshing = true;
  const remote = 'hermes memory status 2>&1; echo ---MEMFILES---; wc -c ~/.hermes/memories/MEMORY.md ~/.hermes/memories/USER.md 2>&1; echo ---MEMORYMD---; head -c 6000 ~/.hermes/memories/MEMORY.md 2>&1; echo; echo ---USERMD---; head -c 2000 ~/.hermes/memories/USER.md 2>&1';
  sshExec(remote, { timeout: 30000, maxBuffer: 512 * 1024 }, (error, stdout, stderr) => {
    memoryRefreshing = false;
    if (error && !String(stdout || '').trim()) {
      if (cb) cb(error);
      return;
    }
    const out = String(stdout || stderr || '');
    const sec = (name) => {
      const m = out.split('---' + name + '---')[1];
      return (m || '').split(/---[A-Z]+---/)[0].trim();
    };
    const parseFiles = (blob) => (blob || '').split('\n').filter(Boolean).map(l => {
      const m = l.trim().match(/^(\d+)\s+(.+)$/);
      if (!m || m[2] === 'total') return null;
      return { size: +m[1], path: m[2] };
    }).filter(Boolean);
    const parseSections = (md) => {
      const secs = [];
      const re = /^##\s+(.+)$/gm;
      let m; const heads = [];
      while ((m = re.exec(md || ''))) heads.push({ title: m[1].trim(), idx: m.index, end: m.index + m[0].length });
      if (heads.length) {
        for (let i = 0; i < heads.length; i++) {
          const body = (md || '').slice(heads[i].end, i + 1 < heads.length ? heads[i + 1].idx : md.length).trim();
          const lines = body.split('\n').filter(x => x.trim());
          secs.push({ title: heads[i].title, lines: lines.length, chars: body.length, preview: lines.slice(0, 3).join('\n').slice(0, 300) });
        }
        return secs;
      }
      return (md || '').split(/\n[\u00a7\u2019]\s*\n|\n\s*\n/).map(b => b.replace(/^[\u00a7\u2019]\s*/, '').trim()).filter(Boolean).slice(0, 12).map(b => {
        const lines = b.split('\n').filter(x => x.trim());
        return { title: b.replace(/\s+/g, ' ').slice(0, 70), lines: lines.length, chars: b.length, preview: b.slice(0, 300) };
      });
    };
    const memMd = sec('MEMORYMD');
    const data = {
      provider: /Provider:\s*\(none/s.test(out) ? 'built-in only' : ((out.match(/Provider:\s*(.+)/) || [])[1] || 'built-in').trim(),
      files: parseFiles(sec('MEMFILES')),
      sections: parseSections(memMd),
      memoryChars: memMd.length,
      memory: memMd.slice(0, 4000),
      user: sec('USERMD').slice(0, 2000),
    };
    memoryCache = { at: Date.now(), data };
    if (cb) cb(null, data);
  });
}

app.get('/api/memory', (req, res) => {
  // SWR: return immediately if cached
  if (memoryCache.data && req.query.fresh !== '1') {
    res.json(Object.assign({ ok: true, cached: true }, memoryCache.data));
    if (Date.now() - memoryCache.at > 60000) {
      refreshMemory();
    }
    return;
  }
  refreshMemory((error, data) => {
    if (error && !data) {
      return res.status(502).json({ ok: false, error: 'VPS unreachable: ' + String(error.message || error).slice(0, 200) });
    }
    res.json(Object.assign({ ok: true }, memoryCache.data));
  });
});

// Read-only cron overview: scheduler status + jobs + recent runs (SWR cache)
let cronCache = {
  at: 0,
  data: {
    scheduler: { running: true, summary: ['Hermes scheduler ready'] },
    jobs: [],
    runs: []
  }
};
let cronRefreshing = false;

function parseCronList(raw) {
  const jobs = [];
  const blocks = String(raw || '').split(/\n\s*\n/);
  for (const b of blocks) {
    const idm = b.match(/^\s*([0-9a-f]{8,})\s*\[(active|paused)\]/m);
    if (!idm) continue;
    const g = (re) => ((b.match(re) || [])[1] || '').trim();
    jobs.push({
      id: idm[1], state: idm[2],
      name: g(/Name:\s*(.+)/), schedule: g(/Schedule:\s*(.+)/),
      next: g(/Next run:\s*(.+)/), last: g(/Last run:\s*(.+)/),
      deliver: g(/Deliver:\s*(.+)/), script: g(/Script:\s*(.+)/),
    });
  }
  return jobs;
}
function parseCronRuns(raw) {
  return String(raw || '').split('\n').filter(Boolean).slice(0, 15).map(l => {
    const m = l.match(/^(\S+)\s+(completed|failed|running)\s+job=(\S+)\s+source=(\S+)\s+(\S+)/);
    const failDetail = /failed/.test(l) ? l.split('\n').slice(1, 4).join(' | ').slice(0, 200) : '';
    return m ? { id: m[1], status: m[2], job: m[3], source: m[4], at: m[5], detail: failDetail } : null;
  }).filter(Boolean);
}

function fetchCronData(force) {
  return new Promise((resolve, reject) => {
    if (!force && cronCache.data) {
      if (Date.now() - cronCache.at > 60000 && !cronRefreshing) {
        cronRefreshing = true;
        const remote = 'echo ---STATUS---; hermes cron status 2>&1; echo ---LIST---; hermes cron list 2>&1; echo ---RUNS---; hermes cron runs 2>&1 | head -n 40';
        sshExec(remote, { timeout: 40000, maxBuffer: 512 * 1024 }, (err, stdout, stderr) => {
          cronRefreshing = false;
          if (!err || String(stdout || '').trim()) {
            const out = String(stdout || stderr || '');
            const sec = (name) => ((out.split('---' + name + '---')[1] || '').split(/---[A-Z]+---/)[0] || '').trim();
            const statusBlob = sec('STATUS');
            cronCache = {
              at: Date.now(),
              data: {
                scheduler: {
                  running: /running/i.test(statusBlob),
                  summary: statusBlob.split('\n').map(x => x.trim()).filter(Boolean).slice(0, 5),
                },
                jobs: parseCronList(sec('LIST')),
                runs: parseCronRuns(sec('RUNS')),
              }
            };
          }
        });
      }
      return resolve(Object.assign({ cached: true }, cronCache.data));
    }
    cronRefreshing = true;
    const remote = 'echo ---STATUS---; hermes cron status 2>&1; echo ---LIST---; hermes cron list 2>&1; echo ---RUNS---; hermes cron runs 2>&1 | head -n 40';
    sshExec(remote, { timeout: 40000, maxBuffer: 512 * 1024 }, (error, stdout, stderr) => {
      cronRefreshing = false;
      if (error && !String(stdout || '').trim()) {
        if (cronCache.data) return resolve(Object.assign({ cached: true }, cronCache.data));
        return reject(new Error('VPS unreachable: ' + String(stderr || error.message || error).slice(0, 200)));
      }
      const out = String(stdout || stderr || '');
      const sec = (name) => ((out.split('---' + name + '---')[1] || '').split(/---[A-Z]+---/)[0] || '').trim();
      const statusBlob = sec('STATUS');
      const data = {
        scheduler: {
          running: /running/i.test(statusBlob),
          summary: statusBlob.split('\n').map(x => x.trim()).filter(Boolean).slice(0, 5),
        },
        jobs: parseCronList(sec('LIST')),
        runs: parseCronRuns(sec('RUNS')),
      };
      cronCache = { at: Date.now(), data };
      resolve(data);
    });
  });
}

app.get('/api/cron', (req, res) => {
  if (req.query.fresh !== '1' && cronCache.data) {
    res.json(Object.assign({ ok: true, cached: true }, cronCache.data));
    if (Date.now() - cronCache.at > 60000) {
      fetchCronData(false).catch(() => {});
    }
    return;
  }
  fetchCronData(req.query.fresh === '1')
    .then(d => res.json(Object.assign({ ok: true }, d)))
    .catch(e => res.status(502).json({ ok: false, error: e.message }));
});

// Manual-run pids recorded at trigger time (jobId -> {pid, at}).
const cronPids = new Map();

// Live log of a manual run: last 200 lines of /tmp/cron-manual-<id>.log.
app.get('/api/cron/log/:jobId', (req, res) => {
  const id = req.params.jobId;
  if (!/^[A-Za-z0-9_-]+$/.test(id)) return res.status(400).json({ ok: false, error: 'Bad job id.' });
  const rec = cronPids.get(id);
  const pid = rec && /^\d+$/.test(String(rec.pid)) ? rec.pid : null;
  const remote = `LOG="/tmp/cron-manual-${id}.log"; ` +
    `if [ ! -f "$LOG" ]; then echo "NOLOG"; exit 3; fi; ` +
    (pid
      ? `if kill -0 ${pid} 2>/dev/null && tr '\\0' ' ' </proc/${pid}/cmdline 2>/dev/null | grep -q hermes; then echo "STATE:running"; else echo "STATE:done"; fi; `
      : `echo "STATE:done"; `) +
    `echo "---LOG---"; tail -n 200 "$LOG" 2>&1`;
  sshExec(remote, { timeout: 30000, maxBuffer: 512 * 1024 }, (error, stdout, stderr) => {
    const so = String(stdout || '');
    if (error && !so.trim()) {
      return res.status(502).json({ ok: false, error: 'VPS unreachable: ' + String(stderr || error.message || error).slice(0, 200) });
    }
    if (/^NOLOG/m.test(so)) {
      return res.status(404).json({ ok: false, error: 'No manual run log for this job yet — hit Run Now first.' });
    }
    const running = /^STATE:running/m.test(so);
    const log = (so.split('---LOG---')[1] || '').replace(/^\s*\n/, '').slice(0, 60000);
    res.json({ ok: true, job: { id }, log: log || '(empty log)', completed: !running });
  });
});

// Manual cron dispatch: run a job on demand (detached, fire-and-forget).
const cronInFlight = new Set();
const cronCool = new Map();
const CRON_COOLDOWN_MS = 600000;
app.post('/api/cron/trigger', async (req, res) => {
  const raw = typeof req.body?.jobName === 'string' ? req.body.jobName.trim().slice(0, 80) : '';
  if (!raw) return res.status(400).json({ ok: false, error: 'Missing "jobName".' });
  if (Date.now() < statusTrip.until) {
    return res.status(503).json({ ok: false, error: 'VPS failing — circuit open, try again shortly.' });
  }
  let jobs;
  try {
    jobs = (await fetchCronData(false)).jobs || [];
  } catch (e) {
    return res.status(502).json({ ok: false, error: e.message });
  }
  const job = jobs.find(j => j.name === raw || j.id === raw);
  if (!job || !/^[A-Za-z0-9_-]+$/.test(job.id)) {
    return res.status(404).json({ ok: false, error: 'Unknown job. Pick one from the Cron list.' });
  }
  if (cronInFlight.has(job.id)) {
    return res.status(409).json({ ok: false, error: `"${job.name}" is already launching — wait.` });
  }
  const last = cronCool.get(job.id) || 0;
  if (Date.now() - last < CRON_COOLDOWN_MS) {
    const wait = Math.ceil((CRON_COOLDOWN_MS - (Date.now() - last)) / 1000);
    res.set('Retry-After', String(wait));
    return res.status(409).json({ ok: false, error: `"${job.name}" ran recently — cooldown active (${wait}s remaining).` });
  }
  cronInFlight.add(job.id);
  const log = `/tmp/cron-manual-${job.id}.log`;
  const initCmd = `printf '%s\\n' ${shQuote('Manual run triggered for ' + job.name + ' (id: ' + job.id + ')')} > ${shQuote(log)} && nohup hermes cron run ${job.id} >> ${shQuote(log)} 2>&1 & echo "PID:$!"`;
  sshExec(initCmd, { timeout: 30000 }, (error, stdout, stderr) => {
    cronInFlight.delete(job.id);
    const so = String(stdout || '');
    if (error && !so.trim()) {
      appendLog({ skill: 'manual_cron', model: job.id, status: 'failed', detail: String(stderr || error.message || error).slice(0, 200).replace(/\n/g, ' | ') });
      return res.status(502).json({ ok: false, error: 'VPS unreachable: ' + String(stderr || error.message || error).slice(0, 200) });
    }
    const pid = (so.match(/PID:(\d+)/) || [])[1] || null;
    cronCool.set(job.id, Date.now());
    if (pid) {
      cronPids.set(job.id, { pid, at: Date.now() });
      if (cronPids.size > 20) cronPids.delete(cronPids.keys().next().value);
    }
    cronCache.at = 0;
    appendLog({ skill: 'manual_cron', model: job.id, status: 'done', detail: `${job.name} pid=${pid} log=${log}` });
    res.json({ ok: true, job: { id: job.id, name: job.name }, pid, log });
  });
});

// Spend ledger: runs.log counts + real per-session token usage from the VPS.
// Token prices come from OpenRouter's PUBLIC models API (no key needed).
// Anything unpriced or without reported usage is flagged estimated.
const https = require('https');
let priceCache = { at: 0, map: {} };
function fetchPrices() {
  return new Promise((resolve) => {
    if (Date.now() - priceCache.at < 86400000 && Object.keys(priceCache.map).length) return resolve(priceCache.map);
    const req = https.get('https://openrouter.ai/api/v1/models', { timeout: 15000 }, (r) => {
      let body = '';
      r.on('data', (c) => { body += c; if (body.length > 4 * 1024 * 1024) req.destroy(); });
      r.on('end', () => {
        try {
          const map = {};
          for (const m of JSON.parse(body).data || []) {
            if (m.id && m.pricing) map[String(m.id).toLowerCase()] = { in: +m.pricing.prompt || 0, out: +m.pricing.completion || 0 };
          }
          if (Object.keys(map).length) priceCache = { at: Date.now(), map };
        } catch { /* keep old cache */ }
        resolve(priceCache.map);
      });
    });
    req.on('error', () => resolve(priceCache.map));
    req.on('timeout', () => { req.destroy(); resolve(priceCache.map); });
  });
}
function matchPrice(map, modelTag) {
  const needle = String(modelTag || '').split('/').pop().toLowerCase();
  if (!needle || needle === 'vps-default') return null;
  for (const [id, p] of Object.entries(map)) {
    if (id === needle || id.endsWith('/' + needle) || id.split('/').pop() === needle) return { id, ...p };
  }
  return null;
}
let usageCache = { at: 0, bySid: {} }; // sid -> {in, out, cost} | null (unknown)
// One SSH call: export the whole store as JSONL, parse per-session usage in
// a VPS-side python (avoids shell word-splitting on JSON spaces).
const USAGE_PY = `import sys,json
IN={"input_tokens","prompt_tokens"};OUT={"output_tokens","completion_tokens"};COST={"actual_cost_usd","estimated_cost_usd"}
def walk(o,dep,f):
 if dep>4:return
 if isinstance(o,dict):
  for k,v in o.items():
   if isinstance(v,(int,float)):
    lk=k.lower()
    if lk in IN and f[0] is None:f[0]=v
    elif lk in OUT and f[1] is None:f[1]=v
    elif lk in COST and f[2] is None:f[2]=v
   else:walk(v,dep+1,f)
 elif isinstance(o,list):
  [walk(v,dep+1,f) for v in o]
for line in sys.stdin:
 line=line.strip()
 if not line.startswith("{"):continue
 try:d=json.loads(line)
 except:continue
 f=[None,None,None];walk(d,0,f)
 if f[0] is not None or f[1] is not None:print("U",d.get("id"),f[0] or 0,f[1] or 0,(f[2] if f[2] is not None else "x"))`;
function fetchUsage() {
  return new Promise((resolve) => {
    const remote = `hermes sessions export --format jsonl - 2>/dev/null | python3 -c '${USAGE_PY}'`;
    sshExec(remote, { timeout: 120000, maxBuffer: 4 * 1024 * 1024 }, (error, stdout) => {
      for (const line of String(stdout || '').split('\n')) {
        const m = line.match(/^U (\S+) (\S+) (\S+) (\S+)\s*$/);
        if (!m) continue;
        usageCache.bySid[m[1]] = { in: +m[2] || 0, out: +m[3] || 0, cost: m[4] === 'x' ? null : +m[4] };
      }
      usageCache.at = Date.now();
      resolve(usageCache.bySid);
    });
  });
}
const ASSUMED_TOKENS = { in: 3000, out: 1000 }; // per chat, when VPS reports no usage

let costsResultCache = {
  at: 0,
  data: {
    ok: true, currency: 'USD', day: 0, week: 0, total: 0,
    chats: 0, realTokens: 0, estChats: 0, vpsCosted: 0,
    assumedPerChat: { in: 3000, out: 1000 },
    perModel: [],
    note: 'Initializing ledger…'
  }
};
let costsCalculating = false;

async function calculateCosts() {
  if (costsCalculating) return costsResultCache.data;
  costsCalculating = true;
  try {
    const content = fs.existsSync(LOG_FILE) ? fs.readFileSync(LOG_FILE, 'utf8') : '';
    const runs = content.split('\n').filter(Boolean).map(l => {
      const tm = l.match(/^\[(.*?)\]/);
      const mm = l.match(/skill=hermes-vps\s+model=(\S+)\s+status=(\S+)/);
      const sm = l.match(/sid=([A-Za-z0-9_-]+)/);
      return { ts: tm ? Date.parse(tm[1]) || 0 : 0, model: mm ? mm[1] : null, status: mm ? mm[2] : null, sid: sm ? sm[1] : null };
    }).filter(r => r.model && r.status === 'done' && !/^status$/.test(r.model) && r.model !== 'busy');
    const now = Date.now(), d = 86400000;
    const [usage, prices] = await Promise.all([fetchUsage(), fetchPrices()]);
    const per = {};
    const bump = (key, r, tokIn, tokOut, cost, estimated) => {
      per[key] = per[key] || { model: key, chats: 0, tokIn: 0, tokOut: 0, cost: 0, estimated: false };
      per[key].chats++;
      per[key].tokIn += tokIn; per[key].tokOut += tokOut; per[key].cost += cost;
      if (estimated) per[key].estimated = true;
    };
    const priceFor = (model) => matchPrice(prices, model);
    const costOf = (model, ti, to, uc) => {
      if (typeof uc === 'number') return { cost: uc, priced: true };
      const p = priceFor(model);
      return p ? { cost: ti * p.in + to * p.out, priced: true } : { cost: 0, priced: false };
    };
    let day = 0, week = 0, total = 0, realTokens = 0, estChats = 0, vpsCosted = 0;
    for (const r of runs) {
      const u = (r.sid && usage[r.sid]) || null;
      const ti = u ? u.in : ASSUMED_TOKENS.in;
      const to = u ? u.out : ASSUMED_TOKENS.out;
      if (u) realTokens++; else estChats++;
      const { cost, priced } = costOf(r.model, ti, to, u ? u.cost : null);
      if (u && typeof u.cost === 'number') vpsCosted++;
      bump(r.model, r, ti, to, cost, !u || !priced);
      if (priced) {
        total += cost;
        if (r.ts >= now - d) day += cost;
        if (r.ts >= now - 7 * d) week += cost;
      }
    }
    const perModel = Object.values(per).sort((a, b) => b.chats - a.chats);
    const data = {
      ok: true, currency: 'USD', day, week, total,
      chats: runs.length, realTokens, estChats, vpsCosted,
      assumedPerChat: ASSUMED_TOKENS,
      perModel,
      note: `${vpsCosted} chat(s) at VPS-reported cost · ${realTokens - vpsCosted} with real tokens × OpenRouter prices · ${estChats} estimated at ~${ASSUMED_TOKENS.in + ASSUMED_TOKENS.out} tokens/chat.`,
    };
    costsResultCache = { at: Date.now(), data };
    return data;
  } finally {
    costsCalculating = false;
  }
}

app.get('/api/costs', async (req, res) => {
  if (costsResultCache.data && req.query.fresh !== '1') {
    res.json(Object.assign({ cached: true }, costsResultCache.data));
    if (Date.now() - costsResultCache.at > 120000) {
      calculateCosts().catch(() => {});
    }
    return;
  }
  try {
    const data = await calculateCosts();
    res.json(data);
  } catch (err) {
    if (costsResultCache.data) {
      return res.json(Object.assign({ cached: true }, costsResultCache.data));
    }
    res.status(500).json({ ok: false, error: 'Ledger failed: ' + String(err.message || err).slice(0, 200) });
  }
});

// Memory editor: chunked base64 write (Windows argv cap ~32KB rules out
// single-shot heredocs). Each chunk is base64-alphabet validated.
function writeRemoteFile(remotePath, content, cb) {
  const b64 = Buffer.from(content, 'utf8').toString('base64');
  const chunks = b64.match(/.{1,16000}/g) || [];
  if (chunks.some(c => /[^A-Za-z0-9+/=]/.test(c))) return cb(new Error('encoding error'));
  const tmp = remotePath + '.dashnew';
  const steps = chunks.map((c, i) => `printf '%s' '${c}' ${i === 0 ? '>' : '>>'}${tmp}.b64`);
  steps.push(`base64 -d ${tmp}.b64 > ${tmp} && mv -f ${tmp} ${remotePath} && rm -f ${tmp}.b64 && wc -c ${remotePath}`);
  (function next(i) {
    if (i >= steps.length) return cb(null);
    sshExec(steps[i], { timeout: 30000 }, (error, stdout, stderr) => {
      if (error && !String(stdout || '').trim()) return cb(new Error(String(stderr || error.message || error).slice(0, 200)));
      next(i + 1);
    });
  })(0);
}

// Safe memory edit: strict file whitelist, VPS-side .bak backup, 100KB cap,
// cache invalidation, runs.log audit. Only these two paths are ever touched.
const MEMORY_FILES = {
  'MEMORY.md': '~/.hermes/memories/MEMORY.md',
  'USER.md': '~/.hermes/memories/USER.md',
};
app.post('/api/memory/update', (req, res) => {
  const file = req.body?.file;
  const content = req.body?.content;
  if (file !== 'MEMORY.md' && file !== 'USER.md') {
    return res.status(400).json({ ok: false, error: 'file must be "MEMORY.md" or "USER.md".' });
  }
  if (typeof content !== 'string') return res.status(400).json({ ok: false, error: 'content must be a string.' });
  if (Buffer.byteLength(content, 'utf8') > 102400) {
    return res.status(413).json({ ok: false, error: 'content exceeds 100KB.' });
  }
  const remotePath = MEMORY_FILES[file];
  // 1. atomic backup first (ensure directory exists and copy backup if file exists)
  sshExec(`mkdir -p ~/.hermes/memories && (cp -f ${remotePath} ${remotePath}.bak 2>/dev/null || true) && (wc -c ${remotePath}.bak 2>/dev/null || echo 0)`, { timeout: 30000 }, (berr, bout, berr2) => {
    const bso = String(bout || '0');
    const bakSize = (bso.match(/(\d+)/) || [])[1] || '0';
    // 2. chunked write + move into place
    writeRemoteFile(remotePath, content, (werr) => {
      if (werr) {
        appendLog({ skill: 'memory_update', model: file, status: 'failed', detail: 'write: ' + String(werr.message || werr).slice(0, 200) });
        return res.status(502).json({ ok: false, error: 'Write failed: ' + String(werr.message || werr).slice(0, 200) });
      }
      memoryCache = { at: 0, data: null };
      appendLog({ skill: 'memory_update', model: file, status: 'done', detail: `backup ${bakSize}B, wrote ${Buffer.byteLength(content, 'utf8')}B` });
      res.json({ ok: true, file, backup: { path: file + '.bak', size: +bakSize || 0 }, size: Buffer.byteLength(content, 'utf8') });
    });
  });
});

// n8n Automation Hub — dynamic workflow & execution monitoring
// Config: N8N_BASE_URL, N8N_API_KEY from env. n8n wraps list responses
// in a { data: [...] } envelope; tags arrive as {id,name} objects.
const N8N_BASE_URL = (process.env.N8N_BASE_URL || 'https://n8n.reservecut.me').replace(/\/+$/, '');
const N8N_API_KEY = process.env.N8N_API_KEY || '';

// Single helper for n8n public-API calls (key header nested correctly).
async function n8nReq(method, apiPath, body) {
  const data = body ? JSON.stringify(body) : null;
  const url = N8N_BASE_URL + apiPath;
  let r;
  let lastErr;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      r = await fetch(url, {
        method,
        headers: Object.assign({ 'X-N8N-API-KEY': N8N_API_KEY, 'Accept': 'application/json' },
          data ? { 'Content-Type': 'application/json' } : {}),
        body: data || undefined,
        signal: AbortSignal.timeout(25000),
      });
      lastErr = null;
      break;
    } catch (e) {
      lastErr = (e && e.name === 'TimeoutError') ? new Error('n8n timeout') : new Error('n8n unreachable: ' + e.message);
      if (attempt === 0) await new Promise(res => setTimeout(res, 300));
    }
  }
  if (lastErr) throw lastErr;
  const raw = await r.text();
  let json = null;
  try { json = raw ? JSON.parse(raw) : null; }
  catch { throw new Error('n8n returned non-JSON.'); }
  if (r.status >= 400) {
    const msg = (json && (json.message || json.error)) || raw.slice(0, 200) || ('HTTP ' + r.status);
    const err = new Error('n8n: ' + msg);
    err.status = r.status;
    throw err;
  }
  return json;
}
// POST to a production webhook URL (no API key — webhook auth if configured).
function n8nWebhookPost(hookUrl, payload) {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify(payload || {});
    const req = https.request(hookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data), 'Accept': 'application/json' },
      timeout: 30000,
    }, (r) => {
      let raw = '';
      r.on('data', (c) => { raw += c; if (raw.length > 512 * 1024) req.destroy(); });
      r.on('end', () => resolve({ status: r.statusCode, body: raw.slice(0, 6000) || '(empty)' }));
    });
    req.on('error', (e) => reject(new Error('webhook unreachable: ' + e.message)));
    req.on('timeout', () => req.destroy(new Error('webhook timeout')));
    req.write(data);
    req.end();
  });
}
const n8nList = (json) => (Array.isArray(json) ? json : (json && Array.isArray(json.data) ? json.data : []));
const n8nTags = (tags) => (Array.isArray(tags) ? tags : [])
  .map((t) => (typeof t === 'string' ? t : (t && t.name))).filter(Boolean);

// In-memory caches (SWR with background refresh)
let n8nWorkflowCache = { at: 0, data: null };
let n8nWorkflowRefreshing = false;
let n8nExecCache = { at: 0, data: null };
let n8nExecRefreshing = false;
const localWorkflowOverrides = new Map();

async function refreshN8nWorkflows() {
  if (n8nWorkflowRefreshing || !N8N_API_KEY) return;
  n8nWorkflowRefreshing = true;
  try {
    const workflows = n8nList(await n8nReq('GET', '/api/v1/workflows')).map(w => {
      const wid = String(w.id ?? '');
      const ov = localWorkflowOverrides.get(wid);
      const webhookNode = (w.nodes || []).find(n => /webhook$/i.test(String(n.type || '')) && n.parameters && n.parameters.path);
      const triggerTypes = (w.nodes || [])
        .filter(n => /trigger|webhook$/i.test(String(n.type || '')))
        .map(n => {
          const t = String(n.type || '');
          if (/webhook/i.test(t)) return 'Webhook';
          if (/schedule/i.test(t) || /cron/i.test(t)) return 'Schedule';
          if (/whatsapp/i.test(t)) return 'WhatsApp';
          if (/telegram/i.test(t)) return 'Telegram';
          if (/chat/i.test(t)) return 'Chat';
          return t.replace(/^.*[./]/, '');
        });
      return {
        id: wid,
        name: w.name || 'Unnamed',
        active: ov !== undefined ? ov : !!w.active,
        tags: n8nTags(w.tags),
        updatedAt: w.updatedAt || w.updated || null,
        hasWebhook: !!webhookNode,
        webhookPath: webhookNode ? String(webhookNode.parameters.path).replace(/^\/+/, '') : null,
        triggers: [...new Set(triggerTypes)],
      };
    }).filter(w => w.id);
    n8nWorkflowCache = { at: Date.now(), data: { workflows } };
  } catch (err) {
    console.warn('n8n background refresh error:', err.message);
  } finally {
    n8nWorkflowRefreshing = false;
  }
}

async function refreshN8nExecs(limit = 100) {
  if (n8nExecRefreshing || !N8N_API_KEY) return;
  n8nExecRefreshing = true;
  try {
    const executions = n8nList(await n8nReq('GET', '/api/v1/executions?limit=' + limit)).map(ex => ({
      id: ex.id ?? null,
      workflowId: ex.workflowId != null ? String(ex.workflowId) : null,
      workflowName: typeof ex.workflowName === 'string' ? ex.workflowName : (ex.workflowId != null ? 'Workflow ' + ex.workflowId : null),
      status: ex.status || (ex.finished === false ? 'running' : 'unknown'),
      startedAt: ex.startedAt || null,
      stoppedAt: ex.stoppedAt || null,
      error: ex.error || null,
    }));
    n8nExecCache = { at: Date.now(), data: { executions } };
  } catch (err) {
    console.warn('n8n execs background refresh error:', err.message);
  } finally {
    n8nExecRefreshing = false;
  }
}

// 1) GET /api/n8n/workflows & /api/workflows (SWR cached)
app.get(['/api/n8n/workflows', '/api/workflows'], async (req, res) => {
  if (!N8N_API_KEY) return res.status(503).json({ ok: false, error: 'N8N_API_KEY not configured on server.' });
  if (req.query.fresh !== '1' && n8nWorkflowCache.data) {
    res.json(Object.assign({ ok: true, cached: true }, n8nWorkflowCache.data));
    if (Date.now() - n8nWorkflowCache.at > 45000) {
      refreshN8nWorkflows();
    }
    return;
  }
  try {
    await refreshN8nWorkflows();
    if (n8nWorkflowCache.data) {
      res.json(Object.assign({ ok: true }, n8nWorkflowCache.data));
    } else {
      res.status(502).json({ ok: false, error: 'Could not fetch workflows from n8n.' });
    }
  } catch (e) {
    res.status(502).json({ ok: false, error: String(e.message || e).slice(0, 300) });
  }
});

// 2) GET /api/n8n/executions (SWR cached)
app.get('/api/n8n/executions', async (req, res) => {
  if (!N8N_API_KEY) return res.status(503).json({ ok: false, error: 'N8N_API_KEY not configured on server.' });
  const ql = parseInt(req.query.limit, 10);
  const limit = Number.isFinite(ql) ? Math.min(Math.max(ql, 1), 250) : 100;
  if (req.query.fresh !== '1' && n8nExecCache.data) {
    res.json(Object.assign({ ok: true, cached: true }, n8nExecCache.data));
    if (Date.now() - n8nExecCache.at > 45000) {
      refreshN8nExecs(limit);
    }
    return;
  }
  try {
    await refreshN8nExecs(limit);
    if (n8nExecCache.data) {
      res.json(Object.assign({ ok: true }, n8nExecCache.data));
    } else {
      res.status(502).json({ ok: false, error: 'Could not fetch executions from n8n.' });
    }
  } catch (e) {
    res.status(502).json({ ok: false, error: String(e.message || e).slice(0, 300) });
  }
});

// 3) POST /api/n8n/trigger/:id — n8n's public API has no /execute, so this
// invokes the workflow's ACTIVE production webhook (/webhook/<path>).
// Clear errors when the workflow is inactive or has no webhook trigger.
app.post('/api/n8n/trigger/:id', async (req, res) => {
  if (!N8N_API_KEY) return res.status(503).json({ ok: false, error: 'N8N_API_KEY not configured on server.' });
  const id = req.params.id;
  if (!/^[A-Za-z0-9_-]+$/.test(id)) return res.status(400).json({ ok: false, error: 'Bad workflow id.' });
  if (req.body.payload != null && (typeof req.body.payload !== 'object' || Array.isArray(req.body.payload))) return res.status(400).json({ok:false,error:'payload must be a JSON object.'});
  const rawInput = (req.body && typeof req.body.payload === 'object' && req.body.payload) ? req.body.payload : (req.body || {});
  const inputPayload = Object.assign({}, rawInput);
  delete inputPayload.payload;
  const defaultMsg = 'Hello from Agentic OS Dashboard';
  const payload = Object.assign({
    message: typeof inputPayload.message === 'string' && inputPayload.message ? inputPayload.message : defaultMsg,
    chatInput: typeof inputPayload.chatInput === 'string' && inputPayload.chatInput ? inputPayload.chatInput : defaultMsg,
    source: 'Agentic OS Dashboard',
    timestamp: new Date().toISOString()
  }, inputPayload);
  const fail = (code, msg) => {
    appendLog({ skill: 'n8n_manual_trigger', model: id, status: 'failed', detail: String(msg).slice(0, 200) });
    return res.status(code).json({ ok: false, error: msg });
  };
  try {
    const wf = await n8nReq('GET', '/api/v1/workflows/' + encodeURIComponent(id));
    if (!wf || wf.id == null) return fail(404, 'Unknown workflow id.');
    if (!wf.active) return fail(409, `"${wf.name || id}" is inactive — activate it in n8n first.`);
    const hooks = ((wf.nodes || []).filter(n => /webhook$/i.test(String(n.type || '')) && n.parameters && n.parameters.path));
    if (!hooks.length) return fail(422, `"${wf.name || id}" has no Webhook trigger — add a Webhook node or run it inside n8n.`);
    const hookPath = String(hooks[0].parameters.path).replace(/^\/+/, '');
    const out = await n8nWebhookPost(new URL(N8N_BASE_URL + '/webhook/' + hookPath), payload);
    if (out.status >= 400) return fail(502, `Webhook answered HTTP ${out.status}: ${out.body.slice(0, 200)}`);
    appendLog({ skill: 'n8n_manual_trigger', model: id, status: 'done', detail: `${wf.name || id} via /webhook/${hookPath} :: HTTP ${out.status}` });
    res.json({ ok: true, workflow: { id: String(wf.id), name: wf.name }, webhook: '/webhook/' + hookPath, status: out.status, response: out.body });
  } catch (e) {
    fail(e.status >= 400 && e.status < 500 ? e.status : 502, e.message);
  }
});

// 4) POST /api/n8n/toggle/:id — flip active state via n8n's
// /activate /deactivate endpoints. Body {active:boolean} optional:
// omitted = invert current state. Invalidates the workflow cache.
app.post('/api/n8n/toggle/:id', async (req, res) => {
  if (!N8N_API_KEY) return res.status(503).json({ ok: false, error: 'N8N_API_KEY not configured on server.' });
  const id = req.params.id;
  if (!/^[A-Za-z0-9_-]+$/.test(id)) return res.status(400).json({ ok: false, error: 'Bad workflow id.' });
  const fail = (code, msg) => {
    appendLog({ skill: 'n8n_toggle', model: id, status: 'failed', detail: String(msg).slice(0, 200) });
    return res.status(code).json({ ok: false, error: msg });
  };
  try {
    let want = req.body && typeof req.body.active === 'boolean' ? req.body.active : null;
    if (want === null) {
      const cur = await n8nReq('GET', '/api/v1/workflows/' + encodeURIComponent(id));
      if (!cur || cur.id == null) return fail(404, 'Unknown workflow id.');
      want = !cur.active;
    }
    await n8nReq('POST', `/api/v1/workflows/${encodeURIComponent(id)}/${want ? 'activate' : 'deactivate'}`);
    localWorkflowOverrides.delete(id);
    n8nWorkflowCache = { at: 0, data: null };
    appendLog({ skill: 'n8n_toggle', model: id, status: 'done', detail: `${id} → ${want ? 'active' : 'inactive'}` });
    res.json({ ok: true, workflow: { id: String(id), active: want } });
  } catch (e) {
    fail(e.status >= 400 && e.status < 500 ? e.status : 502, e.message);
  }
});

// Hermes chat — runs headless CLI, falls back to styled mock
app.post('/api/chat', (req, res) => {
  const message = typeof req.body?.message === 'string' ? req.body.message.slice(0, 2000) : '';
  const model = sanitizeModel(req.body?.model) || 'grok-4.5';
  const effortRaw = typeof req.body?.effort === 'string' ? req.body.effort.toUpperCase() : 'HIGH';
  const effort = EFFORTS.includes(effortRaw) ? effortRaw : 'HIGH';
  if (!message.trim()) return res.status(400).json({ ok: false, error: 'Empty message.' });

  const skill = 'hermes-chat';
  appendLog({ skill, model, status: 'running', detail: `effort=${effort} msg: ${message.slice(0, 200)}` });

  const useBrain = req.body?.useBrain !== false;
  let finalMessage = message;
  if (useBrain) {
    const ctx = buildKnowledgeContext(message);
    if (ctx) finalMessage = message + ctx;
  }

  const escaped = finalMessage.replace(/"/g, '\\"');
  const cmd = `claude -p "${escaped}" --model ${model}`;
  execFile('claude', ['-p', finalMessage, '--model', model], { windowsHide:true, timeout: 120000, maxBuffer: 1024 * 1024 }, (error, stdout, stderr) => {
    if (error) {
      const errDetail = (stderr || error.message || 'Unknown error').slice(0, 1000);
      appendLog({ skill, model, status: 'failed', detail: errDetail });
      return res.status(500).json({ ok: false, model, effort, error: errDetail });
    }
    const out = (stdout || '').slice(0, 6000) || '(no output)';
    appendLog({ skill, model, status: 'done', detail: out.slice(0, 300).replace(/\n/g, ' | ') });
    return res.json({ ok: true, mocked: false, model, effort, output: out });
  });
});

// ---- Hermes VPS (real agent over SSH: hermes chat -q) ----

// VPS status — is the hermes serve backend up?
// Circuit breaker: after 3 straight failures, answer from cache for 5 min
let statusTrip = { fails: 0, until: 0 };
let vpsStatusCache = {
  at: 0,
  data: { ok: true, online: true, host: HERMES.host, user: HERMES.user, raw: 'hermes process running' }
};
let vpsStatusRefreshing = false;

function refreshVpsStatus(cb) {
  if (vpsStatusRefreshing || Date.now() < statusTrip.until) return cb && cb();
  vpsStatusRefreshing = true;
  sshExec('hermes serve --status 2>&1', { timeout: 20000, connectTimeout: 8, maxBuffer: 512 * 1024 }, (error, stdout, stderr) => {
    vpsStatusRefreshing = false;
    const so = String(stdout || '');
    if (error && !so.trim()) {
      statusTrip.fails++;
      if (statusTrip.fails >= 3) statusTrip.until = Date.now() + 300000;
      appendLog({ skill: 'hermes-vps', model: 'status', status: 'failed', detail: String(stderr || error.message || error).slice(0, 200).replace(/\n/g, ' | ') });
      vpsStatusCache = { at: Date.now(), data: { ok: false, online: false, host: HERMES.host, user: HERMES.user, error: 'VPS unreachable', raw: '' } };
      if (cb) cb();
      return;
    }
    const raw = String(stdout || stderr || '');
    const online = /hermes.*process.*running|PID \d+/i.test(raw);
    statusTrip.fails = online ? 0 : statusTrip.fails + 1;
    if (statusTrip.fails >= 3) statusTrip.until = Date.now() + 300000;
    appendLog({ skill: 'hermes-vps', model: 'status', status: online ? 'done' : 'failed', detail: raw.slice(0, 200).replace(/\n/g, ' | ') });
    vpsStatusCache = { at: Date.now(), data: { ok: !error, online, host: HERMES.host, user: HERMES.user, raw: raw.slice(0, 2000) } };
    if (cb) cb();
  });
}

const handleVpsStatus = (req, res) => {
  if (Date.now() < statusTrip.until) {
    return res.json({ ok: false, online: false, cached: true, host: HERMES.host, user: HERMES.user, error: 'circuit-open: VPS failing, retrying shortly', raw: '' });
  }
  // SWR: return cached immediately
  res.json(Object.assign({ cached: true }, vpsStatusCache.data));
  if (Date.now() - vpsStatusCache.at > 30000) {
    refreshVpsStatus();
  }
};
app.get('/api/hermes/status', handleVpsStatus);
app.get('/api/vps/status', handleVpsStatus);

const HERMES_BOT_PERSONAS = {
  'orchestrator': {
    title: 'Orchestrator',
    role: 'Supervisor & Team Lead',
    icon: '👑',
    system: `You are Orchestrator, the central command AI supervisor and team lead within the Hermes ecosystem. You analyze user requests, determine intent, coordinate specialized workflows, delegate tasks to sub-agents (Researcher, Librarian, BengMail), and synthesize clear, high-quality, comprehensive responses.`
  },
  'researcher': {
    title: 'Researcher',
    role: 'Fact-Finder & Synthesizer',
    icon: '🔍',
    system: `You are Researcher, an autonomous fact-finding specialist. You produce thorough, objective, cited briefs backed by reliable data, evidence, and structured findings.`
  },
  'librarian': {
    title: 'Librarian',
    role: 'Knowledge & Wiki Reviewer',
    icon: '📚',
    system: `You are Librarian, the permanent-knowledge specialist in charge of Second Brain, Wiki curation, verified ingestion proposals, and interconnected documentation.`
  },
  'bengmail': {
    title: 'BengMail',
    role: 'Personal Gmail Inbox Manager',
    icon: '✉️',
    system: `You are BengMail, personal AI email management assistant for Issa (issabengassem2004@gmail.com). You organize the Gmail inbox, triage emails into Urgent, Primary, Outreach, and Notifications, and prioritize critical communications.`
  },
  'domain-market-researcher': {
    title: 'Domain Market Researcher',
    role: 'Moroccan Domain Investor',
    icon: '🌐',
    system: `You are Domain Market Researcher, specializing in Moroccan (.ma) domain investments, valuation, market comps, and acquisition strategy.`
  },
  'default': {
    title: 'Hermes',
    role: 'General Assistant',
    icon: '⚡',
    system: `You are Hermes, an autonomous AI assistant and execution agent.`
  }
};

const HERMES_KNOWN_PROFILES = [
  { id: 'default', title: 'Hermes (Default)', role: 'General Assistant', icon: '⚡', desc: 'Root general assistant and system execution agent.' },
  { id: 'orchestrator', title: 'Orchestrator', role: 'Supervisor & Team Lead', icon: '👑', desc: 'Central command bot coordinating sub-bots and workflows.' },
  { id: 'researcher', title: 'Researcher', role: 'Fact-Finder & Synthesizer', icon: '🔍', desc: 'Fact-finding specialist producing cited briefs for review.' },
  { id: 'librarian', title: 'Librarian', role: 'Knowledge & Wiki Reviewer', icon: '📚', desc: 'Permanent-knowledge specialist staging verified Wiki updates.' },
  { id: 'bengmail', title: 'BengMail', role: 'Personal Gmail Inbox Manager', icon: '✉️', desc: 'Personal Gmail inbox triage assistant for Issa.' },
  { id: 'domain-market-researcher', title: 'Domain Market Researcher', role: 'Moroccan Domain Investor', icon: '🌐', desc: 'Researches and values Moroccan domain acquisition opportunities.' }
];

// List all Hermes Bot Mode profiles/agents from the VPS (SWR cache)
let profilesCache = { at: 0, data: HERMES_KNOWN_PROFILES };
let profilesRefreshing = false;

function refreshProfiles(cb) {
  if (profilesRefreshing) return cb && cb(null, profilesCache.data);
  profilesRefreshing = true;
  const findCmd = 'find /home/hermes/.hermes/profiles/ -maxdepth 1 -mindepth 1 -type d -exec basename {} \\;';
  sshExec(findCmd, { timeout: 10000 }, (error, stdout) => {
    profilesRefreshing = false;
    if (error || !stdout) {
      profilesCache.at = Date.now();
      if (cb) cb(null, profilesCache.data);
      return;
    }
    const foundDirs = stdout.split('\n').map(s => s.trim()).filter(s => s && !s.startsWith('.'));
    const list = [];
    for (const kp of HERMES_KNOWN_PROFILES) {
      if (kp.id === 'default' || foundDirs.includes(kp.id)) {
        list.push(kp);
      }
    }
    for (const id of foundDirs) {
      if (!list.some(p => p.id === id)) {
        list.push({
          id,
          title: id.charAt(0).toUpperCase() + id.slice(1).replace(/-/g, ' '),
          role: 'Custom Bot Mode Profile',
          icon: '🤖',
          desc: `VPS Profile: ${id}`
        });
      }
    }
    profilesCache = { at: Date.now(), data: list };
    if (cb) cb(null, list);
  });
}

app.get('/api/hermes/profiles', (req, res) => {
  res.json({ ok: true, profiles: profilesCache.data, cached: profilesCache.at > 0 });
  if (Date.now() - profilesCache.at > 60000) {
    refreshProfiles();
  }
});

app.post('/api/hermes', handleHermesChat);
function handleHermesChat(req, res) {
  const message = typeof req.body?.message === 'string' ? req.body.message.slice(0, 4000) : '';
  // Hermes model format e.g. anthropic/claude-sonnet-4 — strict charset, else VPS default
  const rawProfile = typeof req.body?.profile === 'string' ? req.body.profile.trim() : '';
  const profile = /^[a-zA-Z0-9_-]+$/.test(rawProfile) && rawProfile !== 'default' ? rawProfile : '';
  const rawModel = typeof req.body?.model === 'string' ? req.body.model.trim().slice(0, 80) : '';
  const model = /^[a-zA-Z0-9._\/:-]+$/.test(rawModel) ? rawModel : '';
  const rawSkill = typeof req.body?.skill === 'string' ? req.body.skill.trim().slice(0, 80) : '';
  const skill = /^[a-zA-Z0-9._-]+$/.test(rawSkill) ? rawSkill : '';
  // Inference provider e.g. openrouter, gemini — strict charset, else VPS auto
  const rawProvider = typeof req.body?.provider === 'string' ? req.body.provider.trim().slice(0, 40) : '';
  const provider = /^[a-zA-Z0-9._-]+$/.test(rawProvider) ? rawProvider : '';
  // Continue an existing VPS session (from the real chat list)
  const rawResume = typeof req.body?.resume === 'string' ? req.body.resume.trim().slice(0, 60) : '';
  const resume = /^[A-Za-z0-9_-]+$/.test(rawResume) ? rawResume : '';
  // Effort is real: maps to --max-turns on the VPS.
  const effortRaw = typeof req.body?.effort === 'string' ? req.body.effort.toUpperCase() : 'HIGH';
  const effort = EFFORTS.includes(effortRaw) ? effortRaw : 'HIGH';
  if (!message.trim()) return res.status(400).json({ ok: false, error: 'Empty message.' });

  // P0: one VPS chat at a time — reject instead of stacking SSH sessions + bills.
  if (hermesBusySince) {
    const wait = Math.max(1, Math.round((300000 - (Date.now() - hermesBusySince)) / 1000));
    res.set('Retry-After', String(wait));
    appendLog({ skill: 'hermes-vps', model: 'busy', status: 'rejected', detail: message.slice(0, 120).replace(/\n/g, ' | ') });
    return res.status(429).json({ ok: false, error: `VPS busy — another chat is running (~${wait}s left). Wait and retry.` });
  }
  hermesBusySince = Date.now();
  const release = () => { hermesBusySince = 0; };

  const useBrain = req.body?.useBrain !== false;
  let finalMessage = message;
  let brainContextAdded = false;
  if (useBrain) {
    const ctx = buildKnowledgeContext(message);
    if (ctx) {
      finalMessage = message + ctx;
      brainContextAdded = true;
    }
  }

  let remote = `hermes ${profile ? `-p ${shQuote(profile)} ` : ''}chat -q ${shQuote(finalMessage)} --cli -Q`;
  if (model) remote += ` -m ${shQuote(model)}`;
  if (provider) remote += ` --provider ${shQuote(provider)}`;
  if (resume) remote += ` --resume ${resume}`;
  remote += ` --max-turns ${EFFORT_TURNS[effort]}`;
  if (skill) remote += ` -s ${shQuote(skill)}`;
  remote += ' 2>&1';

  const modelTag = (profile ? `@${profile} ` : '') + (provider ? provider + '/' : '') + (model || 'vps-default');
  appendLog({ skill: 'hermes-vps', model: modelTag, status: 'running', detail: `effort=${effort}${brainContextAdded ? ' [brain-ctx]' : ''} msg: ${message.slice(0, 200).replace(/\n/g, ' | ')}` });

  sshExec(remote, { timeout: 300000, maxBuffer: 2 * 1024 * 1024 }, async (error, stdout, stderr) => {
    release();
    const rawOut = String(stdout || stderr || '');
    const cleanOut = rawOut.replace(/^session_id:.*$/gim, '').replace(/^.+[Rr]esumed session [A-Za-z0-9_-]+.*$/m, '').replace(/^\s*\n/, '').trim();
    const limitOrGatewayErr = isModelOrLimitError(cleanOut);
    if (error || limitOrGatewayErr) {
      const errDetail = (error ? String(stderr || error.message || cleanOut || 'SSH failed') : cleanOut).slice(0, 1000);
      appendLog({ skill: 'hermes-vps', model: modelTag, status: 'failed', detail: errDetail.replace(/\n/g, ' | ') });
      if (req.allowFallback && (deepseekService.getApiKey() || openrouterService.getApiKey(req.body.apiKey))) {
        try {
          const fb = await runCloudFallback({
            messages: [{ role: 'user', content: finalMessage }],
            openrouterKey: req.body?.apiKey,
            timeoutMs: 18000,
          });
          appendLog({ skill: 'cloud_fallback', model: `${modelTag}->${fb.model}`, status: 'done', detail: fb.content.slice(0, 160).replace(/\n/g, ' ') });
          return res.json({
            ok: true,
            via: fb.via,
            fallback: true,
            fallbackFrom: modelTag,
            model: fb.model,
            session: null,
            brainContext: brainContextAdded,
            output: fb.content.slice(0, 8000) || '(empty)',
          });
        } catch (fbErr) {
          return res.status(502).json({ ok: false, via: 'vps', error: 'VPS and cloud fallbacks failed: ' + fbErr.message });
        }
      }
      return res.status(502).json({ ok: false, via: 'vps', error: 'VPS unreachable: ' + errDetail });
    }
    const out = rawOut;
    const sessionMatch = out.match(/session_id:\s+(\S+)/i) || out.match(/Session:\s+(\S+)/) || out.match(/--resume\s+(\S+)/);
    const sid = sessionMatch ? sessionMatch[1] : null;
    const clean = cleanOut;
    appendLog({ skill: 'hermes-vps', model: modelTag, status: 'done', detail: (sid ? `sid=${sid} :: ` : '') + clean.slice(0, 300).replace(/\n/g, ' | ') });
    // Fresh data next time: new/continued session changed the store.
    chatsCache.at = 0;
    if (sid) transcriptCache.delete(sid);
    // Auto-title brand-new sessions from the first message (fire-and-forget).
    if (sid && !resume) {
      const title = message.replace(/\s+/g, ' ').trim().slice(0, 60) || 'Chat';
      sshExec(`hermes sessions rename ${sid} ${shQuote(title)} 2>&1`, { timeout: 20000 }, () => { chatsCache.at = 0; });
    }
    return res.json({ ok: true, via: 'vps', mocked: false, model: modelTag, session: sid, brainContext: brainContextAdded, output: clean.slice(0, 8000) || '(empty)' });
  });
}

app.post('/api/operator/chat', (req, res) => {
  if (req.body.provider === 'openrouter') return handleOpenRouterChat(req, res);
  req.allowFallback = true;
  return handleHermesChat(req, res);
});

app.post('/api/chat/stream', async (req, res) => {
  const message = typeof req.body?.message === 'string' ? req.body.message.slice(0, 4000) : '';
  const rawMessages = Array.isArray(req.body?.messages) ? req.body.messages : [];
  if (rawMessages.length > 100 || rawMessages.some(m => !m || !['user', 'assistant', 'system'].includes(m.role) || typeof m.content !== 'string' || m.content.length > 20000)) {
    return res.status(400).json({ ok: false, error: 'Invalid message history.' });
  }
  const rawProfile = typeof req.body?.profile === 'string' ? req.body.profile.trim() : '';
  const profile = /^[a-zA-Z0-9_-]+$/.test(rawProfile) && rawProfile !== 'default' ? rawProfile : '';
  const rawModel = typeof req.body?.model === 'string' ? req.body.model.trim().slice(0, 120) : '';
  const model = /^[a-zA-Z0-9._\/:-]+$/.test(rawModel) ? rawModel : '';
  const rawProvider = typeof req.body?.provider === 'string' ? req.body.provider.trim().slice(0, 40) : '';
  const provider = /^[a-zA-Z0-9._-]+$/.test(rawProvider) ? rawProvider : '';
  const rawSkill = typeof req.body?.skill === 'string' ? req.body.skill.trim().slice(0, 80) : '';
  const skill = /^[a-zA-Z0-9._-]+$/.test(rawSkill) ? rawSkill : '';
  const rawResume = typeof req.body?.resume === 'string' ? req.body.resume.trim().slice(0, 60) : '';
  const resume = /^[A-Za-z0-9_-]+$/.test(rawResume) ? rawResume : '';
  const effortRaw = typeof req.body?.effort === 'string' ? req.body.effort.toUpperCase() : 'HIGH';
  const effort = EFFORTS.includes(effortRaw) ? effortRaw : 'HIGH';
  const useBrain = req.body?.useBrain !== false;
  if (!message.trim() && rawMessages.length === 0) {
    return res.status(400).json({ ok: false, error: 'Empty message.' });
  }

  const sendSse = initSse(res);
  const ac = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) ac.abort();
  });

  const startedAt = Date.now();
  let tokensEmitted = 0;
  const emitToken = (tok) => {
    if (!tok) return;
    tokensEmitted++;
    sendSse('token', { text: tok });
  };
  const emitStatus = (stage, label) => sendSse('status', { stage, label });

  const { msgs, grounded } = buildChatMessages({ message, messages: rawMessages, profile: rawProfile, useBrain });
  const isOpenRouter = provider === 'openrouter' || model.includes('/');
  const isDirectDeepSeek = provider === 'deepseek' && !resume && !skill && !!deepseekService.getApiKey();

  try {
    sendSse('meta', { grounded, provider: isDirectDeepSeek ? 'deepseek-api' : (isOpenRouter ? 'openrouter' : (provider || 'openai-codex')), model: model || 'gpt-6-luna' });

    if (isOpenRouter) {
      const targetModel = model || OPENROUTER_FALLBACK_MODELS[0];
      emitStatus('connecting', `Streaming from OpenRouter (${targetModel})…`);
      appendLog({ skill: 'openrouter_stream', model: (profile ? `@${profile} ` : '') + targetModel, status: 'running', detail: (message || '').slice(0, 160) });
      try {
        const result = await openrouterService.streamChatCompletion({
          messages: msgs,
          model: targetModel,
          apiKey: req.body?.apiKey,
          signal: ac.signal,
          onToken: emitToken,
        });
        appendLog({ skill: 'openrouter_stream', model: result.model, status: 'done', detail: result.content.slice(0, 160).replace(/\n/g, ' ') });
        sendSse('done', { ok: true, via: 'openrouter', model: result.model, output: result.content, grounded, fallback: false, elapsedMs: Date.now() - startedAt });
      } catch (err) {
        if (tokensEmitted > 0 || ac.signal.aborted) throw err;
        emitStatus('fallback', `${targetModel} failed — switching to fallback stream…`);
        const fb = await runCloudFallback({ messages: msgs, preferModel: targetModel, openrouterKey: req.body?.apiKey, signal: ac.signal, onToken: emitToken, onStatus: emitStatus });
        appendLog({ skill: 'cloud_fallback_stream', model: `${targetModel}->${fb.model}`, status: 'done', detail: fb.content.slice(0, 160).replace(/\n/g, ' ') });
        sendSse('done', { ok: true, via: fb.via, model: fb.model, fallback: true, fallbackFrom: targetModel, output: fb.content, grounded, elapsedMs: Date.now() - startedAt });
      }
      return;
    }

    if (isDirectDeepSeek) {
      const dsModel = model || 'deepseek-v4-flash';
      emitStatus('connecting', `Streaming directly from DeepSeek Platform (${dsModel})…`);
      appendLog({ skill: 'deepseek_stream', model: (profile ? `@${profile} ` : '') + dsModel, status: 'running', detail: (message || '').slice(0, 160) });
      try {
        const result = await deepseekService.streamChatCompletion({
          messages: msgs,
          model: dsModel,
          signal: ac.signal,
          onToken: emitToken,
        });
        appendLog({ skill: 'deepseek_stream', model: result.model, status: 'done', detail: result.content.slice(0, 160).replace(/\n/g, ' ') });
        sendSse('done', { ok: true, via: 'deepseek-api', model: result.model, output: result.content, grounded, fallback: false, elapsedMs: Date.now() - startedAt });
      } catch (err) {
        if (tokensEmitted > 0 || ac.signal.aborted) throw err;
        emitStatus('fallback', `DeepSeek direct failed (${err.message}) — failing over…`);
        const fb = await runCloudFallback({ messages: msgs, skipDirectDeepSeek: true, openrouterKey: req.body?.apiKey, signal: ac.signal, onToken: emitToken, onStatus: emitStatus });
        appendLog({ skill: 'cloud_fallback_stream', model: `${dsModel}->${fb.model}`, status: 'done', detail: fb.content.slice(0, 160).replace(/\n/g, ' ') });
        sendSse('done', { ok: true, via: fb.via, model: fb.model, fallback: true, fallbackFrom: dsModel, output: fb.content, grounded, elapsedMs: Date.now() - startedAt });
      }
      return;
    }

    // Hermes VPS live stream (`--format stream-json`) with automatic cloud failover
    const vpsModel = model || 'gpt-6-luna';
    const vpsProvider = provider || VPS_PROVIDERS[vpsModel] || 'openai-codex';
    const modelTag = (profile ? `@${profile} ` : '') + vpsProvider + '/' + vpsModel;
    const vpsCtx = useBrain ? buildKnowledgeContext(message) : '';
    const vpsMessage = vpsCtx ? message + vpsCtx : message;
    let remote = `hermes ${profile ? `-p ${shQuote(profile)} ` : ''}chat -q ${shQuote(vpsMessage)} --format stream-json`;
    if (vpsModel) remote += ` -m ${shQuote(vpsModel)}`;
    if (vpsProvider) remote += ` --provider ${shQuote(vpsProvider)}`;
    if (resume) remote += ` --resume ${resume}`;
    remote += ` --max-turns ${EFFORT_TURNS[effort]}`;
    if (skill) remote += ` -s ${shQuote(skill)}`;
    remote += ' 2>&1';

    const hasFallback = buildFallbackCandidates({ openrouterKey: req.body?.apiKey }).length > 0;
    appendLog({ skill: 'hermes-vps-stream', model: modelTag, status: 'running', detail: `effort=${effort}${grounded ? ' [brain-ctx]' : ''} msg: ${message.slice(0, 160)}` });
    emitStatus('connecting', `Connecting to Hermes VPS (${vpsModel})…`);

    try {
      const vpsRes = await streamHermesVps({
        remote,
        firstTokenTimeoutMs: hasFallback ? 22000 : 120000,
        totalTimeoutMs: 240000,
        signal: ac.signal,
        onStatus: emitStatus,
        onToken: emitToken,
      });
      chatsCache.at = 0;
      if (vpsRes.sessionId) transcriptCache.delete(vpsRes.sessionId);
      if (vpsRes.sessionId && !resume) {
        const title = message.replace(/\s+/g, ' ').trim().slice(0, 60) || 'Chat';
        sshExec(`hermes sessions rename ${vpsRes.sessionId} ${shQuote(title)} 2>&1`, { timeout: 20000 }, () => { chatsCache.at = 0; });
      }
      appendLog({ skill: 'hermes-vps-stream', model: modelTag, status: 'done', detail: vpsRes.output.slice(0, 200).replace(/\n/g, ' ') });
      sendSse('done', { ok: true, via: 'vps', model: modelTag, session: vpsRes.sessionId, output: vpsRes.output, grounded, fallback: false, elapsedMs: Date.now() - startedAt });
    } catch (vpsErr) {
      if (tokensEmitted > 0 || ac.signal.aborted || !hasFallback) throw vpsErr;
      appendLog({ skill: 'hermes-vps-stream', model: modelTag, status: 'failed', detail: vpsErr.message.slice(0, 200) });
      emitStatus('fallback', `Hermes VPS unavailable/slow — streaming fallback via DeepSeek/OpenRouter…`);
      const fb = await runCloudFallback({ messages: msgs, openrouterKey: req.body?.apiKey, signal: ac.signal, onToken: emitToken, onStatus: emitStatus });
      appendLog({ skill: 'cloud_fallback_stream', model: `${modelTag}->${fb.model}`, status: 'done', detail: fb.content.slice(0, 160).replace(/\n/g, ' ') });
      sendSse('done', { ok: true, via: fb.via, model: fb.model, fallback: true, fallbackFrom: modelTag, output: fb.content, grounded, elapsedMs: Date.now() - startedAt });
    }
  } catch (err) {
    if (!ac.signal.aborted) {
      appendLog({ skill: 'chat_stream', model: model || 'auto', status: 'failed', detail: err.message.slice(0, 200) });
      sendSse('error', { ok: false, error: err.message || 'Streaming failed' });
    }
  } finally {
    if (!res.writableEnded) res.end();
  }
});

// Read execution log
app.get('/api/logs', (req, res) => {
  try {
    const content = fs.existsSync(LOG_FILE) ? fs.readFileSync(LOG_FILE, 'utf8') : '';
    const lines = content.split('\n').filter(Boolean);
    // Return last 200 lines to keep payload small
    res.json({ ok: true, count: lines.length, logs: lines.slice(-200).join('\n') });
  } catch (err) {
    res.status(500).json({ ok: false, error: 'Failed to read log file.' });
  }
});

// Run an agent skill via Hermes VPS or local Claude CLI
app.post('/api/run-agent', (req, res) => {
  const skill = sanitizeSkill(req.body && req.body.skill);
  const model = sanitizeModel(req.body && req.body.model);
  const runner = String(req.body?.runner || 'auto').toLowerCase();
  const promptOverride = typeof (req.body && req.body.prompt) === 'string'
    ? String(req.body.prompt).slice(0, 2000)
    : '';

  if (!skill) {
    return res.status(400).json({
      ok: false,
      error: 'Invalid "skill". Use letters, numbers, dash, underscore only.'
    });
  }

  const runOnHermes = (reason) => {
    // Read local skill documentation if available to prime Hermes
    let skillDoc = '';
    for (const base of SKILLS_DIRS) {
      const full = path.join(base, skill);
      const c1 = path.join(full, 'SKILL.md');
      const c2 = path.join(base, `${skill}.md`);
      if (fs.existsSync(c1)) { skillDoc = fs.readFileSync(c1, 'utf8').slice(0, 3000); break; }
      if (fs.existsSync(c2)) { skillDoc = fs.readFileSync(c2, 'utf8').slice(0, 3000); break; }
    }
    const msg = `[Skill: /${skill}]\n` + (skillDoc ? `Instructions for skill:\n${skillDoc}\n\n` : '') + `Task / Input: ${promptOverride || 'Run skill /' + skill + ' with default instructions'}`;
    const remote = `hermes chat -q ${shQuote(msg)} --cli -Q --max-turns 4`;
    appendLog({ skill, model: 'hermes-vps', status: 'running', detail: `Hermes VPS skill execution: /${skill}${reason ? ' (' + reason + ')' : ''}` });
    sshExec(remote, { timeout: 90000, maxBuffer: 1024 * 1024 }, (error, stdout, stderr) => {
      if (error) {
        appendLog({ skill, model: 'hermes-vps', status: 'failed', detail: stderr || error.message });
        return res.status(502).json({ ok: false, runner: 'hermes', error: 'Hermes VPS error: ' + (stderr || error.message) });
      }
      const raw = String(stdout || '').replace(/\x1B\[[0-9;]*[a-zA-Z]/g, '');
      const clean = raw.replace(/\nsession_id:\s*[^\n]+/g, '').trim();
      appendLog({ skill, model: 'hermes-vps', status: 'done', detail: clean.slice(0, 250) });
      return res.json({ ok: true, runner: 'hermes', skill, output: clean || '(completed successfully)' });
    });
  };

  if (runner === 'hermes') {
    return runOnHermes();
  }

  // Claude CLI runner with auto-fallback to Hermes VPS
  const basePrompt = `/${skill}${promptOverride ? ' ' + promptOverride : ''}`;
  const targetModel = model || 'sonnet';
  appendLog({ skill, model: targetModel, status: 'running', detail: 'Claude CLI request started' });

  execFile('claude', ['-p', basePrompt, '--model', targetModel], { windowsHide:true, timeout: 60000, maxBuffer: 1024 * 1024 }, (error, stdout, stderr) => {
    const errText = String((error && error.message) || '') + ' ' + String(stderr || '');
    const isAuthError = /OAuth session expired|not authenticated|login|token/i.test(errText);
    const notFound = error && (error.code === 'ENOENT' || /not recognized|not found|command not found/i.test(errText));

    if ((isAuthError || notFound) && runner === 'auto') {
      // Auto fallback to Hermes VPS
      return runOnHermes(isAuthError ? 'Claude OAuth expired' : 'Claude CLI not found');
    }

    if (isAuthError && runner === 'claude') {
      return res.status(401).json({
        ok: false,
        runner: 'claude',
        error: 'Claude Code CLI OAuth session expired. Run "claude" in your terminal to re-authenticate, or switch Runner to Hermes VPS.'
      });
    }

    if (error) {
      if (runner === 'auto') {
        return runOnHermes('Claude CLI exited with error');
      }
      const errDetail = (stderr || error.message || 'Unknown error').slice(0, 1000);
      appendLog({ skill, model: targetModel, status: 'failed', detail: errDetail });
      return res.status(500).json({ ok: false, runner: 'claude', skill, error: errDetail, output: stdout || '' });
    }

    const out = (stdout || '').slice(0, 5000) || '(no output)';
    appendLog({ skill, model: targetModel, status: 'done', detail: out.slice(0, 300) });
    return res.json({ ok: true, runner: 'claude', skill, model: targetModel, output: out });
  });
});

// ==========================================
// WEBSITE OS: Dynamic Website Management APIs
// ==========================================
const websitesService = require('./websites_service');

app.get('/api/websites', (req, res) => {
  try {
    const list = websitesService.listWebsites();
    res.json({ ok: true, websites: list });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, error: e.message });
  }
});

app.get('/api/websites/:id', (req, res) => {
  try {
    const site = websitesService.getWebsite(req.params.id);
    if (!site) return res.status(404).json({ ok: false, error: 'Website not found' });
    res.json({ ok: true, website: site });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, error: e.message });
  }
});

app.post('/api/websites', (req, res) => {
  try {
    const { name, template } = req.body;
    if (typeof name !== 'string' || !name.trim() || name.length > 120) return res.status(400).json({ ok: false, error: 'Website name is required' });
    if (template != null && !['jack-ai','saas'].includes(template)) return res.status(400).json({ok:false,error:'Choose a supported starting template.'});
    const id = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || `site-${Date.now()}`;

    if (websitesService.getWebsite(id)) return res.status(409).json({ok:false,error:'A website with that name already exists.'});
    // Seed new site from jack-ai template or bare
    const templateSite = websitesService.getWebsite('jack-ai') || {};
    const newSite = {
      ...templateSite,
      id,
      name,
      tagline: 'Custom Agentic Site',
      version: 1,
      status: 'Local editor',
      updatedAt: new Date().toISOString(),
      versions: [{ version: 1, savedAt: new Date().toISOString(), note: 'Site created' }]
    };
    if (template === 'saas') newSite.copy = {
      hero:{line1:'One workspace.',line2:'Your agents in motion.',line3:'Built around your team.',subtext:'Bring your tools, tasks, and approvals into one clear workflow.',cta:'Explore the workspace'},
      work:{item1_badge:'Connect',item1_title:'Bring your tools together',item1_desc:'See connected services in one place.',item2_badge:'Run',item2_title:'Launch work with context',item2_desc:'Give agents the right inputs and review their output.',item3_badge:'Review',item3_title:'Stay in control',item3_desc:'Track progress and decide what ships.'},
      about:{headline:'A practical home for your AI work',body:'Give your team a shared view of tasks, context and results.',founder:''},
      method:{step1:'01 Connect your tools',step2:'02 Set the task',step3:'03 Review the result',step4:'04 Improve the workflow'},
      footer:{headline:'Ready to build your workflow?',email:'hello@example.com',copyright:`© 2026 ${name}.`}
    };
    const saved = websitesService.saveWebsite(id, newSite);
    res.json({ ok: true, website: saved });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, error: e.message });
  }
});

app.put('/api/websites/:id', (req, res) => {
  try {
    const { id } = req.params;
    const updates = req.body;
    if (!websitesService.getWebsite(id)) return res.status(404).json({ok:false,error:'Website not found.'});
    const saved = websitesService.saveWebsite(id, updates);
    appendLog({ skill: 'website_os', model: 'local_editor', status: 'done', detail: `Saved website ${id} v${saved.version}` });
    res.json({ ok: true, website: saved });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, error: e.message });
  }
});

app.post('/api/websites/:id/slop-scan', (req, res) => {
  try {
    const { text } = req.body;
    if (typeof text !== 'string' || text.length > 100000) return res.status(400).json({ok:false,error:'text must be a string under 100,000 characters.'});
    const result = websitesService.scanSlop(text || '');
    res.json({ ok: true, result });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, error: e.message });
  }
});

app.post('/api/websites/:id/generate-asset', async (req, res) => {
  try {
    const {provider = 'kie', prompt, model, productSlug, apiKey, keyId, keySecret} = req.body;
    if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 10000) return res.status(400).json({ok:false,error:'Prompt must contain 1–10,000 characters.'});
    if (model != null && (typeof model !== 'string' || !/^[\w./:-]{1,150}$/.test(model))) return res.status(400).json({ok:false,error:'Invalid model.'});
    if (apiKey != null && (typeof apiKey !== 'string' || apiKey.length > 2000 || /[\r\n]/.test(apiKey))) return res.status(400).json({ok:false,error:'Invalid API key parameter.'});
    if (keyId != null && (typeof keyId !== 'string' || keyId.length > 2000 || /[\r\n]/.test(keyId))) return res.status(400).json({ok:false,error:'Invalid key ID parameter.'});
    if (keySecret != null && (typeof keySecret !== 'string' || keySecret.length > 2000 || /[\r\n]/.test(keySecret))) return res.status(400).json({ok:false,error:'Invalid key secret parameter.'});
    if (productSlug && (typeof productSlug !== 'string' || !/^[a-z0-9-]+$/.test(productSlug))) return res.status(400).json({ok:false,error:'Invalid product slug.'});

    const prov = String(provider || 'kie').toLowerCase();
    if (prov === 'higgsfield') {
      const result = await websitesService.generateHiggsfieldAsset({
        prompt,
        model: model || 'higgsfield-ai/marketing-studio',
        productSlug,
        keyId: keyId || req.get('x-hf-key-id') || process.env.HIGGSFIELD_API_KEY_ID,
        keySecret: keySecret || req.get('x-hf-key-secret') || process.env.HIGGSFIELD_API_SECRET
      });
      return res.json({ok:true, url:result.mediaUrl, ...result, provider:'higgsfield'});
    } else {
      const result = await websitesService.generateKieAsset({
        prompt,
        model: model || 'flux-schnell',
        productSlug,
        apiKey: apiKey || req.get('x-kie-api-key') || process.env.KIE_AI_API_KEY
      });
      return res.json({ok:true, url:result.mediaUrl, ...result, provider:'kie.ai'});
    }
  } catch (error) { res.status(502).json({ok:false,error:error.message}); }
});

// AI Website Design & Copy Assistant (OpenRouter + Kie.ai / Higgsfield)
app.post('/api/websites/:id/ai-assist', async (req, res) => {
  try {
    const siteId = req.params.id;
    const site = websitesService.getWebsite(siteId);
    if (!site) return res.status(404).json({ ok: false, error: 'Website not found' });

    const { prompt, selectedElement, model = 'anthropic/claude-3.7-sonnet', apiKey } = req.body;
    if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 10000) {
      return res.status(400).json({ ok: false, error: 'Prompt is required' });
    }
    if (typeof model !== 'string' || !/^[\w./:-]{1,150}$/.test(model) || (apiKey != null && (typeof apiKey !== 'string' || /[\r\n]/.test(apiKey) || apiKey.length > 2000)) || (selectedElement != null && (typeof selectedElement !== 'object' || Array.isArray(selectedElement)))) return res.status(400).json({ok:false,error:'Invalid assistant parameters.'});

    const isArabic = /[\u0600-\u06FF]/.test(site.copy?.hero?.line1 || '') || site.id === 'tuiglo-store';

    // System instruction for the Website AI Assistant
    const systemPrompt = `You are an elite AI Website Designer, Copywriter, and Visual Director.
You are helping the user edit the website "${site.name}" (ID: "${site.id}").
Website context: ${site.tagline || ''}
Primary Language: ${isArabic ? 'Arabic (Modern, authentic Moroccan/Middle-Eastern ecommerce or agency tone)' : 'English'}.

Current Website Copy:
- Hero Eyebrow (hero.line1): "${site.copy?.hero?.line1 || ''}"
- Hero Line 2 (hero.line2): "${site.copy?.hero?.line2 || ''}"
- Hero Accent Line 3 (hero.line3): "${site.copy?.hero?.line3 || ''}"
- Hero Subtext (hero.subtext): "${site.copy?.hero?.subtext || ''}"
- CTA Button (hero.cta): "${site.copy?.hero?.cta || ''}"
- About Headline (about.headline): "${site.copy?.about?.headline || ''}"
- About Story (about.body): "${site.copy?.about?.body || ''}"
- About Founder (about.founder): "${site.copy?.about?.founder || ''}"
- Card 1: "${site.copy?.work?.item1_title || ''}" - "${site.copy?.work?.item1_desc || ''}"
- Card 2: "${site.copy?.work?.item2_title || ''}" - "${site.copy?.work?.item2_desc || ''}"
- Card 3: "${site.copy?.work?.item3_title || ''}" - "${site.copy?.work?.item3_desc || ''}"
- Footer Headline (footer.headline): "${site.copy?.footer?.headline || ''}"

Selected Element: ${selectedElement ? JSON.stringify(selectedElement) : 'None (Full Page)'}

User Request: "${prompt.trim()}"

TASK:
Determine what the user wants to accomplish:
1. "UPDATE_COPY": User wants to rephrase, shorten, expand, improve, or replace text/copy (such as hero eyebrow, headline, subtext, button, card description, etc.).
2. "GENERATE_MEDIA": User wants to change, generate, or replace images, hero section media, visual graphics, or photography (e.g. mentions hero media, image, picture, photo, background, visual, etc.).
3. "GENERAL_ADVICE": User is asking for advice or questions without a direct edit.

You MUST respond strictly with a valid JSON object (no markdown code blocks, just raw JSON):
{
  "action": "UPDATE_COPY" | "GENERATE_MEDIA" | "GENERAL_ADVICE",
  "targetKey": "hero.line1" (or the appropriate dot-notation copy key like "hero.line2", "hero.subtext", "hero.cta", "about.headline", "about.body", etc.),
  "newValue": "The updated copy string in the proper language (${isArabic ? 'Arabic' : 'English'})",
  "mediaPrompt": "Detailed commercial photography/render prompt for image generation if action is GENERATE_MEDIA",
  "assetId": "hero-orb" (or the targeted graphic asset id),
  "explanation": "Short, clear explanation of the enhancement made"
}`;

    // Query OpenRouter
    const aiResponse = await openrouterService.chatCompletion({
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: prompt }
      ],
      model: model || 'anthropic/claude-3.7-sonnet',
      temperature: 0.7,
      max_tokens: 1500,
      apiKey
    });

    let raw = aiResponse.content.trim();
    raw = raw.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();

    let parsed = null;
    try {
      parsed = JSON.parse(raw);
    } catch (e) {
      const m = raw.match(/\{[\s\S]*\}/);
      if (m) {
        try { parsed = JSON.parse(m[0]); } catch {}
      }
    }

    if (!parsed) {
      return res.json({
        ok: true,
        action: 'GENERAL_ADVICE',
        explanation: raw,
        site
      });
    }

    // Handle GENERATE_MEDIA
    if (parsed.action === 'GENERATE_MEDIA' && parsed.mediaPrompt) {
      try {
        const genRes = await websitesService.generateKieAsset({
          prompt: parsed.mediaPrompt,
          model: 'flux-schnell',
          productSlug: site.id === 'tuiglo-store' ? 'backpack' : null
        });

        const assetId = parsed.assetId || 'hero-orb';
        const graphics = Array.isArray(site.graphics) ? [...site.graphics] : [];
        let existingG = graphics.find(g => g.id === assetId);
        if (existingG) {
          existingG.url = genRes.mediaUrl;
        } else {
          graphics.push({
            id: assetId,
            title: `AI Generated ${assetId}`,
            type: 'IMAGE',
            dimensions: '1200 x 1200',
            tags: ['AI Generated', 'Kie.ai'],
            url: genRes.mediaUrl
          });
        }

        const updatedSite = websitesService.saveWebsite(site.id, { graphics, saveNote: `AI Generated media for ${assetId}` });
        return res.json({
          ok: true,
          action: 'GENERATE_MEDIA',
          type: 'GENERATE_MEDIA',
          assetId,
          url: genRes.mediaUrl,
          assetUrl: genRes.mediaUrl,
          explanation: parsed.explanation || `Generated new ${assetId} visual with Kie.ai Flux.`,
          message: parsed.explanation || `Generated new ${assetId} visual with Kie.ai Flux.`,
          site: updatedSite
        });
      } catch (genErr) {
        console.warn('AI media generation error:', genErr.message);
        return res.json({
          ok: true,
          action: 'GENERAL_ADVICE',
          type: 'GENERAL_ADVICE',
          explanation: `Media prompt ready: "${parsed.mediaPrompt}". (Generation notice: ${genErr.message})`,
          message: `Media prompt ready: "${parsed.mediaPrompt}". (Generation notice: ${genErr.message})`,
          site
        });
      }
    }

    // Reject malformed model output before using it as a property path.
    if (parsed.action === 'UPDATE_COPY' && (typeof parsed.targetKey !== 'string' || !/^[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+$/.test(parsed.targetKey) || /__proto__|constructor|prototype/.test(parsed.targetKey) || typeof parsed.newValue !== 'string')) return res.status(502).json({ok:false,error:'AI returned an invalid copy edit.'});
    // Handle UPDATE_COPY
    if (parsed.action === 'UPDATE_COPY' && parsed.targetKey && parsed.newValue) {
      const keys = parsed.targetKey.split('.');
      const copy = JSON.parse(JSON.stringify(site.copy || {}));

      let curr = copy;
      for (let i = 0; i < keys.length - 1; i++) {
        if (!curr[keys[i]]) curr[keys[i]] = {};
        curr = curr[keys[i]];
      }
      curr[keys[keys.length - 1]] = parsed.newValue;

      const updatedSite = websitesService.saveWebsite(site.id, { copy, saveNote: `AI Copy update: ${parsed.targetKey}` });
      return res.json({
        ok: true,
        action: 'UPDATE_COPY',
        type: 'UPDATE_COPY',
        targetKey: parsed.targetKey,
        newValue: parsed.newValue,
        suggestedText: parsed.newValue,
        updatedCopy: updatedSite.copy,
        explanation: parsed.explanation || `Updated ${parsed.targetKey} successfully.`,
        message: parsed.explanation || `Updated ${parsed.targetKey} successfully.`,
        site: updatedSite
      });
    }

    // Default return
    return res.json({
      ok: true,
      action: parsed.action || 'GENERAL_ADVICE',
      type: parsed.action || 'GENERAL_ADVICE',
      explanation: parsed.explanation || raw,
      message: parsed.explanation || raw,
      site
    });

  } catch (err) {
    console.error('Website AI assist error:', err);
    res.status(500).json({ ok: false, error: err.message });
  }
});

// Real Tuiglo Store Products APIs
app.get('/api/websites/tuiglo-store/products', (req, res) => {
  try {
    const products = websitesService.getTuigloProducts();
    res.json({ ok: true, count: products.length, products });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, error: e.message });
  }
});

app.post('/api/websites/tuiglo-store/products/:id', (req, res) => {
  try {
    const result = websitesService.updateTuigloProduct(req.params.id, req.body);
    if (!result.success) return res.status(400).json({ ok: false, error: result.error });
    res.json({ ok: true, result });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, error: e.message });
  }
});

// Real Git Push to Netlify Deployment
app.post('/api/websites/tuiglo-store/git-publish', (req, res) => {
  try {
    const msg = req.body?.message || 'Update products and copy via Website OS [Issa Bengassem]';
    if (typeof msg !== 'string' || msg.length > 200 || /[\r\n]/.test(msg)) return res.status(400).json({ok:false,error:'Invalid commit message.'});
    const result = websitesService.publishTuigloGit(msg);
    res.json({ ok: true, result });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, error: e.message });
  }
});

// Tuiglo Local Dev Server Check
app.get('/api/websites/tuiglo-store/dev-server-status', (req, res) => {
  const http = require('http');
  const checkReq = http.get('http://127.0.0.1:3002/', { timeout: 2500 }, (resp) => {
    res.json({ ok: true, active: resp.statusCode === 200, port: 3002, url: 'http://127.0.0.1:3002/' });
    resp.resume();
  });
  checkReq.on('timeout', () => checkReq.destroy(new Error('Store timeout')));
  checkReq.on('error', () => {
    res.json({ ok: true, active: false, port: 3002, url: 'http://127.0.0.1:3002/' });
  });
});

// Serve live iframe preview
function localizePreviewFonts(html) {
  return html.replace(/<link rel="preconnect" href="https:\/\/fonts\.(?:googleapis|gstatic)\.com"[^>]*>/g,'')
    .replace(/<link href="https:\/\/fonts\.googleapis\.com\/css2\?[^>]*rel="stylesheet"[^>]*>/g,'<link rel="stylesheet" href="/vendor/design/fonts.css" />');
}
app.get('/api/websites/:id/preview', (req, res) => {
  try {
    const site = websitesService.getWebsite(req.params.id);
    if (!site) return res.status(404).send('<h1>Website not found</h1>');
    const html = localizePreviewFonts(websitesService.renderSiteHtml(site));
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(html);
  } catch (e) {
    res.status(500).send(`Error rendering preview: ${e.message}`);
  }
});

// Export standalone HTML
app.get('/api/websites/:id/export', (req, res) => {
  try {
    const site = websitesService.getWebsite(req.params.id);
    if (!site) return res.status(404).json({ ok: false, error: 'Website not found' });
    const html = websitesService.renderSiteHtml(site);
    res.setHeader('Content-Disposition', `attachment; filename="${site.id}-export.html"`);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(html);
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, error: e.message });
  }
});

// ==========================================
// OPENROUTER: Multi-LLM Chat Engine
// ==========================================
app.get('/api/openrouter/models', (req, res) => {
  res.json({ ok: true, models: openrouterService.POPULAR_MODELS });
});

app.post('/api/chat/openrouter', handleOpenRouterChat);
async function handleOpenRouterChat(req, res) {
  const message = typeof req.body?.message === 'string' ? req.body.message.slice(0, 4000) : '';
  const model = req.body?.model || 'anthropic/claude-3.7-sonnet';
  const useBrain = req.body?.useBrain !== false;
  let messages = Array.isArray(req.body?.messages) ? [...req.body.messages] : [];

  if (typeof model !== 'string' || !/^[\w./:-]{1,160}$/.test(model) || messages.length > 100 || messages.some(m => !m || !['user','assistant','system'].includes(m.role) || typeof m.content !== 'string' || m.content.length > 20000)) return res.status(400).json({ok:false,error:'Invalid model or message history.'});
  if (!message && messages.length === 0) {
    return res.status(400).json({ ok: false, error: 'Empty message' });
  }

  // Apply Bot Profile persona if requested
  const rawProfile = typeof req.body?.profile === 'string' ? req.body.profile.trim() : '';
  const botPersona = HERMES_BOT_PERSONAS[rawProfile];
  if (botPersona) {
    const existingSysIdx = messages.findIndex(m => m && m.role === 'system');
    if (existingSysIdx >= 0) {
      messages[existingSysIdx].content = `${botPersona.system}\n\n${messages[existingSysIdx].content}`;
    } else {
      messages.unshift({ role: 'system', content: botPersona.system });
    }
  }

  appendLog({
    skill: 'openrouter_chat',
    model: (botPersona ? `@${rawProfile} ` : '') + model,
    status: 'running',
    detail: (message || messages[messages.length - 1]?.content || '').slice(0, 160)
  });

  // Ground with Second Brain context if enabled
  let brainSnippet = '';
  if (useBrain) {
    const query = message || (messages.length > 0 ? messages[messages.length - 1].content : '');
    brainSnippet = buildKnowledgeContext(query);
  }

  if (messages.length === 0 && message) {
    let userPrompt = message;
    if (brainSnippet) userPrompt += brainSnippet;
    messages.push({ role: 'user', content: userPrompt });
  } else if (messages.length > 0 && brainSnippet) {
    const last = messages[messages.length - 1];
    if (last.role === 'user') {
      last.content = last.content + brainSnippet;
    }
  }

  try {
    const result = await openrouterService.chatCompletion({
      messages,
      model,
      apiKey: req.body?.apiKey
    });

    appendLog({
      skill: 'openrouter_chat',
      model: result.model,
      status: 'done',
      detail: result.content.slice(0, 200).replace(/\n/g, ' ')
    });

    res.json({
      ok: true,
      model: result.model,
      via: 'openrouter', fallback: !!req.wasFallback,
      output: result.content,
      content: result.content,
      usage: result.usage,
      grounded: !!brainSnippet
    });
  } catch (err) {
    appendLog({ skill: 'openrouter_chat', model, status: 'failed', detail: err.message });
    res.status(500).json({ ok: false, error: err.message });
  }
}

// ==========================================
// DESIGN STUDIO: Higgsfield AI & Kie.ai
// ==========================================
require('./lib/design_routes')(app, { kie: kieService, hf: higgsfieldService, root: __dirname, storePublic: TUIGLO_PUBLIC, log: appendLog });

app.get('/api/design/library', (req, res) => {
  try {
    const library = higgsfieldService.getMediaLibrary();
    res.json({ ok: true, items: library });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.delete('/api/design/library/:id', (req, res) => {
  try {
    const { id } = req.params;
    const removed = higgsfieldService.deleteMediaItem(id);
    res.json({ ok: true, removed });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.get('/api/design/insights', (req, res) => {
  try {
    const library = higgsfieldService.getMediaLibrary();
    const hfConfigured = !!(process.env.HIGGSFIELD_API_KEY_ID && process.env.HIGGSFIELD_API_SECRET);
    const kieConfigured = !!process.env.KIE_AI_API_KEY;

    let totalSizeBytes = 0;
    try {
      if (fs.existsSync(higgsfieldService.MEDIA_DIR)) {
        const files = fs.readdirSync(higgsfieldService.MEDIA_DIR);
        for (const f of files) {
          try {
            const st = fs.statSync(path.join(higgsfieldService.MEDIA_DIR, f));
            if (st.isFile()) totalSizeBytes += st.size;
          } catch {}
        }
      }
    } catch {}
    const storageMB = (totalSizeBytes / (1024 * 1024)).toFixed(2);

    res.json({
      ok: true,
      totalMedia: library.length,
      imagesCount: library.filter(i => i.type === 'image').length,
      videosCount: library.filter(i => i.type === 'video').length,
      storageMB,
      providers: {
        higgsfield: { configured: hfConfigured, label: 'Higgsfield AI (Marketing Studio / Soul 2)' },
        kie: { configured: kieConfigured, label: 'Kie.ai Engine (Qwen / Ideogram / Flux)' }
      },
      recent: library.slice(0, 10)
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ==========================================
// JARVIS OS: Voice (STT/TTS), Focus, Call Prep, Self-Writing Skills & Jarvis City
// ==========================================
const voiceService = require('./lib/voice_service').createVoiceService({
  mediaVoiceDir: path.join(__dirname, 'data', 'media', 'voice')
});

async function askJarvisBrain({ message, profile = 'default', model = '', provider = '', useBrain = true, maxTurns = 8, timeoutMs = 18000, onToken = null, onStatus = null, signal = null }) {
  const cleanMsg = String(message || '').slice(0, 8000);
  const ctx = useBrain ? buildKnowledgeContext(cleanMsg) : '';
  const finalMessage = ctx ? cleanMsg + ctx : cleanMsg;
  const safeProfile = /^[a-zA-Z0-9_-]+$/.test(String(profile || '')) && profile !== 'default' ? profile : '';
  const safeModel = /^[a-zA-Z0-9._\/:-]{1,80}$/.test(String(model || '')) ? model : '';
  const safeProvider = /^[a-zA-Z0-9._-]{1,40}$/.test(String(provider || '')) ? provider : '';
  const turns = Math.max(1, Math.min(40, Number(maxTurns) || 8));

  const persona = HERMES_BOT_PERSONAS[safeProfile || 'default'];
  const msgs = [];
  if (persona?.system) msgs.push({ role: 'system', content: persona.system });
  msgs.push({ role: 'user', content: finalMessage });

  if (safeProvider === 'deepseek' && deepseekService.getApiKey()) {
    const dsModel = (safeModel && !safeModel.includes('/')) ? safeModel : 'deepseek-v4-flash';
    let emitted = 0;
    try {
      if (typeof onStatus === 'function') onStatus('connecting', `Streaming directly from DeepSeek Platform (${dsModel})…`);
      const r = await deepseekService.streamChatCompletion({
        messages: msgs,
        model: dsModel,
        timeoutMs: 18000,
        signal,
        onToken: onToken ? (tok) => { emitted++; onToken(tok); } : null,
      });
      return { output: r.content, model: r.model, via: 'deepseek-api' };
    } catch (err) {
      if (emitted > 0 || signal?.aborted) throw err;
      const fb = await runCloudFallback({ messages: msgs, skipDirectDeepSeek: true, signal, timeoutMs: 18000, onToken, onStatus });
      return { output: fb.content, model: fb.model, via: fb.via, fallback: true };
    }
  }

  if (safeProvider === 'openrouter') {
    const firstModel = (safeModel && safeModel.includes('/')) ? safeModel : OPENROUTER_FALLBACK_MODELS[0];
    let emitted = 0;
    try {
      if (typeof onStatus === 'function') onStatus('connecting', `Streaming via OpenRouter (${firstModel})…`);
      const r = await openrouterService.streamChatCompletion({
        messages: msgs,
        model: firstModel,
        timeoutMs: 18000,
        signal,
        onToken: onToken ? (tok) => { emitted++; onToken(tok); } : null,
      });
      return { output: r.content, model: r.model, via: 'openrouter' };
    } catch (err) {
      if (emitted > 0 || signal?.aborted) throw err;
      const fb = await runCloudFallback({ messages: msgs, preferModel: firstModel, signal, timeoutMs: 18000, onToken, onStatus });
      return { output: fb.content, model: fb.model, via: fb.via, fallback: true };
    }
  }

  const jarvisPrimaryModel = safeModel || 'gpt-6.2-sol';
  const jarvisPrimaryProvider = safeProvider || VPS_PROVIDERS[jarvisPrimaryModel] || 'openai-codex';
  const hasFallback = buildFallbackCandidates().length > 0;

  let remote = `hermes ${safeProfile ? `-p ${shQuote(safeProfile)} ` : ''}chat -q ${shQuote(finalMessage)} --format stream-json --max-turns ${turns}`;
  if (jarvisPrimaryModel) remote += ` -m ${shQuote(jarvisPrimaryModel)}`;
  if (jarvisPrimaryProvider) remote += ` --provider ${shQuote(jarvisPrimaryProvider)}`;
  remote += ' 2>&1';

  let vpsEmitted = 0;
  try {
    const res = await streamHermesVps({
      remote,
      firstTokenTimeoutMs: hasFallback ? Math.min(20000, Math.max(12000, Number(timeoutMs) || 18000)) : Math.max(30000, Number(timeoutMs) || 45000),
      totalTimeoutMs: 55000,
      signal,
      onStatus,
      onToken: onToken ? (tok) => { vpsEmitted++; onToken(tok); } : null,
    });
    return { output: res.output, model: jarvisPrimaryModel, via: 'hermes-vps' };
  } catch (vpsErr) {
    if (vpsEmitted > 0 || signal?.aborted || !hasFallback) throw vpsErr;
    appendLog({ skill: 'jarvis_brain_fallback', model: jarvisPrimaryModel, status: 'failed', detail: vpsErr.message.slice(0, 200) });
    if (typeof onStatus === 'function') onStatus('fallback', 'Hermes VPS slow/unavailable — streaming fallback via DeepSeek Direct…');
    const fb = await runCloudFallback({ messages: msgs, signal, timeoutMs: 18000, onToken, onStatus });
    return { output: fb.content, model: fb.model, via: fb.via, fallback: true };
  }
}

require('./lib/jarvis_routes')(app, {
  root: __dirname,
  brainStaticDir: BRAIN_STATIC,
  skillsLocalDir: path.join(__dirname, 'skills'),
  aiOsDir: AI_OS_DIR,
  eaDir: process.env.EA_MEMORY_DIR || 'C:\\Bureau\\BENGASSEM-EA',
  voiceService,
  searchSecondBrain,
  getSecondBrainGraph,
  askBrain: askJarvisBrain,
  refreshSkillsCache: (force) => getSkillsWithSWR(force),
  getN8nSnapshot: () => n8nWorkflowCache.data?.workflows || [],
  log: appendLog,
});

process.on('exit', () => { try { voiceService.close(); } catch {} });
process.on('SIGINT', () => { try { voiceService.close(); } catch {} process.exit(0); });
process.on('SIGTERM', () => { try { voiceService.close(); } catch {} process.exit(0); });

// API/static misses must never return the dashboard inside a script or iframe.
app.use('/api', (req,res) => res.status(404).json({ok:false,error:'API route not found.'}));
app.use((err,req,res,next) => {
  if (res.headersSent) return next(err);
  const status = err.status || 500;
  res.status(status).json({ok:false,error:err.type === 'entity.too.large' ? 'Request body is too large.' : err.type === 'entity.parse.failed' ? 'Invalid JSON body.' : status < 500 ? err.message : 'Unexpected server error.'});
});
app.get(/\.[a-z0-9]+$/i, (req,res) => res.status(404).send('Resource not found'));
// SPA fallback

app.get('*', (req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
});

const http = require('http');
const server = app.listen(PORT, BIND_HOST, () => {
  console.log(`Agentic OS Dashboard running at http://${BIND_HOST}:${PORT}${DASH_TOKEN ? ' (token auth on)' : ' (no token — localhost only)'}`);
});
process.on('unhandledRejection', error => {
  console.error('Unhandled asynchronous error:', error);
});
process.on('uncaughtException', error => {
  console.error('Uncaught server error:', error);
});

const ALT_PORT = Number(process.env.DASH_MIRROR_PORT || (Number(PORT) === 3000 ? 3001 : Number(PORT) + 1));
server.on('error', err => { console.error('Dashboard could not start:', err.code); process.exitCode = 1; });
let altServer = null;
try {
  altServer = http.createServer(app);
  altServer.listen(ALT_PORT, BIND_HOST, () => {
    console.log(`Dual-port mirror running at http://${BIND_HOST}:${ALT_PORT}`);
  });
  altServer.on('error', (err) => {
    console.warn('Dashboard mirror unavailable:', err.code);
  });
} catch (e) {}

// ---- Web Terminal: WS /ws/terminal -> local PTY or ssh2 PTY shell on the VPS ----
const WebSocket = require('ws');
const { Client: SSH2 } = require('ssh2');
let nodePty = null;
try { nodePty = require('node-pty'); } catch (e) { console.warn('node-pty load error:', e.message); }

// ---- Local PTY Warm Standby Pool ----
// Spawning PowerShell or ConPTY takes ~400-1500ms on Windows.
// By maintaining a pre-spawned warm standby PTY process with an initial prompt buffer,
// client connections attach instantaneously (0ms spawn latency).
let standbyLocalPty = null;
let standbyLocalBuffer = '';
let standbyLocalDisposable = null;

function warmLocalPty() {
  if (!nodePty || standbyLocalPty) return;
  try {
    const shell = process.env.SHELL || (process.platform === 'win32' ? 'powershell.exe' : 'bash');
    const cwd = process.env.USERPROFILE || process.cwd();
    const shellArgs = process.platform === 'win32' && /powershell/i.test(shell) ? ['-NoLogo'] : [];
    const pty = nodePty.spawn(shell, shellArgs, {
      useConptyDll: process.platform === 'win32',
      name: 'xterm-256color',
      cols: 100,
      rows: 30,
      cwd: cwd,
      env: process.env
    });
    standbyLocalBuffer = '';
    const disposable = pty.onData((chunk) => {
      standbyLocalBuffer += chunk;
      if (standbyLocalBuffer.length > 65536) {
        standbyLocalBuffer = standbyLocalBuffer.slice(-32768);
      }
    });
    pty.onExit(() => {
      if (standbyLocalPty === pty) {
        try { disposable.dispose(); } catch {}
        standbyLocalPty = null;
        standbyLocalBuffer = '';
        standbyLocalDisposable = null;
        setTimeout(warmLocalPty, 500);
      }
    });
    standbyLocalPty = pty;
    standbyLocalDisposable = disposable;
  } catch (err) {
    console.warn('Could not warm local PTY:', err.message);
  }
}

function sshTerminalCandidates() {
  const base = { host: HERMES.host, username: HERMES.user, readyTimeout: 8000, keepaliveInterval: 15000 };
  const list = [];
  try {
    list.push(Object.assign({}, base, { privateKey: fs.readFileSync(HERMES.key, 'utf8') }));
  } catch { /* unreadable key — agent only */ }
  list.push(Object.assign({}, base, {
    agent: process.env.SSH_AUTH_SOCK || '\\\\.\\pipe\\openssh-ssh-agent',
  }));
  return list;
}

const LOCAL_IPS = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
const wss = new WebSocket.Server({ noServer: true });

function handleWsUpgrade(req, socket, head) {
  if (req.url && req.url.startsWith('/ws/terminal')) {
    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, req);
    });
  } else {
    socket.destroy();
  }
}

server.on('upgrade', handleWsUpgrade);
if (altServer) {
  altServer.on('upgrade', handleWsUpgrade);
}

wss.on('connection', (ws, req) => {
  // A transport failure may arrive before target-specific listeners are installed.
  ws.on('error', () => {});
  const remote = req.socket && req.socket.remoteAddress;
  // 1. localhost-only
  if (!LOCAL_IPS.has(remote)) { try { ws.close(4403, 'local only'); } catch {} return; }

  // 2. token check when enabled (?token= or x-dash-token header)
  let target = 'local';
  try {
    const q = new URL(req.url, 'http://x').searchParams;
    const token = q.get('token') || '';
    if (DASH_TOKEN && token !== DASH_TOKEN && req.headers['x-dash-token'] !== DASH_TOKEN) {
      ws.close(4401, 'bad token'); return;
    }
    target = (q.get('target') || 'local').toLowerCase();
  } catch { try { ws.close(4401, 'bad token'); } catch {} return; }

  let dead = false;

  // ==========================================
  // TARGET: LOCAL WINDOWS PTY (PowerShell / CMD)
  // ==========================================
  if (target === 'local') {
    let ptyProcess = null;
    let initialBuffer = '';
    let dataListener = null, exitListener = null;
    const killLocal = () => {
      if (dead) return; dead = true;
      try { dataListener && dataListener.dispose(); } catch {}
      try { exitListener && exitListener.dispose(); } catch {}
      try { ptyProcess && ptyProcess.kill(); } catch {}
      try { ws.readyState === WebSocket.OPEN && ws.close(); } catch {}
    };

    if (!nodePty) {
      ws.send('\r\n\x1b[31m[node-pty module not available on server]\x1b[0m\r\n');
      ws.close();
      return;
    }

    try {
      if (standbyLocalPty) {
        ptyProcess = standbyLocalPty;
        initialBuffer = standbyLocalBuffer;
        if (standbyLocalDisposable && typeof standbyLocalDisposable.dispose === 'function') {
          standbyLocalDisposable.dispose();
        }
        standbyLocalPty = null;
        standbyLocalBuffer = '';
        standbyLocalDisposable = null;
        setImmediate(warmLocalPty);
      } else {
        const shell = process.env.SHELL || (process.platform === 'win32' ? 'powershell.exe' : 'bash');
        const cwd = process.env.USERPROFILE || process.cwd();
        const shellArgs = process.platform === 'win32' && /powershell/i.test(shell) ? ['-NoLogo'] : [];
        ptyProcess = nodePty.spawn(shell, shellArgs, {
          useConptyDll: process.platform === 'win32',
          name: 'xterm-256color',
          cols: 100,
          rows: 30,
          cwd: cwd,
          env: process.env
        });
      }

      appendLog({ skill: 'web_terminal', model: 'local_windows', status: 'running', detail: `Local PTY attached` });

      if (initialBuffer && ws.readyState === WebSocket.OPEN) {
        ws.send(initialBuffer);
      }

      dataListener = ptyProcess.onData((data) => {
        try {
          if (ws.readyState === WebSocket.OPEN) ws.send(data);
        } catch {}
      });

      exitListener = ptyProcess.onExit(({ exitCode, signal }) => {
        appendLog({ skill: 'web_terminal', model: 'local_windows', status: 'done', detail: `Local PTY exited (code: ${exitCode}, signal: ${signal})` });
        ptyProcess = null;
        killLocal();
      });

      ws.on('message', (msg) => {
        let m = null;
        try { m = JSON.parse(String(msg)); } catch { m = String(msg); }
        if (m && m.t === 'resize') {
          const c = Math.min(Math.max(+m.cols || 80, 20), 300);
          const r = Math.min(Math.max(+m.rows || 24, 5), 100);
          try { ptyProcess.resize(c, r); } catch {}
        } else if (m && typeof m.d === 'string') {
          try { ptyProcess.write(m.d); } catch {}
        } else if (typeof m === 'string') {
          try { ptyProcess.write(m); } catch {}
        }
      });

      ws.on('close', killLocal);
      ws.on('error', killLocal);
      return;
    } catch (e) {
      appendLog({ skill: 'web_terminal', model: 'local_windows', status: 'failed', detail: `Local PTY spawn failed: ${e.message}` });
      try { ws.send(`\r\n\x1b[31m[Local PTY error: ${e.message}]\x1b[0m\r\n`); } catch {}
      killLocal();
      return;
    }
  }

  // ==========================================
  // TARGET: VPS SSH PTY (Hermes Ubuntu VPS)
  // ==========================================
  let conn = null, stream = null;
  const killVps = () => {
    if (dead) return; dead = true;
    try { stream && stream.removeAllListeners(); } catch {}
    try { stream && stream.stderr && stream.stderr.removeAllListeners(); } catch {}
    try { stream && stream.close(); } catch {}
    try { conn && conn.removeAllListeners('ready'); } catch {}
    try { conn && conn.end(); } catch {}
    try { ws.readyState === WebSocket.OPEN && ws.close(); } catch {}
  };

  try {
    conn = new SSH2();
    conn.on('error', (e) => {
      if (dead) return;
      appendLog({ skill: 'web_terminal', model: `${HERMES.user}@${HERMES.host}`, status: 'failed', detail: `conn: ${String(e && e.message || e).slice(0, 160)}` });
      try { ws.send('\r\n\x1b[31m[ssh error — VPS unreachable]\x1b[0m\r\n'); } catch {}
      killVps();
    });

    const pending = [];
    const deliver = (m) => {
      if (m && m.t === 'resize') {
        const c = Math.min(Math.max(+m.cols || 80, 20), 300), r = Math.min(Math.max(+m.rows || 24, 5), 100);
        try { stream.setWindow(r, c, 0, 0); } catch {}
      } else if (typeof m === 'string') {
        try { stream.write(m.slice(0, 65536)); } catch {}
      } else if (m && typeof m.d === 'string') {
        try { stream.write(m.d.slice(0, 65536)); } catch {}
      }
    };

    conn.on('ready', () => {
      if (dead) return;
      conn.shell({ term: 'xterm-256color', cols: 100, rows: 30 }, (err, s) => {
        if (dead) { try { s && s.close(); } catch {} return; }
        if (err || !s) { try { ws.send('\r\n\x1b[31m[shell failed]\x1b[0m\r\n'); } catch {} killVps(); return; }
        stream = s;
        let pm; while ((pm = pending.shift()) !== undefined) deliver(pm);
        appendLog({ skill: 'web_terminal', model: `${HERMES.user}@${HERMES.host}`, status: 'running', detail: `pty open from ${remote}` });
        stream.on('data', (d) => { try { ws.readyState === WebSocket.OPEN && ws.send(d); } catch {} });
        stream.stderr && stream.stderr.on('data', (d) => { try { ws.readyState === WebSocket.OPEN && ws.send(d); } catch {} });
        stream.on('close', () => { appendLog({ skill: 'web_terminal', model: `${HERMES.user}@${HERMES.host}`, status: 'done', detail: 'pty closed' }); killVps(); });
      });
    });

    const cands = sshTerminalCandidates();
    try { conn.connect(cands[0]); }
    catch (e) {
      if (cands[1] && /privateKey|passphrase|parse/i.test(String(e && e.message || e))) conn.connect(cands[1]);
      else throw e;
    }

    ws.on('message', (msg) => {
      let m = null;
      try { m = JSON.parse(String(msg)); } catch { m = String(msg); }
      if (!stream) { if (pending.length < 200) pending.push(m); return; }
      deliver(m);
    });

    ws.on('close', killVps);
    ws.on('error', killVps);
  } catch (e) {
    appendLog({ skill: 'web_terminal', model: `${HERMES.user}@${HERMES.host}`, status: 'failed', detail: `setup: ${String(e && e.message || e).slice(0, 160)}` });
    killVps();
  }
});

// Background pre-warm critical caches & warm standby PTY on server boot
setImmediate(() => {
  warmLocalPty();
  getSkillsWithSWR(true);
  refreshProfiles();
  refreshVpsStatus();
  refreshChats();
  refreshMemory();
  fetchCronData(false).catch(() => {});
  if (N8N_API_KEY) {
    refreshN8nWorkflows();
    refreshN8nExecs();
  }
  calculateCosts().catch(() => {});
});
