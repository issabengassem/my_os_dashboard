import asyncio
import sys
sys.stdout.reconfigure(encoding='utf-8')
from playwright.async_api import async_playwright

TABS = [
    ('home', 'button[data-view="home"]', '#view-home'),
    ('websites', 'button[data-view="websites"]', '#view-websites'),
    ('design', 'button[data-view="design"]', '#view-design'),
    ('skills', 'button[data-view="skills"]', '#view-skills'),
    ('memory', 'button[data-view="memory"]', '#view-memory'),
    ('brain', 'button[data-view="brain"]', '#view-brain'),
    ('activity', 'button[data-view="activity"]', '#view-activity'),
    ('chats', 'button[data-view="chats"]', '#view-chats'),
    ('cron', 'button[data-view="cron"]', '#view-cron'),
    ('workflows', 'button[data-view="workflows"]', '#view-workflows'),
    ('terminal', 'button[data-view="terminal"]', '#view-terminal'),
]

async def audit_all():
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        page = await browser.new_page(viewport={'width': 1600, 'height': 900})

        console_logs = []
        page.on("console", lambda msg: console_logs.append(f"[{msg.type}] {msg.text}"))
        page.on("pageerror", lambda err: console_logs.append(f"[PAGE_ERROR] {str(err)}"))

        await page.goto("http://localhost:3000/", wait_until="networkidle")
        await asyncio.sleep(1)

        print("=== AUDITING ALL TABS ===")
        results = {}

        for name, btn_sel, view_sel in TABS:
            btn = page.locator(btn_sel)
            if await btn.count() == 0:
                print(f"❌ Tab '{name}': Button selector '{btn_sel}' not found!")
                results[name] = 'BUTTON_NOT_FOUND'
                continue

            await btn.first.click()
            await asyncio.sleep(0.6)

            view = page.locator(view_sel)
            is_vis = await view.is_visible()
            if is_vis:
                print(f"✅ Tab '{name}': Displayed properly ({view_sel} is visible)")
                results[name] = 'OK'
            else:
                print(f"❌ Tab '{name}': View '{view_sel}' is NOT visible after click!")
                results[name] = 'VIEW_NOT_VISIBLE'

        # Filter severe errors
        severe_errors = [l for l in console_logs if '[error]' in l.lower() or '[page_error]' in l.lower()]
        print(f"\nTotal Console/Page Errors across all tabs: {len(severe_errors)}")
        for err in severe_errors:
            print("  ", err)

        print("\nTab Audit Summary:")
        for name, status in results.items():
            print(f"  - {name}: {status}")

        await browser.close()

if __name__ == '__main__':
    asyncio.run(audit_all())
