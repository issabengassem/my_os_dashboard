const { test } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const fs = require('fs');
const os = require('os');
const path = require('path');

const mountJarvis = require('../lib/jarvis_routes');
const { createVoiceService } = require('../lib/voice_service');

function createFixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-test-'));
  const brainStaticDir = path.join(root, 'brain');
  const skillsLocalDir = path.join(root, 'skills');
  fs.mkdirSync(path.join(brainStaticDir, 'data'), { recursive: true });
  fs.mkdirSync(skillsLocalDir, { recursive: true });
  fs.writeFileSync(path.join(brainStaticDir, 'data', 'graph.json'), JSON.stringify({
    sources: [{ id: 'business-wiki', label: 'Business Wiki' }],
    nodes: [
      { id: 'n1', source: 'business-wiki', kind: 'note', title: 'Tuiglo Store', summary: 'Kids bags ecommerce brand', words: 400, degree: 5, ageDays: 60, flags: ['stale'], path: 'Business Wiki/entities/tuiglo.md', tags: ['brand'] },
      { id: 'n2', source: 'business-wiki', kind: 'note', title: 'AI Build Lab', summary: 'AI education agency', words: 300, degree: 3, ageDays: 4, flags: [], path: 'Business Wiki/entities/ai-build-lab.md', tags: [] },
    ],
  }));
  fs.writeFileSync(path.join(brainStaticDir, 'data', 'notes.json'), JSON.stringify({
    n1: { id: 'n1', markdown: '# Tuiglo Store\nFlagship storefront launch checklist.' },
    n2: { id: 'n2', markdown: '# AI Build Lab\nActive automation projects.' },
  }));

  let refreshed = 0;
  const voiceCalls = [];
  const brainCalls = [];
  const stages = [];
  const voiceService = {
    getCapabilities: async () => ({ ok: true, modules: { faster_whisper: true, sherpa_onnx: true, edge_tts: true }, whisperBaseCached: true, sherpaModelCached: true, elevenlabsConfigured: true, heygenConfigured: true }),
    listVoices: async (provider) => [{ id: `${provider}-v1`, name: `${provider} Voice 1` }],
    transcribeBase64: async () => ({ ok: true, text: 'Jarvis prep me for Tuiglo', language: 'en', elapsedMs: 120 }),
    prepareSherpaWake: async () => ({ ok: true, sherpaModelCached: true, dir: root }),
    checkWakeBase64: async () => ({ ok: true, engine: 'sherpa_onnx', sherpaReady: true, keyword: 'hey jarvis', text: 'Hey Jarvis prep me for Tuiglo', elapsedMs: 25 }),
    synthesize: async ({ text, provider, voiceId, save }) => {
      voiceCalls.push({ text, provider, voiceId, save });
      return { ok: true, provider, voiceId: voiceId || 'v1', mimeType: 'audio/mpeg', bytes: 4, buffer: Buffer.from('ID3\x03'), savedUrl: '/media/voice/test.mp3' };
    },
  };

  const app = express();
  app.use(express.json({ limit: '2mb' }));
  mountJarvis(app, {
    root,
    brainStaticDir,
    skillsLocalDir,
    aiOsDir: root,
    eaDir: root,
    voiceService,
    searchSecondBrain: (q) => [{ id: 'n1', source: 'business-wiki', title: 'Tuiglo Store', summary: 'Storefront plan for ' + q }],
    getSecondBrainGraph: () => JSON.parse(fs.readFileSync(path.join(brainStaticDir, 'data', 'graph.json'), 'utf8')),
    askBrain: async ({ message, provider }) => {
      brainCalls.push(provider);
      if (message.includes('Return ONLY valid JSON')) {
        return {
          via: 'hermes-vps',
          output: JSON.stringify({
            slug: 'reply-reviews',
            title: 'Reply to Reviews',
            description: 'Draft warm replies to Google reviews.',
            sampleInput: 'Great service, slightly delayed',
            skillMarkdown: '---\nname: reply-reviews\ndescription: Draft warm replies to Google reviews.\n---\n\n# Reply to Reviews\nThank the customer and address delays warmly.',
          }),
        };
      }
      return { via: 'hermes-vps', model: 'gpt-5.6-luna', output: '### Spoken Summary\nTuiglo briefing is ready.\n\n### Call Agenda (30m)\n- Review launch checklist' };
    },
    refreshSkillsCache: () => { refreshed++; },
    getN8nSnapshot: () => [{ id: '1', name: 'Order Alerts', active: true }],
    log: () => {},
    logStage: stage => stages.push(stage),
  });

  const server = app.listen(0, '127.0.0.1');
  t.after(() => {
    server.close();
    fs.rmSync(root, { recursive: true, force: true });
  });
  return { server, root, skillsLocalDir, voiceCalls, brainCalls, stages, getRefreshed: () => refreshed };
}

