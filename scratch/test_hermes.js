const { execFile } = require('child_process');
const os = require('os');
const path = require('path');
const key = path.join(os.homedir(), '.ssh', 'hermes_ed25519');

const args = [
  '-i', key,
  '-o', 'BatchMode=yes',
  '-o', 'ConnectTimeout=10',
  '-o', 'StrictHostKeyChecking=accept-new',
  'hermes@104.248.37.168',
  "hermes chat -q 'What is the check-env skill in 1 sentence?' --cli -Q --max-turns 1"
];

console.log('Sending chat to Hermes VPS...');
execFile('ssh', args, { timeout: 60000 }, (err, stdout, stderr) => {
  console.log({ err: err?.message, stdout, stderr });
});
