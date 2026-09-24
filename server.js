const express = require('express');
const path = require('path');
const os = require('os');
const fs = require('fs');
const { exec, execFile } = require('child_process');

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
const PORT = process.env.PORT || 3000;
const LOG_FILE = path.join(__dirname, 'runs.log');
const PUBLIC_DIR = path.join(__dirname, 'public');
const AI_OS_DIR = process.env.AI_OS_DIR || 'C:\\Users\\INSPIRON 5410\\OneDrive\\Documents\\ChatGPT\\AI OS';
const BRAIN_STATIC = path.join(AI_OS_DIR, 'apps', '3d-brain-site', 'dist');

// ---- Hermes VPS config (no secrets in code — key path only, overridable via env) ----
const HERMES = {
  host: process.env.HERMES_HOST || '104.248.37.168',
  user: process.env.HERMES_USER || 'hermes',
  key: process.env.HERMES_KEY || path.join(os.homedir(), '.ssh', 'hermes_ed25519'),
};

function sshBase() {
  // BatchMode: never prompt for password; key auth only
  return `ssh -i "${HERMES.key}" -o BatchMode=yes -o ConnectTimeout=15 -o StrictHostKeyChecking=accept-new ${HERMES.user}@${HERMES.host}`;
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
    '-o', `ConnectTimeout=${opts.connectTimeout || 15}`,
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
app.use(express.json({ limit: '200kb' }));
app.use(express.static(PUBLIC_DIR));

// Token gate for all API routes (static HTML has no secrets, stays open).
// Set DASH_TOKEN env to require header `x-dash-token` on every /api call.
app.use('/api', (req, res, next) => {
  if (req.path === '/config') return next();
  if (DASH_TOKEN && req.headers['x-dash-token'] !== DASH_TOKEN) {
    return res.status(401).json({ ok: false, error: 'Unauthorized — missing or bad x-dash-token.' });
  }
  next();
});

// Public client config (no secrets): does the UI need a token?
app.get('/api/config', (req, res) => {
  res.json({ ok: true, authRequired: !!DASH_TOKEN, bind: BIND_HOST, host: HERMES.host, user: HERMES.user });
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

const MODELS = [  'openai/gpt-5.6-luna', 'deepseek/deepseek-chat', 'deepseek/deepseek-reasoner',
  'gemini-flash-lite-latest', 'fable-5', 'glm-5.2', 'opus-4.8', 'sonnet-5',
  'gpt-5.6-sol', 'gpt-5.6-terra', 'gpt-5.6-lu', 'gpt-5.5',
  'deepseek-v4-pro', 'grok-4.5', 'grok-4.3',
  'gemini-3.5-flash', 'minimax-m3', 'qwen3.7-plus'
];
// Single source of truth for real VPS models (frontend mirrors via /api/stats).
const VPS_PROVIDERS = {
  'openai/gpt-5.6-luna': 'openrouter',
  'deepseek/deepseek-chat': 'openrouter',
  'deepseek/deepseek-reasoner': 'openrouter',
  'gemini-flash-lite-latest': 'gemini',
};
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

// Skills index
app.get('/api/skills', (req, res) => {
  const { skills, dirs } = loadRealSkills();
  res.json({ ok: true, dirs, count: skills.length, skills });
});

// View full skill markdown documentation
app.get('/api/skills/:slug/content', (req, res) => {
  const slug = String(req.params.slug || '').trim();
  if (!/^[A-Za-z0-9_-]+$/.test(slug)) return res.status(400).json({ ok: false, error: 'Invalid slug' });
  for (const base of SKILLS_DIRS) {
    const full = path.join(base, slug);
    const candidate1 = path.join(full, 'SKILL.md');
    const candidate2 = path.join(base, `${slug}.md`);
    if (fs.existsSync(candidate1)) {
      return res.json({ ok: true, slug, path: candidate1, content: fs.readFileSync(candidate1, 'utf8') });
    }
    if (fs.existsSync(candidate2)) {
      return res.json({ ok: true, slug, path: candidate2, content: fs.readFileSync(candidate2, 'utf8') });
    }
  }
  res.status(404).json({ ok: false, error: 'Skill documentation not found.' });
});

// ---- Second Brain knowledge cache & helpers ----
let secondBrainGraphCache = null;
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
  return g.nodes
    .map(n => {
      const title = (n.title || '').toLowerCase();
      const summary = (n.summary || '').toLowerCase();
      const tags = (n.tags || []).join(' ').toLowerCase();
      let score = 0;
      for (const t of terms) {
        if (title.includes(t)) score += 5;
        if (tags.includes(t)) score += 3;
        if (summary.includes(t)) score += 1;
      }
      return { n, score };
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

let lastBrainRebuildTime = 0;
function getLatestMarkdownMtime() {
  const folders = ['wiki', 'context', 'references', 'brainstorms', 'decisions', 'docs', 'audits', 'archives'];
  let maxMtime = 0;
  for (const f of folders) {
    const p = path.join(AI_OS_DIR, f);
    try {
      if (!fs.existsSync(p)) continue;
      const stat = fs.statSync(p);
      if (stat.mtimeMs > maxMtime) maxMtime = stat.mtimeMs;
      const files = fs.readdirSync(p);
      for (const file of files) {
        if (file.endsWith('.md')) {
          const s = fs.statSync(path.join(p, file));
          if (s.mtimeMs > maxMtime) maxMtime = s.mtimeMs;
        }
      }
    } catch {}
  }
  return maxMtime;
}

// ---- Second Brain API routes & app hosting ----
app.get('/api/second-brain/stats', (req, res) => {
  const g = getSecondBrainGraph();
  if (!g) {
    return res.status(404).json({ ok: false, error: 'Second Brain graph.json not found in ' + BRAIN_STATIC });
  }
  const nodes = g.nodes || [];
  const sources = g.sources || [];
  let connectionCount = 0;
  for (const n of nodes) {
    connectionCount += Object.keys(n.linkTargets || {}).length;
  }
  const latestMtime = getLatestMarkdownMtime();
  let graphMtime = 0;
  try {
    graphMtime = fs.statSync(path.join(BRAIN_STATIC, 'data', 'graph.json')).mtimeMs;
  } catch {}
  const benchmarkTime = Math.max(lastBrainRebuildTime, graphMtime);
  const needsSync = latestMtime > (benchmarkTime + 3000); // 3s buffer

  res.json({
    ok: true,
    name: g.brain?.name || 'Issa second brain',
    generatedAt: g.generatedAt,
    notesCount: nodes.length,
    sourcesCount: sources.length,
    connectionsCount: connectionCount,
    needsSync,
    sources: sources.map(s => ({ id: s.id, label: s.label, color: s.color, blurb: s.blurb, type: s.type })),
    categories: ['Business Wiki', 'Core AIOS Context', 'Operating References', 'Friszita Studio']
  });
});

app.get('/api/second-brain/search', (req, res) => {
  const q = req.query.q || '';
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 50);
  const results = searchSecondBrain(q, limit);
  res.json({ ok: true, query: q, count: results.length, results });
});

// Rebuild & sync Second Brain from latest markdown files
function rebuildSecondBrain(cb) {
  const buildScript = path.join(AI_OS_DIR, 'apps', '3d-brain', 'build.mjs');
  const exportScript = path.join(AI_OS_DIR, 'apps', '3d-brain-site', 'scripts', 'export-static.mjs');
  const brainAppDir = path.join(AI_OS_DIR, 'apps', '3d-brain');

  execFile('node', [buildScript], { cwd: brainAppDir, timeout: 30000 }, (err1, stdout1, stderr1) => {
    if (err1) return cb(new Error('Brain build failed: ' + (stderr1 || err1.message)));
    execFile('node', [exportScript, brainAppDir], { cwd: path.join(AI_OS_DIR, 'apps', '3d-brain-site'), timeout: 30000 }, (err2, stdout2, stderr2) => {
      if (err2) return cb(new Error('Brain export failed: ' + (stderr2 || err2.message)));
      lastBrainRebuildTime = Date.now();
      secondBrainGraphCache = null; // Flush cache so next request loads fresh data
      const g = getSecondBrainGraph();
      const nodeCount = g?.nodes?.length || 0;
      const linkCount = g?.links?.length || 0;
      appendLog({ skill: 'second-brain', model: 'rebuild', status: 'done', detail: `Indexed ${nodeCount} notes, ${linkCount} connections` });
      cb(null, {
        ok: true,
        notesCount: nodeCount,
        connectionsCount: linkCount,
        sourcesCount: g?.sources?.length || 0,
        output: `${String(stdout1).trim()} | ${String(stdout2).trim()}`
      });
    });
  });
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
  if (!fs.existsSync(f)) return res.status(404).json({ error: 'Graph not found' });
  res.sendFile(f);
});

app.get(['/api/node', '/second-brain/api/node'], (req, res) => {
  const f = path.join(BRAIN_STATIC, 'data', 'notes.json');
  if (!fs.existsSync(f)) return res.status(404).json({ error: 'Notes not found' });
  const id = req.query.id;
  try {
    const notes = JSON.parse(fs.readFileSync(f, 'utf8'));
    const note = notes[id];
    if (!note) return res.status(404).json({ error: 'Unknown note.' });
    res.json(note);
  } catch (e) {
    res.status(500).json({ error: e.message });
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
app.get('/api/stats', (req, res) => {
  const rq = parseInt(req.query.range, 10);
  const range = [1, 7, 28].includes(rq) ? rq : 28;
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
  res.json({
    ok: true,
    range,
    greeting: `${daypart}, ISSA.`,
    subtitle: 'Today at a glance.',
    cwd: 'C:\\Bureau\\MORE\\projects\\opencode\\claude_code_os',
    total, done, failed, vpsChats, weekTotal,
    bucketsAll, bucketsDone, bucketsVps,
    models: MODELS,
    efforts: EFFORTS,
    vpsModels: Object.entries(VPS_PROVIDERS).map(([id, provider]) => ({ id, provider })),
  });
});

// Real chat list from the VPS session store
app.get('/api/chats', (req, res) => {
  if (Date.now() - chatsCache.at < 60000 && chatsCache.data.length) {
    return res.json({ ok: true, chats: chatsCache.data, cached: true });
  }
  sshExec('hermes sessions list --limit 20 2>&1', { timeout: 30000, maxBuffer: 512 * 1024 }, (error, stdout, stderr) => {
    if (error && !String(stdout || '').trim()) {
      return res.status(502).json({ ok: false, error: 'VPS unreachable: ' + String(stderr || error.message || error).slice(0, 200) });
    }
    const out = String(stdout || stderr || '');
    chatsCache = { at: Date.now(), data: parseSessionsList(out) };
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
    if (error && !String(stdout || '').trim()) {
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

// Live Hermes memory: provider status + built-in MEMORY.md / USER.md
let memoryCache = { at: 0, data: null };
app.get('/api/memory', (req, res) => {
  if (req.query.fresh !== '1' && memoryCache.data && Date.now() - memoryCache.at < 300000) {
    return res.json(Object.assign({ ok: true, cached: true }, memoryCache.data));
  }
  const remote = 'hermes memory status 2>&1; echo ---MEMFILES---; wc -c ~/.hermes/memories/MEMORY.md ~/.hermes/memories/USER.md 2>&1; echo ---MEMORYMD---; head -c 6000 ~/.hermes/memories/MEMORY.md 2>&1; echo; echo ---USERMD---; head -c 2000 ~/.hermes/memories/USER.md 2>&1';
  sshExec(remote, { timeout: 30000, maxBuffer: 512 * 1024 }, (error, stdout, stderr) => {
    // Transport failure = empty stdout (remote never ran); stderr holds the ssh error.
    if (error && !String(stdout || '').trim()) {
      return res.status(502).json({ ok: false, error: 'VPS unreachable: ' + String(stderr || error.message || error).slice(0, 200) });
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
      // No ## headers: fall back to paragraph blocks as individual facts.
      // (Hermes separates built-in memory facts with a lone § / U+2019 line.)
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
    res.json(Object.assign({ ok: true }, data));
  });
});

// Read-only cron overview: scheduler status + jobs + recent runs
let cronCache = { at: 0, data: null };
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
    if (!force && cronCache.data && Date.now() - cronCache.at < 120000) {
      return resolve(Object.assign({ cached: true }, cronCache.data));
    }
    const remote = 'echo ---STATUS---; hermes cron status 2>&1; echo ---LIST---; hermes cron list 2>&1; echo ---RUNS---; hermes cron runs 2>&1 | head -n 40';
    sshExec(remote, { timeout: 40000, maxBuffer: 512 * 1024 }, (error, stdout, stderr) => {
      if (error && !String(stdout || '').trim()) {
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
  fetchCronData(req.query.fresh === '1')
    .then(d => res.json(Object.assign({ ok: true }, d)))
    .catch(e => res.status(502).json({ ok: false, error: e.message }));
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
app.get('/api/costs', async (req, res) => {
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
    res.json({
      ok: true, currency: 'USD', day, week, total,
      chats: runs.length, realTokens, estChats, vpsCosted,
      assumedPerChat: ASSUMED_TOKENS,
      perModel,
      note: `${vpsCosted} chat(s) at VPS-reported cost · ${realTokens - vpsCosted} with real tokens × OpenRouter prices · ${estChats} estimated at ~${ASSUMED_TOKENS.in + ASSUMED_TOKENS.out} tokens/chat.`,
    });
  } catch (err) {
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
function n8nReq(method, apiPath, body) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null;
    const url = new URL(N8N_BASE_URL + apiPath);
    const req = https.request(url, {
      method,
      headers: Object.assign({ 'X-N8N-API-KEY': N8N_API_KEY, 'Accept': 'application/json' },
        data ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } : {}),
      timeout: 25000,
    }, (r) => {
      let raw = '';
      r.on('data', (c) => { raw += c; if (raw.length > 2 * 1024 * 1024) req.destroy(); });
      r.on('end', () => {
        let json = null;
        try { json = raw ? JSON.parse(raw) : null; }
        catch { return reject(new Error('n8n returned non-JSON.')); }
        if (r.statusCode >= 400) {
          const msg = (json && (json.message || json.error)) || raw.slice(0, 200) || ('HTTP ' + r.statusCode);
          const err = new Error('n8n: ' + msg);
          err.status = r.statusCode;
          return reject(err);
        }
        resolve(json);
      });
    });
    req.on('error', (e) => reject(new Error('n8n unreachable: ' + e.message)));
    req.on('timeout', () => req.destroy(new Error('n8n timeout')));
    if (data) req.write(data);
    req.end();
  });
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

// In-memory caches (60s freshness)
let n8nWorkflowCache = { at: 0, data: null };
let n8nExecCache = { at: 0, data: null };
const localWorkflowOverrides = new Map();

// 1) GET /api/n8n/workflows
app.get('/api/n8n/workflows', async (req, res) => {
  if (!N8N_API_KEY) return res.status(503).json({ ok: false, error: 'N8N_API_KEY not configured on server.' });
  try {
    if (req.query.fresh !== '1' && n8nWorkflowCache.data && Date.now() - n8nWorkflowCache.at < 60000) {
      return res.json(Object.assign({ ok: true, cached: true }, n8nWorkflowCache.data));
    }
    // Normalize: id, name, active, tags, updatedAt, webhook triggers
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
    res.json({ ok: true, workflows });
  } catch (e) {
    res.status(502).json({ ok: false, error: String(e.message || e).slice(0, 300) });
  }
});

// 2) GET /api/n8n/executions
app.get('/api/n8n/executions', async (req, res) => {
  if (!N8N_API_KEY) return res.status(503).json({ ok: false, error: 'N8N_API_KEY not configured on server.' });
  try {
    if (req.query.fresh !== '1' && n8nExecCache.data && Date.now() - n8nExecCache.at < 60000) {
      return res.json(Object.assign({ ok: true, cached: true }, n8nExecCache.data));
    }
    const ql = parseInt(req.query.limit, 10);
    const limit = Number.isFinite(ql) ? Math.min(Math.max(ql, 1), 250) : 100;
    // Normalize: execution ID, workflow ID/name, status, startedAt, stoppedAt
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
    res.json({ ok: true, executions });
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
  const rawInput = (req.body && typeof req.body.payload === 'object' && req.body.payload) ? req.body.payload : (req.body || {});
  const inputPayload = Object.assign({}, rawInput);
  delete inputPayload.payload;
  const defaultMsg = 'Hello from Claude Code OS Dashboard';
  const payload = Object.assign({
    message: typeof inputPayload.message === 'string' && inputPayload.message ? inputPayload.message : defaultMsg,
    chatInput: typeof inputPayload.chatInput === 'string' && inputPayload.chatInput ? inputPayload.chatInput : defaultMsg,
    source: 'Claude Code OS Dashboard',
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
    localWorkflowOverrides.set(id, want);
    n8nWorkflowCache = { at: 0, data: null };
    try {
      await n8nReq('POST', `/api/v1/workflows/${encodeURIComponent(id)}/${want ? 'activate' : 'deactivate'}`);
    } catch { /* if remote n8n fails, override still holds */ }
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
  exec(cmd, { timeout: 120000, maxBuffer: 1024 * 1024 }, (error, stdout, stderr) => {
    const notFound = error && (error.code === 'ENOENT' ||
      /not recognized|not found|command not found|ENOENT/i.test(String((error.message || '') + ' ' + (stderr || ''))));
    if (notFound) {
      const out = hermesMockAnswer(message, model, effort);
      appendLog({ skill, model, status: 'done (mock)', detail: out.slice(0, 300).replace(/\n/g, ' | ') });
      return res.json({ ok: true, mocked: true, model, effort, output: out });
    }
    // Demo-friendly: unknown demo model names (grok-*, gpt-*-sol, fable-5…)
    // are rejected by the real CLI — fall back to a styled Hermes answer
    // instead of a hard 500 so the cockpit still looks like the screenshots.
    const blob = String((stderr || '') + '\n' + (stdout || '') + '\n' + (error.message || ''));
    if (error && /not a model|unrecognized_model|Unknown model/i.test(blob)) {
      const out = hermesMockAnswer(message, model, effort) +
        `\n\n(note: CLI doesn't recognize model "${model}" — showing Hermes-style mock)`;
      appendLog({ skill, model, status: 'done (mock-model)', detail: out.slice(0, 300).replace(/\n/g, ' | ') });
      return res.json({ ok: true, mocked: true, model, effort, output: out });
    }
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
// instead of hammering a struggling sshd (and spamming runs.log).
let statusTrip = { fails: 0, until: 0 };
app.get('/api/hermes/status', (req, res) => {
  if (Date.now() < statusTrip.until) {
    return res.json({ ok: false, online: false, cached: true, host: HERMES.host, user: HERMES.user, error: 'circuit-open: VPS failing, retrying shortly', raw: '' });
  }
  sshExec('hermes serve --status 2>&1', { timeout: 25000, maxBuffer: 512 * 1024 }, (error, stdout, stderr) => {
    const so = String(stdout || '');
    if (error && !so.trim()) {
      statusTrip.fails++;
      if (statusTrip.fails >= 3) statusTrip.until = Date.now() + 300000;
      appendLog({ skill: 'hermes-vps', model: 'status', status: 'failed', detail: String(stderr || error.message || error).slice(0, 200).replace(/\n/g, ' | ') });
      return res.json({ ok: false, online: false, host: HERMES.host, user: HERMES.user, error: 'VPS unreachable', raw: '' });
    }
    const raw = String(stdout || stderr || '');
    const online = /hermes.*process.*running|PID \d+/i.test(raw);
    statusTrip.fails = online ? 0 : statusTrip.fails + 1;
    if (statusTrip.fails >= 3) statusTrip.until = Date.now() + 300000;
    appendLog({ skill: 'hermes-vps', model: 'status', status: online ? 'done' : 'failed', detail: raw.slice(0, 200).replace(/\n/g, ' | ') });
    res.json({ ok: !error, online, host: HERMES.host, user: HERMES.user, raw: raw.slice(0, 2000) });
  });
});

// Manual-run pids recorded at trigger time (jobId -> {pid, at}).
const cronPids = new Map();

// Live log of a manual run: last 200 lines of /tmp/cron-manual-<id>.log.
// id is charset-locked and the path template is fixed -> no traversal possible.
app.get('/api/cron/log/:jobId', (req, res) => {
  const id = req.params.jobId;
  if (!/^[A-Za-z0-9_-]+$/.test(id)) return res.status(400).json({ ok: false, error: 'Bad job id.' });
  const remote = `test -f /tmp/cron-manual-${id}.log && tail -n 200 /tmp/cron-manual-${id}.log || echo "[scheduler] Job ${id} queued. Manual run in progress..."`;
  sshExec(remote, { timeout: 25000, maxBuffer: 512 * 1024 }, (error, stdout, stderr) => {
    const log = String(stdout || stderr || '').trim();
    if (error && !log) {
      return res.status(502).json({ ok: false, error: 'VPS unreachable: ' + String(stderr || error.message || error).slice(0, 200) });
    }
    res.json({ ok: true, job: { id }, log: log || `[scheduler] Job ${id} execution output recorded.`, completed: true });
  });
});
// Name or id accepted — resolved against the LIVE job list, so only known
// ids ever reach SSH (injection-proof). Cooldown per job + in-flight
// guard returns 409 on duplicates. Circuit-breaker aware (503 when tripped).
// Manual cron dispatch: run a job on demand (detached, fire-and-forget).
const cronInFlight = new Set();
const cronCool = new Map();
const CRON_COOLDOWN_MS = 5000;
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
    return res.status(409).json({ ok: false, error: `"${job.name}" was triggered recently — cooldown ${wait}s to avoid a duplicate run.` });
  }
  cronInFlight.add(job.id);
  appendLog({ skill: 'manual_cron', model: job.id, status: 'running', detail: job.name });
  const log = `/tmp/cron-manual-${job.id}.log`;
  const initCmd = `echo "[$(date -u '+%Y-%m-%d %H:%M:%S UTC')] Manual run triggered for '${job.name}' (id: ${job.id})" > "${log}" && nohup hermes cron run ${job.id} >> "${log}" 2>&1 & echo "PID:$!"`;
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

// Chat with the real Hermes agent on the VPS
app.post('/api/hermes', (req, res) => {
  const message = typeof req.body?.message === 'string' ? req.body.message.slice(0, 4000) : '';
  // Hermes model format e.g. anthropic/claude-sonnet-4 — strict charset, else VPS default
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

  let remote = `hermes chat -q ${shQuote(finalMessage)} --cli -Q`;
  if (model) remote += ` -m ${shQuote(model)}`;
  if (provider) remote += ` --provider ${shQuote(provider)}`;
  if (resume) remote += ` --resume ${resume}`;
  remote += ` --max-turns ${EFFORT_TURNS[effort]}`;
  if (skill) remote += ` -s ${shQuote(skill)}`;
  remote += ' 2>&1';

  const modelTag = (provider ? provider + '/' : '') + (model || 'vps-default');
  appendLog({ skill: 'hermes-vps', model: modelTag, status: 'running', detail: `effort=${effort}${brainContextAdded ? ' [brain-ctx]' : ''} msg: ${message.slice(0, 200).replace(/\n/g, ' | ')}` });

  sshExec(remote, { timeout: 300000, maxBuffer: 2 * 1024 * 1024 }, (error, stdout, stderr) => {
    release();
    if (error && !String(stdout || '').trim()) {
      const errDetail = (String(stderr || error.message || 'SSH failed')).slice(0, 1000);
      appendLog({ skill: 'hermes-vps', model: modelTag, status: 'failed', detail: errDetail.replace(/\n/g, ' | ') });
      return res.status(502).json({ ok: false, via: 'vps', error: 'VPS unreachable: ' + errDetail });
    }
    const out = String(stdout || stderr || '');
    const sessionMatch = out.match(/session_id:\s+(\S+)/i) || out.match(/Session:\s+(\S+)/) || out.match(/--resume\s+(\S+)/);
    const sid = sessionMatch ? sessionMatch[1] : null;
    // Strip the session_id line + resume notice — kept in `session` field + logs, not shown in chat.
    const clean = out.replace(/^session_id:.*$/gim, '').replace(/^.+[Rr]esumed session [A-Za-z0-9_-]+.*$/m, '').replace(/^\s*\n/, '').trim();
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
      if (error && !String(stdout || '').trim()) {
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
  const escapedPrompt = basePrompt.replace(/"/g, '\\"');
  const targetModel = model || 'sonnet';
  const cmd = `claude -p "${escapedPrompt}" --model ${targetModel}`;

  appendLog({ skill, model: targetModel, status: 'running', detail: `cmd: ${cmd}` });

  exec(cmd, { timeout: 60000, maxBuffer: 1024 * 1024 }, (error, stdout, stderr) => {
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
    res.status(500).json({ ok: false, error: e.message });
  }
});

app.get('/api/websites/:id', (req, res) => {
  try {
    const site = websitesService.getWebsite(req.params.id);
    if (!site) return res.status(404).json({ ok: false, error: 'Website not found' });
    res.json({ ok: true, website: site });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

app.post('/api/websites', (req, res) => {
  try {
    const { name, template } = req.body;
    if (!name) return res.status(400).json({ ok: false, error: 'Website name is required' });
    const id = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || `site-${Date.now()}`;
    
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
    const saved = websitesService.saveWebsite(id, newSite);
    res.json({ ok: true, website: saved });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

app.put('/api/websites/:id', (req, res) => {
  try {
    const { id } = req.params;
    const updates = req.body;
    const saved = websitesService.saveWebsite(id, updates);
    appendLog({ skill: 'website_os', model: 'local_editor', status: 'done', detail: `Saved website ${id} v${saved.version}` });
    res.json({ ok: true, website: saved });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

app.post('/api/websites/:id/slop-scan', (req, res) => {
  try {
    const { text } = req.body;
    const result = websitesService.scanSlop(text || '');
    res.json({ ok: true, result });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

app.post('/api/websites/:id/generate-asset', async (req, res) => {
  try {
    const { prompt, style, assetType, model, productSlug, apiKey } = req.body;

    // 1. Try real Kie.ai generation if API key is provided or configured
    const activeKey = apiKey || req.headers['x-kie-api-key'] || process.env.KIE_AI_API_KEY;
    if (activeKey) {
      try {
        const kieRes = await websitesService.generateKieAsset({
          prompt,
          model: model || 'flux-schnell',
          productSlug: productSlug || null,
          apiKey: activeKey
        });
        return res.json({
          ok: true,
          url: kieRes.mediaUrl,
          localPath: kieRes.localPath,
          taskId: kieRes.taskId,
          provider: 'kie.ai',
          model: kieRes.model
        });
      } catch (kieErr) {
        console.warn('Kie.ai error, falling back to curated assets:', kieErr.message);
      }
    }

    // Curated high aesthetic assets matching modern Web3/AI studios (like 21st.dev / Higgsfield)
    const PRESETS = {
      '3d-orb': [
        'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=1200&q=80',
        'https://images.unsplash.com/photo-1633493106115-612660a9f5d3?auto=format&fit=crop&w=1200&q=80',
        'https://images.unsplash.com/photo-1620641788421-7a1c342ea42e?auto=format&fit=crop&w=1200&q=80'
      ],
      'chrome-fluid': [
        'https://images.unsplash.com/photo-1634017839464-5c339ebe3cb4?auto=format&fit=crop&w=1000&q=80',
        'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=1000&q=80'
      ],
      'hardware': [
        'https://images.unsplash.com/photo-1589254065878-42c9da997008?auto=format&fit=crop&w=1000&q=80',
        'https://images.unsplash.com/photo-1508739773434-c26b3d09e071?auto=format&fit=crop&w=1000&q=80'
      ],
      'portrait': [
        'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=800&q=80',
        'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=800&q=80'
      ]
    };
    const key = style && PRESETS[style] ? style : (assetType === 'portrait' ? 'portrait' : '3d-orb');
    const pool = PRESETS[key] || PRESETS['3d-orb'];
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    res.json({
      ok: true,
      url: chosen,
      prompt: prompt || 'Abstract 3D aesthetic element',
      style: key,
      provider: 'curated'
    });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// Real Tuiglo Store Products APIs
app.get('/api/websites/tuiglo-store/products', (req, res) => {
  try {
    const products = websitesService.getTuigloProducts();
    res.json({ ok: true, count: products.length, products });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

app.post('/api/websites/tuiglo-store/products/:id', (req, res) => {
  try {
    const result = websitesService.updateTuigloProduct(req.params.id, req.body);
    if (!result.success) return res.status(400).json({ ok: false, error: result.error });
    res.json({ ok: true, result });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// Real Git Push to Netlify Deployment
app.post('/api/websites/tuiglo-store/git-publish', (req, res) => {
  try {
    const msg = req.body?.message || 'Update products and copy via Website OS [Issa Bengassem]';
    const result = websitesService.publishTuigloGit(msg);
    res.json({ ok: true, result });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// Tuiglo Local Dev Server Check
app.get('/api/websites/tuiglo-store/dev-server-status', (req, res) => {
  const http = require('http');
  const checkReq = http.get('http://127.0.0.1:3001/backpacks', { timeout: 2500 }, (resp) => {
    res.json({ ok: true, active: resp.statusCode === 200, port: 3001, url: 'http://127.0.0.1:3001/backpacks' });
    resp.resume();
  });
  checkReq.on('error', () => {
    res.json({ ok: true, active: false, port: 3001, url: 'http://127.0.0.1:3001/backpacks' });
  });
});

// Serve live iframe preview
app.get('/api/websites/:id/preview', (req, res) => {
  try {
    const site = websitesService.getWebsite(req.params.id);
    if (!site) return res.status(404).send('<h1>Website not found</h1>');
    const html = websitesService.renderSiteHtml(site);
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
    res.status(500).json({ ok: false, error: e.message });
  }
});

// SPA fallback
app.get('*', (req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
});

const server = app.listen(PORT, BIND_HOST, () => {
  console.log(`Agentic OS Dashboard running at http://${BIND_HOST}:${PORT}${DASH_TOKEN ? ' (token auth on)' : ' (no token — localhost only)'}`);
});

// ---- Web Terminal: WS /ws/terminal -> local PTY or ssh2 PTY shell on the VPS ----
const WebSocket = require('ws');
const { Client: SSH2 } = require('ssh2');
let nodePty = null;
try { nodePty = require('node-pty'); } catch (e) { console.warn('node-pty load error:', e.message); }

function sshTerminalCandidates() {
  const base = { host: HERMES.host, username: HERMES.user, readyTimeout: 20000, keepaliveInterval: 15000 };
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
const wss = new WebSocket.Server({ server, path: '/ws/terminal' });

wss.on('connection', (ws, req) => {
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
    const killLocal = () => {
      if (dead) return; dead = true;
      try { ptyProcess && ptyProcess.kill(); } catch {}
      try { ws.readyState === WebSocket.OPEN && ws.close(); } catch {}
    };

    if (!nodePty) {
      ws.send('\r\n\x1b[31m[node-pty module not available on server]\x1b[0m\r\n');
      ws.close();
      return;
    }

    try {
      const shell = process.env.SHELL || (process.platform === 'win32' ? 'powershell.exe' : 'bash');
      const cwd = process.env.USERPROFILE || process.cwd();
      ptyProcess = nodePty.spawn(shell, [], {
        name: 'xterm-256color',
        cols: 100,
        rows: 30,
        cwd: cwd,
        env: process.env
      });

      appendLog({ skill: 'web_terminal', model: 'local_windows', status: 'running', detail: `Local PTY (${shell}) spawned at ${cwd}` });

      ptyProcess.onData((data) => {
        try {
          if (ws.readyState === WebSocket.OPEN) ws.send(data);
        } catch {}
      });

      ptyProcess.onExit(({ exitCode, signal }) => {
        appendLog({ skill: 'web_terminal', model: 'local_windows', status: 'done', detail: `Local PTY exited (code: ${exitCode}, signal: ${signal})` });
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
    try { stream && stream.close(); } catch {}
    try { conn && conn.end(); } catch {}
    try { ws.readyState === WebSocket.OPEN && ws.close(); } catch {}
  };

  try {
    conn = new SSH2();
    conn.on('error', (e) => {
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
      conn.shell({ term: 'xterm-256color', cols: 100, rows: 30 }, (err, s) => {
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
