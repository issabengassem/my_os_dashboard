const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..', 'testsprite_tests');

const files = fs.readdirSync(dir).filter(f => f.endsWith('.py'));
let fixedCount = 0;

for (const file of files) {
  const fp = path.join(dir, file);
  let content = fs.readFileSync(fp, 'utf8');
  
  // Replace all bare navbtn[data-view=...] with aside-scoped version
  const views = ['home', 'websites', 'design', 'skills', 'memory', 'brain', 'activity', 'chats', 'cron', 'workflows', 'terminal'];
  let changed = false;
  for (const view of views) {
    const bare = `button.navbtn[data-view='${view}']`;
    const scoped = `aside button.navbtn[data-view='${view}']`;
    if (content.includes(bare)) {
      content = content.split(bare).join(scoped);
      changed = true;
    }
  }
  
  if (changed) {
    fs.writeFileSync(fp, content, 'utf8');
    console.log('Scoped: ' + file);
    fixedCount++;
  }
}

console.log(`\nDone. ${fixedCount} files updated.`);
