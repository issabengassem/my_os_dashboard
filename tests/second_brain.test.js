const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createSecondBrain } = require('../lib/second_brain');

function fixture(context) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'second-brain-'));
  context.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const appDir = path.join(root, 'aios', 'apps', '3d-brain');
  const eaDir = path.join(root, 'ea');
  const outputDir = path.join(root, 'snapshot');
  fs.mkdirSync(appDir, { recursive: true });
  fs.mkdirSync(path.join(eaDir, 'context', 'nested'), { recursive: true });
  fs.mkdirSync(outputDir);
  fs.writeFileSync(path.join(appDir, 'brain.config.json'), JSON.stringify({ name: 'Test brain', root: '../..', sources: [] }));
  return { root, appDir, eaDir, outputDir, service: createSecondBrain({ aiOsDir: path.join(root, 'aios'), eaDir, outputDir }) };
}

test('detects nested edits with unchanged timestamps, additions, and deletions; ignores credentials', context => {
  const { eaDir, outputDir, service } = fixture(context);
  const file = path.join(eaDir, 'context', 'nested', 'memory.md');
  fs.writeFileSync(file, 'Before');
  fs.writeFileSync(path.join(eaDir, '.env'), 'SECRET=private');
  fs.writeFileSync(path.join(eaDir, 'context', 'nested', '.private.md'), 'private');
  const initial = service.changes();
  assert.equal(initial.added.length, 1);
  const identity = initial.added[0];
  const hash = require('crypto').createHash('sha256').update('Before').digest('hex');
  fs.writeFileSync(path.join(outputDir, 'manifest.json'), JSON.stringify({ files: { [identity]: hash } }));
  const timestamp = fs.statSync(file).mtime;
  fs.writeFileSync(file, 'After');
  fs.utimesSync(file, timestamp, timestamp);
  assert.deepEqual(service.changes().modified, [identity]);
  fs.unlinkSync(file);
  assert.deepEqual(service.changes().removed, [identity]);
});

test('failed rebuild preserves the last working snapshot and reports unavailable sources', async context => {
  const { outputDir, service } = fixture(context);
  fs.writeFileSync(path.join(outputDir, 'index.html'), 'Working snapshot');
  assert.ok(service.changes().warnings.length > 0);
  await assert.rejects(service.rebuild());
  assert.equal(fs.readFileSync(path.join(outputDir, 'index.html'), 'utf8'), 'Working snapshot');
  assert.equal(fs.existsSync(outputDir + '.staging'), false);
});
