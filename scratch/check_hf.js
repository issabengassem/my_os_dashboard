const fs = require('fs');
const https = require('https');
const path = require('path');

const env = fs.readFileSync(path.join(__dirname, '..', '.env'), 'utf8');
const idMatch = env.match(/^HIGGSFIELD_API_KEY_ID\s*=\s*(.*)$/m);
const secMatch = env.match(/^HIGGSFIELD_API_SECRET\s*=\s*(.*)$/m);

const id = idMatch ? idMatch[1].replace(/["']/g, '').trim() : '';
const secret = secMatch ? secMatch[1].replace(/["']/g, '').trim() : '';

console.log('Using ID:', id);
console.log('Using Secret prefix:', secret.substring(0, 10));

const reqId = '34263c91-d542-45e3-a443-06771f0b0c0e';

https.get('https://api.higgsfield.ai/requests/' + reqId + '/status', {
  headers: {
    'Authorization': 'Key ' + id + ':' + secret,
    'Accept': 'application/json'
  }
}, res => {
  let b = '';
  res.on('data', c => b += c);
  res.on('end', () => console.log('Status code:', res.statusCode, '\nBody:', b));
});
