"""Read-only live browser audit. Run: python tests/audit_dashboard.py [base URL]."""
import asyncio, json, re, sys
from pathlib import Path
from playwright.async_api import async_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:3000'
OUT = Path('artifacts/audit-live')
OUT.mkdir(parents=True, exist_ok=True)

async def main():
    results = {'tabs': [], 'errors': [], 'http_errors': [], 'failed_requests': [], 'controls': []}
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        page = await browser.new_page(viewport={'width': 1600, 'height': 1000})
        page.on('pageerror', lambda e: results['errors'].append(str(e)))
        page.on('response', lambda r: results['http_errors'].append({'status': r.status, 'url': r.url}) if r.status >= 400 else None)
        page.on('console', lambda m: results['errors'].append(m.text) if m.type == 'error' else None)
        page.on('requestfailed', lambda r: results['failed_requests'].append({'url':r.url.split('?')[0], 'reason':r.failure}))
        await page.goto(BASE, wait_until='domcontentloaded', timeout=45000)
        await page.locator('#sidebar').wait_for()
        for n, tab in enumerate(['home','websites','design','skills','memory','brain','activity','chats','cron','workflows','terminal'], 1):
            await page.locator(f'#sidebar [data-view="{tab}"]').click()
            await page.wait_for_timeout(1200)
            view = page.locator('#view-' + tab)
            visible = await view.is_visible()
            await page.screenshot(path=str(OUT / f'{n:02}-{tab}.png'), full_page=False)
            results['tabs'].append({'tab': tab, 'visible': visible})
            results['controls'].extend(await view.locator('button,a,input,select,textarea').evaluate_all('els => els.map(e => ({tag:e.tagName,id:e.id,text:(e.innerText||e.placeholder||e.title||e.getAttribute("aria-label")||"").slice(0,90),onclick:e.getAttribute("onclick"),href:e.getAttribute("href")}))'))
            print(f'{tab}: {visible}', flush=True)
        results['missing_handlers'] = await page.evaluate('''() => [...document.querySelectorAll('[onclick]')].flatMap(e => {
          const names = [...e.getAttribute('onclick').matchAll(/(?:^|[;{]\\s*)([A-Za-z_$][\\w$]*)\\(/g)].map(m=>m[1]);
          return names.filter(n => n !== 'if' && typeof window[n] !== 'function').map(n=>({id:e.id,handler:n}));
        })''')
        await browser.close()
    (OUT / 'baseline.json').write_text(json.dumps(results, indent=2), encoding='utf-8')
    print(json.dumps({k:v for k,v in results.items() if k!='controls'}, indent=2), flush=True)

asyncio.run(main())
