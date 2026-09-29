const fs = require('fs');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1536, height: 800 } });
  await page.goto('http://localhost:3001/websites');

  const info = await page.evaluate(() => {
    const el = document.getElementById('wCanvasStage') || document.getElementById('wInspectorPanel');
    const parents = [];
    let curr = el;
    while (curr) {
      const cs = window.getComputedStyle(curr);
      parents.push({
        tag: curr.tagName,
        id: curr.id,
        className: curr.className,
        overflow: cs.overflow,
        overflowX: cs.overflowX,
        overflowY: cs.overflowY,
        position: cs.position,
        height: cs.height,
        transform: cs.transform
      });
      curr = curr.parentElement;
    }
    return parents;
  });

  console.log(JSON.stringify(info, null, 2));
  await browser.close();
})();
