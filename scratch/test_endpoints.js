const https = require('https');
const fs = require('fs');
const env = fs.readFileSync('.env', 'utf8');
const key = env.match(/N8N_API_KEY="([^"]+)"/)[1];

function testEndpoint(method, path, body) {
  return new Promise((resolve) => {
    const req = https.request({
      hostname: 'n8n.reservecut.me',
      path,
      method,
      headers: {
        'X-N8N-API-KEY': key,
        'Content-Type': 'application/json'
      }
    }, res => {
      let d = '';
      res.on('data', c => d += c);
      res.on('end', () => resolve({ status: res.statusCode, body: d.slice(0, 250) }));
    });
    req.on('error', e => resolve({ error: e.message }));
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

async function run() {
  console.log('GET /api/v1/workflows/1:', await testEndpoint('GET', '/api/v1/workflows/1'));
  console.log('POST /api/v1/executions:', await testEndpoint('POST', '/api/v1/executions', { workflowId: '1' }));
  console.log('POST /api/v1/workflows/1/execute:', await testEndpoint('POST', '/api/v1/workflows/1/execute'));
  console.log('POST /api/v1/workflows/1/run:', await testEndpoint('POST', '/api/v1/workflows/1/run'));
}
run();
