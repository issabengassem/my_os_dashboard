const https = require('https');
const fs = require('fs');

const env = fs.readFileSync('.env', 'utf8');
const keyMatch = env.match(/N8N_API_KEY="([^"]+)"/);
const key = keyMatch[1];
const host = 'n8n.reservecut.me';

function req(path) {
  return new Promise((resolve, reject) => {
    https.get({
      hostname: host,
      path,
      headers: { 'X-N8N-API-KEY': key }
    }, res => {
      let d = '';
      res.on('data', c => d += c);
      res.on('end', () => {
        try { resolve(JSON.parse(d)); } catch (e) { resolve(d); }
      });
    }).on('error', reject);
  });
}

async function test() {
  const list = await req('/api/v1/workflows?limit=2');
  console.log('Keys of workflow item:', Object.keys(list.data[0]));
  console.log('nodes in list item?', !!list.data[0].nodes);
  if (list.data[0].nodes) {
    console.log('node count:', list.data[0].nodes.length);
  }
}

test().catch(console.error);
