import asyncio
import json
from pathlib import Path
from playwright.async_api import async_playwright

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

INSPECT_SCRIPT = '''(viewName) => {
    const viewEl = document.getElementById('view-' + viewName);
    if (!viewEl) return { error: 'not found' };
    
    const docWidth = document.documentElement.clientWidth;
    const issues = [];
    
    // Check document horizontal scroll
    const docScrollWidth = document.documentElement.scrollWidth;
    const bodyScrollWidth = document.body.scrollWidth;
    
    // Find all elements inside view
    const els = viewEl.querySelectorAll('*');
    for (const el of els) {
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) continue;
        
        // If right edge > docWidth
        if (rect.right > docWidth + 1) {
            // Check if inside an intentional horizontal scroll container
            let p = el.parentElement;
            let insideScroll = false;
            while (p && p !== viewEl && p !== document.body) {
                const style = window.getComputedStyle(p);
                if (['auto', 'scroll'].includes(style.overflowX)) {
                    insideScroll = true;
                    break;
                }
                p = p.parentElement;
            }
            if (!insideScroll) {
                issues.push({
                    type: 'overflow_right',
                    tag: el.tagName,
                    id: el.id,
                    className: (el.className || '').toString().slice(0, 80),
                    rect: { left: Math.round(rect.left), right: Math.round(rect.right), width: Math.round(rect.width) },
                    text: (el.innerText || el.placeholder || '').slice(0, 50).trim()
                });
            }
        }
        
        // Check if scrollWidth > clientWidth on elements that don't allow overflow
        const cs = window.getComputedStyle(el);
        if (el.scrollWidth > el.clientWidth + 2 && !['auto', 'scroll'].includes(cs.overflowX) && cs.overflowX !== 'hidden') {
            if (cs.display !== 'inline' && el.children.length > 0) {
                issues.push({
                    type: 'internal_overflow',
                    tag: el.tagName,
                    id: el.id,
                    className: (el.className || '').toString().slice(0, 80),
                    scrollWidth: el.scrollWidth,
                    clientWidth: el.clientWidth,
                    text: (el.innerText || '').slice(0, 50).trim()
                });
            }
        }
    }
    
    return {
        view: viewName,
        docWidth,
        docScrollWidth,
        bodyScrollWidth,
        hasHScroll: docScrollWidth > docWidth,
        issuesCount: issues.length,
        issues: issues.slice(0, 50)
    };
}'''

async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        context = await browser.new_context(viewport={'width': 375, 'height': 812}, is_mobile=True)
        page = await context.new_page()
        await page.goto('http://127.0.0.1:3000', wait_until='domcontentloaded', timeout=30000)
        await page.wait_for_timeout(2000)
        
        results = {}
        for v in VIEWS:
            await page.evaluate('''viewName => {
                if (typeof showView === 'function') {
                    showView(viewName);
                } else {
                    const el = document.querySelector(`[data-view="${viewName}"]`);
                    if (el) el.click();
                }
            }''', v)
            await page.wait_for_timeout(1000)
            res = await page.evaluate(INSPECT_SCRIPT, v)
            results[v] = res
            print(f"=== View: {v} | docScrollWidth: {res.get('docScrollWidth')} (Window: {res.get('docWidth')}), issues: {res.get('issuesCount')}")
        
        Path("scratch/overflow_issues.json").write_text(json.dumps(results, indent=2, ensure_ascii=False), encoding="utf-8")
        await browser.close()
        print("Inspection completed and saved to scratch/overflow_issues.json")

if __name__ == "__main__":
    asyncio.run(main())
