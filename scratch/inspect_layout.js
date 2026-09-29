const fs = require('fs');
const lines = fs.readFileSync('public/index.html', 'utf8').split('\n');

console.log('=== dTab elements ===');
lines.forEach((l, i) => {
  if (l.includes('id="dTab-')) console.log(`${i+1}: ${l.trim()}`);
});

console.log('\n=== Left elements in Website OS and Design ===');
lines.forEach((l, i) => {
  if (i > 1150 && i < 2800 && (l.includes('sticky') || l.includes('fixed') || l.includes('flex-1') || l.includes('w-') && l.includes('shrink-0'))) {
    if (l.includes('class=')) {
      console.log(`${i+1}: ${l.trim().substring(0, 120)}`);
    }
  }
});