test('Jarvis status, voice TTS/STT, focus drift, call prep, self-writing skills, and Jarvis City work end-to-end', async (t) => {
  const { server, skillsLocalDir, voiceCalls, brainCalls, stages, getRefreshed } = createFixture(t);
  await new Promise(r => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const jsonReq = async (method, p, body) => {
    const r = await fetch(base + p, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: r.status, body: await r.json() };
  };

  const st = await jsonReq('GET', '/api/jarvis/status');
  assert.equal(st.status, 200);
  assert.equal(st.body.voice.modules.faster_whisper, true);
  assert.equal(st.body.brainNodesCount, 2);

  const voices = await jsonReq('GET', '/api/jarvis/voices?provider=heygen');
  assert.equal(voices.body.voices[0].id, 'heygen-v1');

  const stt = await jsonReq('POST', '/api/jarvis/stt', { audioBase64: 'dGVzdA==' });
  assert.equal(stt.body.text, 'Jarvis prep me for Tuiglo');

  const wake = await jsonReq('POST', '/api/jarvis/wake/check', { audioBase64: 'dGVzdA==' });
  assert.equal(wake.body.engine, 'sherpa_onnx');
  assert.equal(wake.body.keyword, 'hey jarvis');

  const wakePrep = await jsonReq('POST', '/api/jarvis/wake/prepare', {});
  assert.equal(wakePrep.status, 200);
  assert.equal(wakePrep.body.sherpaModelCached, true);

  const ttsSaved = await jsonReq('POST', '/api/jarvis/tts', { text: 'Hello sir', provider: 'elevenlabs', save: true });
  assert.equal(ttsSaved.body.url, '/media/voice/test.mp3');
  assert.equal(voiceCalls[0].provider, 'elevenlabs');

  const ttsAutoResp = await fetch(base + '/api/jarvis/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: 'Auto voice test' }),
  });
  assert.equal(ttsAutoResp.status, 200);
  assert.equal(ttsAutoResp.headers.get('x-jarvis-provider'), 'auto');
  assert.equal(voiceCalls[1].provider, 'auto');
  assert.equal(Buffer.from(await ttsAutoResp.arrayBuffer()).length, 4);

  // Focus Lock lifecycle
  let f = await jsonReq('POST', '/api/jarvis/focus', { action: 'start', target: 'Website OS', lockedView: 'websites', durationMin: 25 });
  assert.equal(f.body.focus.active, true);
  assert.equal(f.body.focus.drifts, 0);
  f = await jsonReq('POST', '/api/jarvis/focus', { action: 'drift', reason: 'Switched to terminal' });
  assert.equal(f.body.focus.drifts, 1);
  f = await jsonReq('POST', '/api/jarvis/focus', { action: 'stop' });
  assert.equal(f.body.focus.active, false);

  // Security validation on local actions
  const badFolder = await jsonReq('POST', '/api/jarvis/command', { action: 'open_folder', targetPath: 'C:\\Windows\\System32' });
  assert.equal(badFolder.status, 400);
  const badUrl = await jsonReq('POST', '/api/jarvis/command', { action: 'open_url', url: 'file:///C:/secret.txt' });
  assert.equal(badUrl.status, 400);

  // Call Prep saves briefing file & returns agenda
  const prep = await jsonReq('POST', '/api/jarvis/command', { action: 'call_prep', topic: 'Tuiglo' });
  assert.equal(prep.status, 200);
  assert.equal(prep.body.suggestedView, 'websites');
  assert.ok(fs.existsSync(prep.body.briefingPath));

  // Self-writing skill: generate -> sandbox test -> save
  const gen = await jsonReq('POST', '/api/jarvis/skills/generate', { description: 'Reply warmly to Google reviews' });
  assert.equal(gen.body.slug, 'reply-reviews');
  const tested = await jsonReq('POST', '/api/jarvis/skills/test', { skillMarkdown: gen.body.skillMarkdown, sampleInput: gen.body.sampleInput });
  assert.equal(tested.status, 200);
  const badSave = await jsonReq('POST', '/api/jarvis/skills/save', { slug: '../escape', skillMarkdown: 'x' });
  assert.equal(badSave.status, 400);
  const saved = await jsonReq('POST', '/api/jarvis/skills/save', { slug: gen.body.slug, skillMarkdown: gen.body.skillMarkdown });
  assert.equal(saved.status, 200);
  assert.ok(fs.existsSync(path.join(skillsLocalDir, 'reply-reviews', 'SKILL.md')));
  assert.equal(getRefreshed(), 1);

  // Jarvis City radar + draft queue
  const city = await jsonReq('GET', '/api/jarvis/city');
  assert.equal(city.body.summary.quietCount, 1);
  assert.equal(city.body.summary.activeCount, 1);
  const draft = await jsonReq('POST', '/api/jarvis/city/draft', { nodeId: 'n1' });
  assert.equal(draft.status, 200);
  assert.equal(draft.body.draft.status, 'pending_review');
  const del = await jsonReq('DELETE', `/api/jarvis/city/drafts/${draft.body.draft.id}`);
  assert.equal(del.body.remaining, 0);

  // Provider diagnostics stay out of the SSE stream, with DeepSeek as the default.
  const streamResp = await fetch(base + '/api/jarvis/command/stream', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'auto', prompt: 'Hello Jarvis' }),
  });
  assert.equal(streamResp.status, 200);
  assert.match(streamResp.headers.get('content-type') || '', /text\/event-stream/i);
  const sseText = await streamResp.text();
  assert.doesNotMatch(sseText, /event: status/);
  assert.match(sseText, /event: token/);
  assert.match(sseText, /event: done/);
  assert.equal(brainCalls.at(-1), 'deepseek');
  assert.ok(stages.includes('jarvis.connecting'));
  assert.ok(stages.includes('jarvis.finished'));
});

