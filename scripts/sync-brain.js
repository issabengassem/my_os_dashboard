const path = require('path');
const { createSecondBrain } = require('../lib/second_brain');

const service = createSecondBrain({
  aiOsDir: process.env.AI_OS_DIR || 'C:/Users/INSPIRON 5410/OneDrive/Documents/ChatGPT/AI OS',
  eaDir: process.env.EA_MEMORY_DIR || 'C:/Bureau/BENGASSEM-EA',
  outputDir: path.join(__dirname, '..', 'data', 'second-brain')
});

service.rebuild().then(result => {
  console.log(JSON.stringify(result, null, 2));
  const changes = service.changes();
  console.log(JSON.stringify({ needsSync: changes.needsSync, added: changes.added.length,
    modified: changes.modified.length, removed: changes.removed.length, warnings: changes.warnings }, null, 2));
}).catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
