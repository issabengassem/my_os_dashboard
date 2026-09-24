const fs = require('fs');
const code = fs.readFileSync('public/vendor/xterm/xterm.js', 'utf8');
console.log(code.substring(42500, 43700));
