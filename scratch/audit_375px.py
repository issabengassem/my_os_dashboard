import asyncio
import json
from pathlib import Path
from playwright.async_api import async_playwright

OUT = Path("artifacts/mobile-375")
OUT.mkdir(parents=True, exist_ok=True)

VIEWS = [
    'home',
    'websites',
    'design',
    'skills',
    'memory',
    'brain',
    'activity',
    'agent',
    'chats',
    'cron',
    'workflows',
    'terminal'
]

async def check_overflow_elements(page):
    return await page.evaluate('''() => {
        const docWidth = document.documentElement.clientWidth;
        const overflowing = [];
        const all = document.querySelectorAll('*');
        for (const el of all) {
            // Check if element extends beyond viewport width
            const rect = el.getBoundingClientRect();
            // Ignore hidden elements
            if (rect.width === 0 || rect.height === 0 || window.getComputedStyle(el).display === 'none') continue;
            
            // Check if el is off-screen horizontally
            if (rect.right > docWidth + 1 || rect.left < -1) {
                // If the element has overflow hidden or is inside a scroll container, skip
                let parent = el.parentElement;
                let isInsideClipped = false;
                while (parent && parent !== document.body) {
                    const style = window.getComputedStyle(parent);
                    if (['auto', 'scroll', 'hidden', 'clip'].includes(style.overflowX)) {
                        isInsideClipped = true;
                        break;
                    }
                    parent = parent.parentElement;
                }
                if (!isInsideClipped) {
                    overflowing.push({
                        tag: el.tagName,
                        id: el.id,
                        className: el.className ? el.className.toString().slice(0, 100) : '',
                        text: (el.innerText || '').slice(0, 40).trim(),
                        rect: { left: Math.round(rect.left), right: Math.round(rect.right), width: Math.round(rect.width) }
                    });
                }
            }
        }
        return {
            windowWidth: window.innerWidth,
            docScrollWidth: document.documentElement.scrollWidth,
            bodyScrollWidth: document.body.scrollWidth,
            hasDocHScroll: document.documentElement.scrollWidth > window.innerWidth,
            overflowingElements: overflowing.slice(0, 20)
        };
    }''')

async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        # 375x812 (iPhone 13 mini / standard 375px mobile viewport)
        context = await browser.new_context(viewport={'width': 375, 'height': 812}, is_mobile=True)
        page = await context.new_page()
        
        print("Navigating to http://127.0.0.1:3000 ...")
        await page.goto('http://127.0.0.1:3000', wait_until='domcontentloaded', timeout=30000)
        await page.wait_for_timeout(2000)
        
        # Test mobile sidebar toggle
        print("Testing mobile sidebar...")
        menu_btn = page.locator('#menuBtn')
        if await menu_btn.is_visible():
            await menu_btn.click()
            await page.wait_for_timeout(500)
            await page.screenshot(path=str(OUT / "00-sidebar-open.png"))
            sidebar_status = await check_overflow_elements(page)
            print("Sidebar open overflow:", sidebar_status['hasDocHScroll'], len(sidebar_status['overflowingElements']))
            # Close it
            close_btn = page.locator('#sidebarCloseBtn')
            if await close_btn.is_visible():
                await close_btn.click()
                await page.wait_for_timeout(500)
            else:
                backdrop = page.locator('#sidebarBackdrop')
                await backdrop.click()
                await page.wait_for_timeout(500)
        
        report = {}
        for n, view_name in enumerate(VIEWS, 1):
            print(f"Testing view: {view_name}...")
            # Switch to view via javascript or clicking nav
            await page.evaluate(f'''() => {{
                if (typeof showView === 'function') {{
                    showView('{view_name}');
                }} else {{
                    const el = document.querySelector(`[data-view="{view_name}"]`);
                    if (el) el.click();
                }}
            }}''')
            await page.wait_for_timeout(1000)
            
            # Check overflow
            info = await check_overflow_elements(page)
            report[view_name] = info
            print(f"  [{view_name}] Doc scrollWidth: {info['docScrollWidth']} (Window: {info['windowWidth']}), Overflow count: {len(info['overflowingElements'])}")
            if info['hasDocHScroll']:
                print(f"  --> HAS HORIZONTAL SCROLL! Elements: {info['overflowingElements'][:3]}")
                
            # Take screenshot of top
            await page.screenshot(path=str(OUT / f"{n:02}-{view_name}-top.png"), full_page=False)
            
            # Scroll down and take another screenshot to inspect body
            await page.evaluate("window.scrollTo(0, 500)")
            await page.wait_for_timeout(300)
            await page.screenshot(path=str(OUT / f"{n:02}-{view_name}-scrolled.png"), full_page=False)
            await page.evaluate("window.scrollTo(0, 0)")
            
        # Test Modals
        modals = ['settingsModal', 'skillDocsModal', 'confirmModal', 'logModal', 'wNewSiteModal', 'wAssetModal', 'wfPayloadModal', 'wfTriggerModal']
        for m in modals:
            has_modal = await page.evaluate(f"() => !!document.getElementById('{m}')")
            if has_modal:
                print(f"Testing modal {m}...")
                await page.evaluate(f'''() => {{
                    const el = document.getElementById('{m}');
                    el.classList.remove('hidden');
                    el.style.display = 'flex';
                }}''')
                await page.wait_for_timeout(500)
                info = await check_overflow_elements(page)
                await page.screenshot(path=str(OUT / f"modal-{m}.png"), full_page=False)
                await page.evaluate(f'''() => {{
                    const el = document.getElementById('{m}');
                    el.classList.add('hidden');
                    el.style.display = 'none';
                }}''')
                report[f"modal_{m}"] = info

        (OUT / "report.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
        await browser.close()
        print("Finished audit!")

if __name__ == "__main__":
    asyncio.run(main())
