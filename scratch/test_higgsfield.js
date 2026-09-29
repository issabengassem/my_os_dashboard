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


const keyId = process.env.HIGGSFIELD_API_KEY_ID;
const keySecret = process.env.HIGGSFIELD_API_SECRET;

console.log('Testing Higgsfield with Key ID:', keyId ? keyId.substring(0, 8) + '...' : 'MISSING');
console.log('Key Secret:', keySecret ? keySecret.substring(0, 8) + '...' : 'MISSING');

if (!keyId || !keySecret) {
  console.error('Missing Higgsfield credentials in .env');
  process.exit(1);
}

// We test an auth check or simple request
const options = {
  hostname: 'api.higgsfield.ai',
  path: '/requests/test-auth-check-id/status',
  method: 'GET',
  headers: {
    'Authorization': `Key ${keyId}:${keySecret}`,
    'Accept': 'application/json'
  }
};

const req = https.request(options, (res) => {
  let body = '';
  res.on('data', chunk => body += chunk);
  res.on('end', () => {
    console.log('Response Status:', res.statusCode);
    console.log('Response Body:', body);
    // If status is 404 (not found request) or 200, authentication succeeded! 
    // If 401, unauthorized!
    if (res.statusCode === 401) {
      console.log('❌ Authentication failed (401 Unauthorized)');
    } else if (res.statusCode === 404 || res.statusCode === 400 || res.statusCode === 200) {
      console.log('✅ Authentication SUCCESS! Credentials are valid!');
    }
  });
});

req.on('error', (err) => {
  console.error('Request error:', err.message);
});

req.end();
