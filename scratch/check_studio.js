const fs = require('fs');
const content = fs.readFileSync('public/index.html', 'utf8');

console.log('initStudioWorkspace exists:', content.includes('initStudioWorkspace'));
const idx = content.indexOf('initStudioWorkspace');
if (idx !== -1) {
  console.log(content.substring(idx - 100, idx + 400));
}

console.log('\nChecking dTab-studio in HTML:');
const dTabStudioIdx = content.indexOf('id="dTab-studio"');
if (dTabStudioIdx !== -1) {
  console.log(content.substring(dTabStudioIdx, dTabStudioIdx + 300));
}
