import json
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page(viewport={"width": 1536, "height": 800})
    page.goto("http://localhost:3001/websites")
    
    info = page.evaluate("""() => {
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
    }""")
    print(json.dumps(info, indent=2))
    browser.close()
