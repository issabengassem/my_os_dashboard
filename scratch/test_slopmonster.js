const { execFile } = require('child_process');
const path = require('path');

const scriptPath = path.join(__dirname, '..', 'lib', 'slopmonster', 'deslop.py');
const testText = "In today's fast-paced digital world, we delve into a rich tapestry to revolutionize workflows. It is not just a tool, but a complete ecosystem.";

execFile('python', [scriptPath, '--text', testText], { encoding: 'utf8' }, (err, stdout, stderr) => {
  const output = (stdout || '') + (stderr || '');
  console.log('--- SLOPMONSTER RAW OUTPUT ---');
  console.log(output);
  console.log('--- EXIT CODE ---', err ? err.code : 0);

  // Parse score
  const scoreMatch = output.match(/score\s+(\d)\/5/i);
  const score = scoreMatch ? parseInt(scoreMatch[1], 10) : 5;
  const isClean = /score 5\/5/i.test(output);

  // Parse categories & tells
  const categories = {};
  let curCategory = null;
  for (const line of output.split('\n')) {
    const catMatch = line.match(/^\s{2}([A-Za-z0-9\s-]+):/);
    if (catMatch) {
      curCategory = catMatch[1].trim();
      categories[curCategory] = [];
      continue;
    }
    const itemMatch = line.match(/^\s{4}[^\w\s]*\s*([a-zA-Z0-9\s'-]+?)\s+\((\d+)\)/);
    if (itemMatch && curCategory) {
      categories[curCategory].push({
        term: itemMatch[1].trim(),
        count: parseInt(itemMatch[2], 10)
      });
    }
  }

  console.log('Parsed Score:', score + '/5');
  console.log('Categories:', JSON.stringify(categories, null, 2));
});