test('Server replaces deprecated gpt-4o-mini fallback and configures DeepSeek official client', () => {
  const srvSrc = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
  assert.equal(/openai\/gpt-4o-mini/i.test(srvSrc), false, 'server.js must not fall back to deprecated gpt-4o-mini');
  assert.match(srvSrc, /gpt-6\.2-sol/, 'Jarvis Codex primary must include gpt-6.2-sol');
  assert.match(srvSrc, /gpt-6\.2-astra/, 'Codex map must include gpt-6.2-astra');
  assert.match(srvSrc, /shouldInjectKnowledgeContext/, 'server.js must gate Second Brain context against casual greetings');
  assert.match(srvSrc, /CONCISE_REPLY_RULE/, 'server.js personas must include concise reply discipline');
  const ds = require('../lib/deepseek_service');
  assert.equal(typeof ds.streamChatCompletion, 'function');
  assert.equal(typeof ds.chatCompletion, 'function');
  assert.equal(typeof ds.getApiKey, 'function');
});

test('Jarvis Voice service decouples completely from Kie.ai and rejects kie-elevenlabs', async (t) => {
  const voiceSrc = fs.readFileSync(path.join(__dirname, '..', 'lib', 'voice_service.js'), 'utf8');
  assert.equal(/kie/i.test(voiceSrc), false, 'voice_service.js must not reference Kie.ai');

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-voice-unit-'));
  t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));
  const svc = createVoiceService({ voiceSaveDir: tmpDir });
  t.after(() => svc.close());

  await assert.rejects(() => svc.synthesize({ text: 'test', provider: 'kie-elevenlabs' }), /Unsupported TTS provider/);
  if (process.platform === 'win32') {
    const autoOut = await svc.synthesize({ text: 'Jarvis systems online', provider: 'auto' });
    assert.equal(autoOut.provider, 'sapi');
    assert.ok(autoOut.bytes > 1000);
    const repeat = await svc.synthesize({ text: 'Second voice request', provider: 'sapi' });
    assert.equal(repeat.buffer.subarray(0, 4).toString(), 'RIFF');
  }
});
