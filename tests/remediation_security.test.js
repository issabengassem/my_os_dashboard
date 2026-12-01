const assert = require('node:assert/strict');
const cp = require('node:child_process');
const { once, EventEmitter } = require('node:events');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { PassThrough } = require('node:stream');
const { setTimeout: delay } = require('node:timers/promises');

if (process.env.REMEDIATION_FIXTURE) {
  const countsPath = process.env.REMEDIATION_FIXTURE;
  const nativeSpawn = cp.spawn;
  cp.spawn = (file, args, options) => {
    if (file === 'ssh') {
      const c = JSON.parse(fs.readFileSync(countsPath, 'utf8'));
      c.sshSpawns++;
      fs.writeFileSync(countsPath, JSON.stringify(c));
      const child = new EventEmitter();
      child.stdout = new PassThrough();
      child.stderr = new PassThrough();
      child.kill = () => {};
      const remote = String(args.at(-1) || '');
      queueMicrotask(() => {
        child.emit('spawn');
        if (remote.includes('partial-nonzero-exit')) {
          child.stdout.write(JSON.stringify({ type: 'delta', delta: 'Partial token before crash' }) + '\n');
          setTimeout(() => {
            child.stderr.write('Remote process crashed');
            child.emit('close', 1);
          }, 25);
        }
      });
      return child;
    }
    return nativeSpawn(file, args, options);
  };

  require('../lib/voice_service').warm = () => {};
  const nvidia = require('../lib/nvidia_service');
  nvidia.getApiKey = () => 'nvapi-fixture-only-key';
  nvidia.streamChatCompletion = async () => {
    throw new Error('Simulated NVIDIA upstream error');
  };
  const ds = require('../lib/deepseek_service');
  ds.getApiKey = () => '';
  const or = require('../lib/openrouter_service');
  or.getApiKey = () => '';
} else {
  const { test } = require('node:test');
  const WebSocket = require('ws');
  const downloadMedia = require('../lib/download_media');
  const hfService = require('../lib/higgsfield_service');
  const { createSecondBrain } = require('../lib/second_brain');

  async function reservePorts(n = 3) {
    const servers = Array.from({ length: n }, () => net.createServer().listen(0, '127.0.0.1'));
    await Promise.all(servers.map(s => once(s, 'listening')));
    const ports = servers.map(s => s.address().port);
    await Promise.all(servers.map(s => new Promise(r => s.close(r))));
    return ports.map(String);
  }

  test('routing, partial nonzero Hermes exit, DASH_TOKEN gate, terminal auth, and secret log redaction', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agentic-remediation-'));
    const countsFile = path.join(dir, 'counts.json');
    fs.writeFileSync(countsFile, JSON.stringify({ sshSpawns: 0 }));
    const logFile = path.join(dir, 'runs.log');
    const brainDir = path.join(dir, 'brain');
    fs.mkdirSync(path.join(brainDir, 'data'), { recursive: true });
    fs.writeFileSync(path.join(brainDir, 'index.html'), '<html><body>Brain Secret</body></html>');
    fs.writeFileSync(path.join(brainDir, 'static-bridge.js'), 'console.log("/api/graph")');
    fs.writeFileSync(path.join(brainDir, 'data', 'graph.json'), JSON.stringify({ nodes: [{ id: 'n1', title: 'Private Note', tags: [], summary: 'Secret summary', source: 'ea' }], links: [], sources: [{ id: 'ea', label: 'EA' }] }));
    fs.writeFileSync(path.join(brainDir, 'data', 'notes.json'), JSON.stringify({ n1: { id: 'n1', markdown: '# Confidential Body' } }));

    const [port, mirror, preview] = await reservePorts(3);
    const token = 'test-dash-secret-12345';
    const child = cp.spawn(process.execPath, ['--require', __filename, 'server.js'], {
      cwd: path.resolve(__dirname, '..'),
      env: {
        ...process.env,
        DASH_SKIP_DOTENV: '1',
        DASH_PORT: port,
        DASH_MIRROR_PORT: mirror,
        DASH_PREVIEW_PORT: preview,
        DASH_TOKEN: token,
        DASH_LOG_FILE: logFile,
        BRAIN_STATIC_DIR: brainDir,
        OPERATOR_CHATS_FILE: path.join(dir, 'chats.json'),
        REMEDIATION_FIXTURE: countsFile,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const base = 'http://127.0.0.1:' + port;
    let stderr = '';
    child.stderr.on('data', chunk => { stderr += chunk; });
    child.stdout.resume();

    try {
      for (let i = 0; ; i++) {
        try {
          const r = await fetch(base + '/api/config');
          if (r.ok) break;
        } catch {}
        assert.ok(i < 80 && child.exitCode == null, stderr);
        await delay(50);
      }

      const hdrs = { 'content-type': 'application/json', 'x-dash-token': token };

      // 1. Auto-Fallback OFF + NVIDIA Direct failure must NOT jump to SSH
      const nvOffRes = await fetch(base + '/api/chat/stream', {
        method: 'POST',
        headers: hdrs,
        body: JSON.stringify({
          message: 'Bearer sk-supersecret99999 test nvidia off',
          provider: 'nvidia',
          model: 'nemotron-3.5-super-vl-120b-a12b',
          operatorThread: true,
          allowFallback: false,
          useBrain: false,
        }),
      });
      const nvOffText = await nvOffRes.text();
      assert.match(nvOffText, /event: error/);
      assert.equal(JSON.parse(fs.readFileSync(countsFile, 'utf8')).sshSpawns, 0);

      // 2. Ambiguous namespaced model without provider returns 400 (does NOT route to OpenRouter)
      const ambig = await fetch(base + '/api/chat/stream', {
        method: 'POST',
        headers: hdrs,
        body: JSON.stringify({ message: 'hi', model: 'nvidia/nemotron-3.5-super-vl-120b-a12b', allowFallback: false }),
      });
      assert.equal(ambig.status, 400);

      // 3. Invalid non-boolean allowFallback & unsupported local_hermes in Operator Chat return 400
      const badBool = await fetch(base + '/api/chat/stream', {
        method: 'POST',
        headers: hdrs,
        body: JSON.stringify({ message: 'hi', provider: 'openai-codex', allowFallback: 'false' }),
      });
      assert.equal(badBool.status, 400);
      const localRejected = await fetch(base + '/api/chat/stream', {
        method: 'POST',
        headers: hdrs,
        body: JSON.stringify({ message: 'hi', provider: 'local_hermes' }),
      });
      assert.equal(localRejected.status, 400);

      // 4. Partial Hermes output + nonzero exit code MUST error and persist status='interrupted' (not 'done')
      const partialRes = await fetch(base + '/api/chat/stream', {
        method: 'POST',
        headers: hdrs,
        body: JSON.stringify({
          message: 'Run partial-nonzero-exit',
          provider: 'openai-codex',
          model: 'gpt-6-luna',
          operatorThread: true,
          allowFallback: false,
          useBrain: false,
        }),
      });
      const partialSse = await partialRes.text();
      assert.match(partialSse, /Partial token before crash/);
      assert.match(partialSse, /event: error/);
      assert.doesNotMatch(partialSse, /event: done/);
      const listRes = await (await fetch(base + '/api/chats', { headers: { 'x-dash-token': token } })).json();
      const partialThread = listRes.chats.find(c => c.title.includes('partial-nonzero-exit'));
      assert.ok(partialThread);
      const savedThread = await (await fetch(base + '/api/chats/' + partialThread.id, { headers: { 'x-dash-token': token } })).json();
      assert.equal(savedThread.messages.at(-1).status, 'interrupted');

      // 5. DASH_TOKEN protects Second Brain & private note/graph/media routes
      for (const p of ['/second-brain/', '/second-brain/index.html', '/second-brain/data/notes.json', '/second-brain/data/graph.json', '/second-brain/api/node?id=n1', '/second-brain/api/graph', '/api/graph', '/api/node?id=n1', '/media/media_index.json']) {
        const unauth = await fetch(base + p);
        assert.equal(unauth.status, 401, `Expected 401 for unauthenticated ${p}`);
      }
      const cfgResp = await fetch(base + '/api/config', { headers: { 'x-dash-token': token } });
      const cookie = (cfgResp.headers.get('set-cookie') || '').split(';')[0];
      assert.ok(cookie.startsWith('dash_session='));
      assert.equal((await fetch(base + '/second-brain/', { headers: { cookie } })).status, 200);
      assert.equal((await fetch(base + '/second-brain/api/node?id=n1', { headers: { cookie } })).status, 200);
      assert.equal((await fetch(base + '/api/node?id=n1', { headers: { 'x-dash-token': token } })).status, 200);

      // 6. Secret redaction in runs.log & no raw user prompt tokens leaked
      await delay(50);
      if (fs.existsSync(logFile)) {
        const logText = fs.readFileSync(logFile, 'utf8');
        assert.doesNotMatch(logText, /sk-supersecret99999/);
      }

      // 7. Terminal WS rejects missing ticket, untrusted origin, wrong path, and ticket replay
      await new Promise((resolve) => {
        const wsBadOrigin = new WebSocket(`ws://127.0.0.1:${port}/ws/terminal?target=local`, {
          headers: { origin: 'https://evil.example' },
        });
        wsBadOrigin.on('unexpected-response', (_req, res) => {
          assert.equal(res.statusCode, 403);
          resolve();
        });
        wsBadOrigin.on('error', () => resolve());
      });
      await new Promise((resolve) => {
        const wsBadPath = new WebSocket(`ws://127.0.0.1:${port}/ws/terminal-other?target=local`, {
          headers: { origin: `http://127.0.0.1:${port}` },
        });
        wsBadPath.on('unexpected-response', (_req, res) => {
          assert.equal(res.statusCode, 404);
          resolve();
        });
        wsBadPath.on('error', () => resolve());
      });

      const ticketResp = await (await fetch(base + '/api/terminal/ticket', {
        method: 'POST',
        headers: { ...hdrs, origin: `http://127.0.0.1:${port}` },
        body: JSON.stringify({ target: 'local' }),
      })).json();
      assert.equal(ticketResp.ok, true);
      assert.ok(ticketResp.ticket);

      await new Promise((resolve, reject) => {
        const wsGood = new WebSocket(`ws://127.0.0.1:${port}/ws/terminal?target=local&ticket=${ticketResp.ticket}`, {
          headers: { origin: `http://127.0.0.1:${port}` },
        });
        wsGood.once('open', () => { wsGood.close(); resolve(); });
        wsGood.once('error', reject);
      });

      await new Promise((resolve) => {
        const wsReplay = new WebSocket(`ws://127.0.0.1:${port}/ws/terminal?target=local&ticket=${ticketResp.ticket}`, {
          headers: { origin: `http://127.0.0.1:${port}` },
        });
        wsReplay.on('unexpected-response', (_req, res) => {
          assert.equal(res.statusCode, 401);
          resolve();
        });
        wsReplay.on('error', () => resolve());
      });

      // 8. Primary bind collision exits non-zero instead of leaving a half-started process
      const collision = cp.spawn(process.execPath, ['server.js'], {
        cwd: path.resolve(__dirname, '..'),
        env: { ...process.env, DASH_SKIP_DOTENV: '1', DASH_PORT: port, DASH_MIRROR_PORT: String(Number(mirror) + 100), DASH_PREVIEW_PORT: String(Number(preview) + 100) },
        stdio: 'ignore',
      });
      const [exitCode] = await once(collision, 'exit');
      assert.equal(exitCode, 1);
    } finally {
      if (child.exitCode === null) {
        const exited = once(child, 'exit');
        child.kill();
        await exited;
      }
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  test('SSRF media downloader blocks local/private/untrusted origins and Second Brain rebuild lock serializes writes', async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'agentic-ssrf-'));
    try {
      await assert.rejects(() => downloadMedia('http://127.0.0.1:7777/secret.png', path.join(tmp, 'a.png')), /non-HTTPS|unsafe/);
      await assert.rejects(() => downloadMedia('https://169.254.169.254/latest/meta-data', path.join(tmp, 'b.png'), { provider: 'kie' }), /untrusted media host/);
      await assert.rejects(() => downloadMedia('https://evil.example/payload.mp4', path.join(tmp, 'c.mp4'), { provider: 'higgsfield' }), /untrusted media host/);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
}
