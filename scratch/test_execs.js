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

async function check() {
  const d = await req('/api/v1/executions?limit=100');
  console.log('Total executions returned:', d.data?.length);
  const byWf = {};
  for (const ex of (d.data || [])) {
    if (!byWf[ex.workflowId]) byWf[ex.workflowId] = ex;
  }
  console.log('Workflows with executions in last 100:', Object.keys(byWf).length);
  for (const wid of Object.keys(byWf)) {
    console.log(`  wf: ${wid} -> ${byWf[wid].status} at ${byWf[wid].startedAt}`);
  }
}

check().catch(console.error);
