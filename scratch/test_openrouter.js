// scratch/test_openrouter.js
const fs = require('fs');
const path = require('path');
const https = require('https');

(function loadDotEnv() {
  try {
    const p = path.join(__dirname, '..', '.env');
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
  } catch {}
})();

const apiKey = process.env.OPENROUTER_API_KEY;
console.log('Testing OpenRouter key:', apiKey ? apiKey.substring(0, 15) + '...' : 'MISSING');

if (!apiKey) {
  console.error('Missing OPENROUTER_API_KEY');
  process.exit(1);
}

const r = require('../lib/openrouter_service');

r.chatCompletion({
  messages: [{ role: 'user', content: 'Say hello to Issa in one short sentence.' }],
  model: 'google/gemini-2.5-flash'
}).then(res => {
  console.log('✅ OpenRouter Live Test Succeeded!');
  console.log('Model:', res.model);
  console.log('Response Content:', res.content);
}).catch(err => {
  console.error('❌ OpenRouter Error:', err.message);
});

