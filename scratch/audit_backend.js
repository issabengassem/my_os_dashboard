const fs = require('fs');
const http = require('http');

const content = fs.readFileSync('server.js', 'utf8');
const routes = [];
const regex = /app\.(get|post|put|delete|patch)\(\s*['"]([^'"]+)['"]/g;
let m;
while ((m = regex.exec(content)) !== null) {
  routes.push({ method: m[1].toUpperCase(), path: m[2] });
}

console.log(`Found ${routes.length} backend routes in server.js`);

// Also extract frontend api calls from public/index.html
const html = fs.readFileSync('public/index.html', 'utf8');
const frontendCalls = [];
const apiRegex = /api\(\s*['"`]([^'"`]+)['"`]/g;
while ((m = apiRegex.exec(html)) !== null) {
  frontendCalls.push(m[1]);
}
console.log(`Found ${frontendCalls.length} frontend api(...) calls in public/index.html`);

// Function to test an endpoint
function testEndpoint(method, path, body = null) {
  return new Promise((resolve) => {
    const req = http.request({
      hostname: '127.0.0.1',
      port: 3000,
      path,
      method,
      headers: {
        'Content-Type': 'application/json'
      }
    }, res => {
      let d = '';
      res.on('data', c => d += c);
      res.on('end', () => {
        let parsed = null;
        try { parsed = JSON.parse(d); } catch (e) { }
        resolve({
          path,
          method,
          status: res.statusCode,
          ok: res.statusCode >= 200 && res.statusCode < 400,
          contentType: res.headers['content-type'],
          preview: d.slice(0, 150),
          isJson: !!parsed
        });
      });
    });
    req.on('error', e => resolve({ path, method, status: 'ERROR', error: e.message }));
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

async function run() {
  console.log('\n--- BACKEND ROUTES DEFINED IN server.js ---');
  for (const r of routes) {
    console.log(`${r.method.padEnd(6)} ${r.path}`);
  }

  console.log('\n--- UNIQUE FRONTEND API CALLS ---');
  const uniqueFrontendCalls = [...new Set(frontendCalls)];
  for (const call of uniqueFrontendCalls) {
    console.log(call);
  }

  console.log('\n--- TESTING GET ENDPOINTS ON http://127.0.0.1:3000 ---');
  const getRoutes = routes.filter(r => r.method === 'GET' && !r.path.includes(':') && r.path !== '*');
  for (const r of getRoutes) {
    const res = await testEndpoint('GET', r.path);
    console.log(`[${res.status}] ${r.path} - ${res.ok ? 'PASS' : 'FAIL'} (${res.preview.replace(/\n/g, ' ')})`);
  }

  // Also test parameterized GET routes with mock IDs
  const paramRoutes = [
    '/api/chat/test_sess_1',
    '/api/second-brain/notes/test',
    '/api/second-brain/node/test'
  ];
  for (const p of paramRoutes) {
    const res = await testEndpoint('GET', p);
    console.log(`[${res.status}] ${p} (${res.preview.replace(/\n/g, ' ')})`);
  }
}

run();
