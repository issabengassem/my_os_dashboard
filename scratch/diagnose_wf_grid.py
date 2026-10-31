import asyncio
import json
from playwright.async_api import async_playwright

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(headless=True)
        c = await b.new_context(viewport={'width': 375, 'height': 812}, is_mobile=True)
        page = await c.new_page()
        await page.goto('http://127.0.0.1:3000', wait_until='domcontentloaded')
        await page.wait_for_timeout(1000)
        await page.evaluate("show('workflows')")
        await page.wait_for_timeout(2000)
        
        info = await page.evaluate('''() => {
            const grid = document.getElementById('wfGrid');
            const card = grid ? grid.firstElementChild : null;
            if (!card) return {};
            
            // Check computed styles
            const gridCS = window.getComputedStyle(grid);
            const cardCS = window.getComputedStyle(card);
            
            // Check what child of card is pushing the width
            const childInfo = [];
            for (const child of card.querySelectorAll('*')) {
                const r = child.getBoundingClientRect();
                if (r.width > 343) {
                    childInfo.push({
                        tag: child.tagName,
                        className: child.className ? child.className.toString() : '',
                        id: child.id,
                        width: r.width,
                        scrollWidth: child.scrollWidth,
                        text: (child.innerText || '').slice(0, 40)
                    });
                }
            }
            
            return {
                gridDisplay: gridCS.display,
                gridTemplateColumns: gridCS.gridTemplateColumns,
                gridWidth: grid.clientWidth,
                cardWidth: card.clientWidth,
                cardMinWidth: cardCS.minWidth,
                childrenOver343: childInfo.slice(0, 10)
            };
        }''')
        print(json.dumps(info, ensure_ascii=True, indent=2))
        await b.close()

if __name__ == '__main__':
    asyncio.run(main())
