const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
const { once, EventEmitter } = require('node:events');
const { PassThrough } = require('node:stream');
const net = require('node:net');
const { setTimeout: delay } = require('node:timers/promises');

if (process.env.DASH_AUDIT_FIXTURE) {
  // This process runs the actual Express and SSE handlers with local substitutes.
  const nativeExec = cp.execFile;
  cp.execFile = (file, args, options, callback) => {
    if (file === 'claude') {
      const slug = args[1].split(' ')[0];
      const poll = setInterval(() => {
        if (!fs.existsSync(process.env.DASH_AUDIT_FIXTURE + '.claude-release')) return;
        clearInterval(poll);
        if (slug === '/fixture-cli-success') return callback(null, 'Fixture output', 'Token usage: 10');
        const error = Object.assign(new Error('Command failed: claude -p ' + args[1]), { code: 1 });
        if (slug === '/fixture-cli-expired') return callback(error, '', 'OAuth session expired');
        if (slug === '/fixture-cli-no-plan') return callback(error, 'No active Claude subscription.', '');
        if (slug === '/fixture-cli-auto-auth') return callback(error, 'Not logged in. Please run /login.', '');
        assert.equal(slug, '/fixture-cli-failed');
        return callback(error, '', 'Ordinary CLI error');
      }, 25);
      return new EventEmitter();
    }
    if (file !== 'ssh') return nativeExec(file, args, options, callback);
    const command = args.at(-1);
    let value = '';
    let error = null;
    if (command.includes('hermes serve --status') || command.includes('hermes-gateway')) {
      const probe = Number(fs.readFileSync(process.env.DASH_AUDIT_FIXTURE, 'utf8'));
      fs.writeFileSync(process.env.DASH_AUDIT_FIXTURE, String(probe + 1));
      if (probe < 2) value = '1 hermes serve process running\n PID 123';
      else error = Object.assign(new Error('fixture timeout'), { killed: true });
    } else if (command.includes('hermes sessions export')) {
      value = 'U single 10 20 0.0125\n';
    } else if (command.includes('/fixture-cli-auto-auth')) {
      value = 'Mock Hermes skill fallback';
    } else if (command.includes('def read_document(file):')) {
      const mode = fs.existsSync(process.env.DASH_AUDIT_FIXTURE + '.memory') ? 'failure' : 'good';
      value = mode === 'failure' ? 'truncated remote data' : JSON.stringify({ provider: 'fixture', documents: {
        'MEMORY.md': { state: 'ready', content: 'Fixture memory\n', bytes: 15, revision: 'a'.repeat(64) },
        'USER.md': { state: 'missing' }
      } });
    } else if (command.includes('---STATUS---')) {
      value = '---STATUS---\nScheduler running\n---EXIT:0---\n---LIST---\n' +
        '  2941b4f4c56f [active]\n    Name: Fixture job\n    Schedule: every 4320m\n---EXIT:0---\n' +
        '---RUNS---\n\n11111111111111111111111111111111  completed  job=2941b4f4c56f  source=builtin  2026-11-24T20:12:45Z\n---EXIT:0---';
    }
    setTimeout(() => callback(error, value, ''), 100);
    return new EventEmitter();
  };
  const nativeSpawn = cp.spawn;
  cp.spawn = (file, args, options) => {
    if (file !== 'ssh') return nativeSpawn(file, args, options);
    const child = new EventEmitter();
    child.stdout = new PassThrough();
    child.stderr = new PassThrough();
    child.kill = () => {};
    const remote = String(args.at(-1) || '');
    queueMicrotask(() => {
      child.emit('spawn');
      if (remote.includes('strict-no-fallback')) {
        child.stderr.write('Simulated VPS failure');
        child.emit('close', 1);
      }
    });
    // Otherwise Hermes connects without a reply, taking the real first-token timeout.
    return child;
  };
  require('../lib/voice_service').warm = () => {};
  const ds = require('../lib/deepseek_service');
  ds.getApiKey = () => 'local-only';
  ds.streamChatCompletion = async ({ messages, model, onToken, signal }) => {
    const prompt = messages.at(-1).content;
    if (/stop fixture/i.test(prompt)) {
      onToken('Partial local reply');
      await once(signal, 'abort');
      throw Error('Cancelled');
    }
    if (/timeout fixture/i.test(prompt)) throw Error('Provider timed out');
    onToken('Fixture fallback reply');
    return { content: 'Fixture fallback reply', model };
  };
  require('../lib/openrouter_service').getApiKey = () => '';
  const fetchLocal = global.fetch;
  global.fetch = (url, options) => {
    const target = new URL(url);
    if (target.pathname === '/api/v1/executions/123' && target.searchParams.get('includeData') === 'true') {
      return Promise.resolve(Response.json({ id: 123, data: { resultData: { runData: {
        'SECRET_NODE': [{ data: { main: [[{ json: { body: {
          token: 'TOKEN_VALUE', email: 'person@example.test', SECRET_DYNAMIC_FIELD: 'PRIVATE_DATA',
        } }, binary: { id: 'PRIVATE_BINARY' } }]] } }]
      } } } }));
    }
    if (target.pathname === '/api/v1/executions/124') return Promise.resolve(Response.json({ id: 124, data: null }));
    if (target.hostname !== '127.0.0.1') return Promise.reject(new Error('External fetch disabled in fixture'));
    return fetchLocal(url, options);
  };
} else {
  const { test } = require('node:test');

  async function reservePorts() {
    const servers = Array.from({ length: 3 }, () => net.createServer().listen(0, '127.0.0.1'));
    await Promise.all(servers.map(server => once(server, 'listening')));
    const ports = servers.map(server => server.address().port);
    await Promise.all(servers.map(server => new Promise(resolve => server.close(resolve))));
    return ports.map(String);
  }

  test('dashboard routes with mocked providers, including Claude exit status and Operator Chat SSE', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agentic-backend-test-'));
    const probe = path.join(dir, 'probe');
    const log = path.join(dir, 'runs.log');
    const siteDir = path.join(dir, 'websites');
    const storeDir = path.join(dir, 'store');
    fs.mkdirSync(siteDir);
    fs.mkdirSync(path.join(storeDir, 'data', 'products'), { recursive: true });
    fs.writeFileSync(path.join(siteDir, 'example.json'), JSON.stringify({ id: 'example', name: 'Example', version: 1 }));
    for (const category of ['backpacks', 'lunch-boxes', 'cross-body-bags']) {
      fs.writeFileSync(path.join(storeDir, 'data', 'products', category + '.ts'), 'export const products: Product[] = [];');
    }
    fs.writeFileSync(probe, '0');
    const hoursAgo = hours => new Date(Date.now() - hours * 3600000).toISOString();
    fs.writeFileSync(log, [
      `[${hoursAgo(3)}] skill=hermes-vps-stream model=@profile openai-codex/gpt-6-luna status=done :: sid=single`,
      `[${hoursAgo(40)}] skill=hermes-vps model=openai-codex/gpt-6-luna status=done`,
      `[${hoursAgo(3)}] skill=hermes-vps model=status status=done`,
    ].join('\n') + '\n');
    const [port, mirror, preview] = await reservePorts();
    const child = cp.spawn(process.execPath, ['--require', __filename, 'server.js'], {
      cwd: path.resolve(__dirname, '..'),
      env: {
        ...process.env, DASH_PORT: port, DASH_MIRROR_PORT: mirror, DASH_PREVIEW_PORT: preview,
        DASH_AUDIT_FIXTURE: probe, DASH_LOG_FILE: log, WEBSITES_DIR: siteDir, TUIGLO_DIR: storeDir,
        OPERATOR_CHATS_FILE: path.join(dir, 'chats.json'), N8N_API_KEY: 'fixture-only',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const base = 'http://127.0.0.1:' + port;
    let stderr = '';
    child.stderr.on('data', chunk => { stderr += chunk; });
    child.stdout.resume();
    async function json(url) { return (await fetch(base + url)).json(); }
    try {
      for (let attempt = 0; ; attempt++) {
        try { await json('/api/config'); break; }
        catch {
          assert.ok(attempt < 75 && child.exitCode == null, stderr);
          await delay(50);
        }
      }
      const initial = await json('/api/hermes/status');
      assert.equal(initial.state, 'ready');
      const [fresh, alias] = await Promise.all([json('/api/hermes/status?fresh=1'), json('/api/vps/status?fresh=1')]);
      assert.equal(fresh.checkedAt, alias.checkedAt);
      assert.equal(fs.readFileSync(probe, 'utf8'), '2');
      const offline = await json('/api/hermes/status?fresh=1');
      assert.equal(offline.state, 'offline');
      assert.equal(offline.lastSuccessAt, fresh.checkedAt);
      assert.match(offline.detail, /timed out/);

      const today = await json('/api/costs?range=1');
      const week = await json('/api/costs?range=7');
      assert.equal(today.chats, (await json('/api/stats?range=1')).vpsChats);
      assert.equal(week.chats, (await json('/api/stats?range=7')).vpsChats);
      assert.equal(week.chats, 2);
      assert.equal(week.priced, 1);
      assert.equal(week.cost, 0.0125);
      assert.equal(week.perModel.find(row => !row.priced).cost, null);

      const cron = await json('/api/cron');
      assert.equal(cron.historyState, 'ready');
      assert.equal(cron.runs[0].job, cron.jobs[0].id);
      const firstRead = await json('/api/memory');
      assert.equal(firstRead.documents['MEMORY.md'].content, 'Fixture memory\n');
      assert.equal(firstRead.documents['USER.md'].state, 'missing');
      fs.writeFileSync(probe + '.memory', 'fail');
      const [stale, duplicate] = await Promise.all([json('/api/memory?fresh=1'), json('/api/memory?fresh=1')]);
      assert.equal(stale.checkedAt, duplicate.checkedAt);
      assert.equal(stale.documents['MEMORY.md'].state, 'stale');
      assert.equal(stale.documents['MEMORY.md'].content, 'Fixture memory\n');
      assert.equal(stale.documents['USER.md'].state, 'error');
      assert.equal((await fetch(base + '/api/memory/update', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ file: 'MEMORY.md', content: '', revision: 'a'.repeat(64) }),
      })).status, 409);

      const retained = await json('/api/n8n/executions/123/payload');
      assert.equal(retained.state, 'available');
      assert.equal(retained.payload.itemCount, 1);
      assert.equal(retained.payload.output[0].json.body.token, '[redacted]');
      assert.doesNotMatch(JSON.stringify(retained), /TOKEN_VALUE|person@example|SECRET_NODE|SECRET_DYNAMIC_FIELD|PRIVATE_DATA|PRIVATE_BINARY/);
      assert.match((await json('/api/n8n/executions/124/payload')).reason, /retained no node output/);
      assert.equal((await json('/api/websites/example/products')).supported, false);
      const empty = await json('/api/websites/tuiglo-store/products');
      assert.equal(empty.supported, true);
      assert.deepEqual(empty.products, []);
      fs.unlinkSync(path.join(storeDir, 'data', 'products', 'backpacks.ts'));
      assert.equal((await fetch(base + '/api/websites/tuiglo-store/products')).status, 503);

      const send = (message, provider, signal, extra = {}) => fetch(base + '/api/chat/stream', {
        method: 'POST', headers: { 'content-type': 'application/json' }, signal,
        body: JSON.stringify({ message, provider, operatorThread: true, useBrain: false, ...extra }),
      });
      const fallback = await (await send('Tell me about fixture fallback', 'openai-codex')).text();
      assert.match(fallback, /event: status/);
      assert.match(fallback, /"via":"deepseek-api".*"fallback":true/);
      const noFallback = await (await send('Check strict-no-fallback path', 'openai-codex', undefined, { allowFallback: false })).text();
      assert.match(noFallback, /event: error/);
      assert.doesNotMatch(noFallback, /"via":"deepseek-api"/);
      const failure = await (await send('Provider timeout fixture', 'deepseek')).text();
      assert.match(failure, /event: error/);
      const aborted = new AbortController();
      const stream = await send('Please stop fixture stream', 'deepseek', aborted.signal);
      const reader = stream.body.getReader();
      let chunk = '';
      while (!chunk.includes('Partial local reply')) chunk += new TextDecoder().decode((await reader.read()).value);
      aborted.abort();
      const { chats } = await json('/api/chats');
      const recovered = async title => {
        const thread = chats.find(chat => chat.title.toLowerCase().includes(title));
        assert.ok(thread);
        return (await json('/api/chats/' + thread.id)).messages.at(-1);
      };
      assert.equal((await recovered('fixture fallback')).via, 'deepseek-api');
      assert.equal((await recovered('timeout fixture')).status, 'failed');
      let stopped;
      for (let i = 0; i < 20; i++) {
        stopped = await recovered('stop fixture');
        if (stopped.status === 'interrupted') break;
        await delay(50);
      }
      assert.equal(stopped.status, 'interrupted');
      assert.equal(stopped.content, 'Partial local reply');

      const scenarios = [
        { skill: 'fixture-cli-success', httpStatus: 200, status: 'done' },
        { skill: 'fixture-cli-failed', prompt: 'Discuss expired login and a missing API key', httpStatus: 500, status: 'failed' },
        { skill: 'fixture-cli-expired', httpStatus: 502, status: 'failed', auth: true },
        { skill: 'fixture-cli-no-plan', httpStatus: 502, status: 'failed', auth: true },
        { skill: 'fixture-cli-auto-auth', runner: 'auto', httpStatus: 200, status: 'failed', auth: true },
      ];
      const requests = scenarios.map(({ skill, prompt, runner = 'claude' }) => fetch(base + '/api/run-agent', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ skill, model: 'sonnet', runner, prompt }),
      }));
      async function waitForActivity(statusFor) {
        for (let i = 0; i < 80; i++) {
          const { logs } = await json('/api/logs?limit=100');
          if (scenarios.every(s => logs.includes(`skill=${s.skill} model=sonnet status=${statusFor(s)}`))) return logs;
          await delay(50);
        }
        assert.fail('Activity did not report the expected CLI statuses');
      }
      await waitForActivity(() => 'running');
      fs.writeFileSync(probe + '.claude-release', '');
      const responses = await Promise.all(requests);
      const logs = await waitForActivity(s => s.status);
      const recovery = 'Claude login expired — re-login to Claude, or add an API key.';
      for (const [i, scenario] of scenarios.entries()) {
        const response = responses[i];
        const body = await response.json();
        assert.equal(response.status, scenario.httpStatus);
        assert.equal(body.ok, response.ok);
        if (scenario.auth) {
          const activityLine = logs.split('\n').find(line =>
            line.includes(`skill=${scenario.skill} model=sonnet status=failed`));
          assert.ok(activityLine?.includes(recovery));
          if (scenario.runner === 'auto') {
            assert.equal(body.runner, 'hermes');
            assert.ok(logs.includes(`skill=${scenario.skill} model=hermes-vps status=done`));
          } else {
            assert.equal(body.code, 'CLAUDE_AUTH_REQUIRED');
            assert.equal(activityLine.split(' :: ')[1], body.error);
            assert.match(body.error, /active Claude subscription/);
          }
        } else {
          assert.notEqual(body.code, 'CLAUDE_AUTH_REQUIRED');
        }
      }
    } finally {
      if (child.exitCode === null) {
        const exited = once(child, 'exit');
        child.kill();
        await exited;
      }
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
}
