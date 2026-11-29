const { test } = require('node:test');
const assert = require('node:assert/strict');
const nvidiaService = require('../lib/nvidia_service');

test('NVIDIA service resolves clean UI aliases and full NIM IDs cleanly', () => {
  assert.equal(nvidiaService.resolveModel('nemotron-3-ultra-550b-a55b'), 'nvidia/nemotron-3-ultra-550b-a55b');
  assert.equal(nvidiaService.resolveModel('nemotron-3-super-120b-a12b'), 'nvidia/nemotron-3.5-super-vl-120b-a12b');
  assert.equal(nvidiaService.resolveModel('nemotron-3.5-lightning-30b-a3b'), 'nvidia/nemotron-3.5-lightning-30b-a3b');
  assert.equal(nvidiaService.resolveModel('glm-5.3'), 'z-ai/glm-5.3-flash');
  assert.equal(nvidiaService.resolveModel('nvidia/nemotron-3.5-bolt-e4b'), 'nvidia/nemotron-3.5-bolt-e4b');
  assert.equal(nvidiaService.resolveModel('yi-large'), null);
});
