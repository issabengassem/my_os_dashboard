const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createOperatorChats, titleForPrompt } = require('../lib/operator_chats');

test('titles extract the topic without a raw ID fallback', () => {
  assert.equal(titleForPrompt('Hi Hermes, could you please explain how to rotate database backups safely?'), 'Rotate database backups safely');
  assert.equal(titleForPrompt('Écris un guide pour les nouveaux bénévoles.'), 'Guide pour les nouveaux bénévoles');
  assert.equal(titleForPrompt('Python?'), 'Conversation about Python');
  assert.equal(titleForPrompt('Explain how to germinate basil seeds indoors. Add an example.'), 'Germinate basil seeds indoors');
  for (const prompt of ['', '…', 'Chat 4d41b86', 'local-ffb00ba8']) {
    assert.doesNotMatch(titleForPrompt(prompt), /(?:^Chat\s+[0-9a-f]{6,}$)|local-/i);
  }
  assert.equal(titleForPrompt('> Some quoted sentence\n\nExplain how to deploy Redis cleanly'), 'Deploy Redis cleanly');
});

test('saves and reloads history for each provider, preserves titles and supports delete', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'operator-chats-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'operator-chats.json');
  const store = createOperatorChats(file);
  assert.deepEqual(store.list(), []);
  for (const [provider, model] of [
    ['deepseek', 'deepseek-v4-flash'],
    ['openrouter', 'vendor/model'],
    ['openai-codex', 'gpt-6-luna'],
  ]) {
    const selection = { provider, model, profile: 'default' };
    const prompt = 'Explain how to grow purple basil indoors';
    const { thread } = store.begin(null, selection, prompt);
    assert.equal(store.busy(thread.id), true);
    const restarted = createOperatorChats(file);
    assert.equal(restarted.get(thread.id).messages[0].content, prompt);
    const session = provider === 'openai-codex' ? 'local-vps-session' : null;
    const reply = 'Long reply.\n\n'.repeat(2500);
    assert.equal(store.rename(thread.id, 'Chat 4d41b86'), false);
    store.rename(thread.id, 'Basil growing guide');
    store.finish(thread.id, reply, session);
    store.release(thread.id);
    const done = restarted.get(thread.id);
    assert.equal(done.title, 'Basil growing guide');
    assert.equal(done.provider, provider);
    assert.equal(done.model, model);
    assert.equal(done.vpsSessionId, session);
    assert.deepEqual(done.messages.map(({ role, content }) => [role, content]), [['user', prompt], ['assistant', reply]]);
    assert.equal(Object.hasOwn(restarted.list()[0], 'messages'), false);
    const followUp = restarted.begin(thread.id, selection, 'What about grow lights?');
    assert.equal(followUp.previous.vpsSessionId, session);
    assert.equal(followUp.thread.vpsSessionId, null);
    assert.equal(followUp.thread.createdAt, thread.createdAt);
    restarted.release(thread.id);
    assert.equal(restarted.get(thread.id).messages.length, 3);
    assert.equal(restarted.remove(thread.id), true);
    assert.deepEqual(store.list(), []);
  }
  assert.deepEqual(fs.readdirSync(dir), ['operator-chats.json']);
});

test('omits untitled and opaque entries from the list', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'operator-chats-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'operator-chats.json');
  fs.writeFileSync(file, JSON.stringify([
    { id: 'local-ffb00ba8', title: '' },
    { id: 'local-4d41b86', title: 'Chat 4d41b86' },
    { id: 'named', title: 'Update the knowledge base', updatedAt: '2026-11-27T00:00:00.000Z' },
  ]));
  assert.deepEqual(createOperatorChats(file).list().map(thread => thread.id), ['named']);
});

test('editing a prior user message truncates downstream replies and clears vpsSessionId', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'operator-chats-edit-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const store = createOperatorChats(path.join(dir, 'operator-chats.json'));
  const sel = { provider: 'openai-codex', model: 'gpt-6-luna', profile: 'default' };
  const t1 = store.begin(null, sel, 'First question about backups');
  store.finish(t1.thread.id, 'Backup answer one', 'sid-123');
  store.release(t1.thread.id);
  store.begin(t1.thread.id, sel, 'Second question about pruning');
  store.finish(t1.thread.id, 'Pruning answer two', 'sid-123');
  store.release(t1.thread.id);

  // Edit turn index 2 (second user message) -> keeps turn 0..1, replaces turn 2
  const edited2 = store.begin(t1.thread.id, sel, 'Edited pruning question', { editIndex: 2 });
  assert.equal(edited2.previous.vpsSessionId, null);
  assert.equal(edited2.previous.messages.length, 2);
  assert.equal(edited2.thread.messages.length, 3);
  assert.equal(edited2.thread.messages[2].content, 'Edited pruning question');
  assert.equal(edited2.thread.messages[2].edited, true);
  store.finish(t1.thread.id, 'Updated answer two', 'sid-456');
  store.release(t1.thread.id);

  // Edit turn index 0 (first user message) -> drops all later turns & updates default title
  const edited0 = store.begin(t1.thread.id, sel, 'Explain Redis caching basics', { editIndex: 0 });
  assert.equal(edited0.previous.messages.length, 0);
  assert.equal(edited0.thread.messages.length, 1);
  assert.equal(edited0.thread.title, 'Redis caching basics');
  store.release(t1.thread.id);
});
