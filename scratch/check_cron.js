const { execFile } = require('child_process');
const os = require('os');
const path = require('path');
const key = path.join(os.homedir(), '.ssh', 'hermes_ed25519');
const args = ['-i', key, '-o', 'BatchMode=yes', '-o', 'ConnectTimeout=15', 'hermes@104.248.37.168', 'find ~/.hermes -maxdepth 3'];
execFile('ssh', args, (err, stdout, stderr) => {
  console.log(stdout);
});
