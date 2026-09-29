const fs = require('fs');
const path = require('path');

const envPath = path.join(__dirname, '..', '.env');
const envContent = fs.readFileSync(envPath, 'utf8');
for (const line of envContent.split('\n')) {
  const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*['"]?(.*?)['"]?\s*$/);
  if (m) process.env[m[1]] = m[2];
}

const kie = require('../lib/kie_service');

async function testParams(model, input) {
  try {
    const res = await kie.createTask({
      model,
      prompt: 'a sleek matte black audio speaker, studio lighting',
      input
    });
    console.log(`Model ${model} SUCCESS:`, res.taskId);
  } catch (e) {
    console.log(`Model ${model} ERR:`, e.message);
  }
}

async function run() {
  await testParams('qwen/text-to-image', { aspect_ratio: '1:1' });
  await testParams('qwen2-1/text-to-image', { aspect_ratio: '1:1' });
  await testParams('flux-2/flex-text-to-image', { aspect_ratio: '1:1', resolution: '1024x1024' });
  await testParams('ideogram/v3-text-to-image', { aspect_ratio: '1:1', resolution: '1024x1024' });
  await testParams('seedream/5-pro-text-to-image', { aspect_ratio: '1:1', resolution: '1024x1024' });
}

run();
