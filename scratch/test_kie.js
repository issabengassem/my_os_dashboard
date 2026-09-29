const fs = require('fs');
const path = require('path');

const envPath = path.join(__dirname, '..', '.env');
const envContent = fs.readFileSync(envPath, 'utf8');
for (const line of envContent.split('\n')) {
  const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*['"]?(.*?)['"]?\s*$/);
  if (m) process.env[m[1]] = m[2];
}

const kie = require('../lib/kie_service');

async function test(modelName) {
  try {
    console.log(`Testing Kie model "${modelName}"...`);
    const res = await kie.createTask({
      model: modelName,
      prompt: 'a minimalist obsidian sphere on dark slate, warm soft lighting',
      input: { aspect_ratio: '1:1' }
    });
    console.log('Success! Task response:', JSON.stringify(res, null, 2));
    return res;
  } catch (err) {
    console.log(`Failed for "${modelName}":`, err.message);
    return null;
  }
}

async function run() {
  const candidates = [
    'flux-2/flex-text-to-image',
    'qwen/text-to-image',
    'qwen2-1/text-to-image',
    'seedream/5-pro-text-to-image',
    'ideogram/v3-text-to-image'
  ];
  for (const m of candidates) {
    const res = await test(m);
    if (res && res.taskId) {
      console.log('Got valid task ID! Polling for completion...');
      try {
        const polled = await kie.pollTask(res.taskId, null, 30000, 3000);
        console.log('Polled result:', polled);
      } catch (pollErr) {
        console.log('Polling status:', pollErr.message);
      }
      break;
    }
  }
}

run();
