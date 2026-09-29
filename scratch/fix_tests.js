const fs = require('fs');
const path = require('path');

const dir = path.join(__dirname, '..', 'testsprite_tests');
const files = fs.readdirSync(dir).filter(f => f.startsWith('TC') && f.endsWith('.py'));

let updated = 0;
for (const file of files) {
  const filePath = path.join(dir, file);
  let content = fs.readFileSync(filePath, 'utf8');

  // Replace the Linux-specific crashing Chromium arguments
  const oldPattern = /args=\[\s*["']--window-size=1280,720["'],\s*["']--disable-dev-shm-usage["'],\s*["']--ipc=host["'],\s*["']--single-process["']\s*\]/m;
  if (oldPattern.test(content)) {
    content = content.replace(oldPattern, 'args=["--window-size=1280,720"]');
  }

  // Ensure page.goto does not hang waiting for external CDN images/fonts
  const gotoPattern = /await page\.goto\(["']http:\/\/localhost:3000\/?["']\)/g;
  if (gotoPattern.test(content)) {
    content = content.replace(gotoPattern, 'await page.goto("http://localhost:3000/", wait_until="domcontentloaded")');
  }

  fs.writeFileSync(filePath, content, 'utf8');
  updated++;
}

console.log(`Successfully patched ${updated} test files for Windows compatibility.`);
