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

async function inspect() {
  const wf = await req('/api/v1/workflows/LBpX9KsUaYA86A8Q');
  console.log('Workflow Name:', wf.name);
  for (const n of wf.nodes) {
    if (n.name === 'Prepare WhatsApp Message' || n.name === 'Hermes Webhook') {
      console.log('--- NODE:', n.name, '---');
      console.log(JSON.stringify(n.parameters, null, 2));
    }
  }
}

inspect().catch(console.error);
