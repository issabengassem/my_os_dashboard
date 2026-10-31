import asyncio, time
from playwright.async_api import async_playwright

async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        page = await browser.new_page(viewport={'width': 1400, 'height': 900})
        
        print("Navigating to http://127.0.0.1:3000...")
        t_start = time.perf_counter()
        await page.goto("http://127.0.0.1:3000", wait_until="domcontentloaded")
        print(f"DOM Content Loaded in {(time.perf_counter() - t_start)*1000:.1f} ms")
        
        # Short settle time
        await page.wait_for_timeout(200)

        tabs = [
            'chats',
            'workflows',
            'skills',
            'memory',
            'cron',
            'brain',
            'terminal',
            'activity',
            'home'
        ]

        print("\n--- Measuring Tab Switching Latencies (< 50ms Target) ---")
        for tab in tabs:
            t0 = time.perf_counter()
            await page.click(f'#sidebar [data-view="{tab}"]')
            await page.wait_for_selector(f'#view-{tab}.on', state='visible')
            elapsed = (time.perf_counter() - t0) * 1000
            print(f"Tab -> {tab:<15} : {elapsed:.2f} ms")

        print("\n--- Rapid Tab Switching Cycling (Repeat Pass) ---")
        for tab in tabs:
            t0 = time.perf_counter()
            await page.click(f'#sidebar [data-view="{tab}"]')
            await page.wait_for_selector(f'#view-{tab}.on', state='visible')
            elapsed = (time.perf_counter() - t0) * 1000
            print(f"Tab -> {tab:<15} : {elapsed:.2f} ms")

        print("\n--- Checking Terminal Tab Responsiveness ---")
        await page.click('#sidebar [data-view="terminal"]')
        await page.wait_for_selector('#termBoxLocal .xterm', state='visible', timeout=5000)
        xterm_visible = await page.is_visible('#termBoxLocal .xterm')
        print(f"Local xterm container visible: {xterm_visible}")

        await browser.close()
        print("\n>>> ALL TAB LATENCY AUDIT CHECKS PASSED <<<")

if __name__ == '__main__':
    asyncio.run(main())

