import asyncio
from playwright.async_api import async_playwright

async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        page = await browser.new_page(viewport={'width': 1400, 'height': 900})
        await page.goto('http://127.0.0.1:3000', wait_until='domcontentloaded')
        await page.wait_for_timeout(400)

        tabs = ['chats', 'workflows', 'skills', 'memory', 'cron', 'brain', 'terminal', 'activity', 'home']
        
        print('=== In-Page JS Function show(tab) Execution Latencies ===')
        for tab in tabs:
            ms = await page.evaluate(f"""() => {{
                const t0 = performance.now();
                show('{tab}');
                return performance.now() - t0;
            }}""")
            print(f"show('{tab:<12}'): {ms:6.3f} ms")

        print('\n=== User Click Event Dispatch Latency (from click event to DOM .on class) ===')
        for tab in tabs:
            res = await page.evaluate(f"""() => {{
                const btn = document.querySelector('#sidebar [data-view="{tab}"]');
                const t0 = performance.now();
                btn.click();
                const visible = document.querySelector('#view-{tab}').classList.contains('on');
                return {{ 'ms': performance.now() - t0, 'visible': visible }};
            }}""")
            print(f"click('{tab:<12}'): {res['ms']:6.3f} ms (view active: {res['visible']})")

        # Third pass: rapid cycling between tabs
        print('\n=== Rapid Cycling (3 consecutive full passes) ===')
        for cycle in range(1, 4):
            total_cycle = 0
            for tab in tabs:
                res = await page.evaluate(f"""() => {{
                    const btn = document.querySelector('#sidebar [data-view="{tab}"]');
                    const t0 = performance.now();
                    btn.click();
                    return performance.now() - t0;
                }}""")
                total_cycle += res
            print(f"Cycle {cycle}: Switched all 9 tabs in {total_cycle:.2f} ms total ({total_cycle/9:.2f} ms avg per tab)")

        await browser.close()
        print("\nAll In-Page Latency Benchmarks Completed Successfully.")

if __name__ == '__main__':
    asyncio.run(main())

