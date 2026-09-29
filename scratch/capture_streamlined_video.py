import asyncio
from playwright.async_api import async_playwright

async def run():
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        context = await browser.new_context(viewport={'width': 1400, 'height': 900})
        page = await context.new_page()

        await page.goto("http://localhost:3000/design")
        await page.wait_for_selector("#dTab-create", timeout=10000)
        await page.wait_for_timeout(1000)

        # Switch to Video mode
        await page.click("#dModeVideo")
        await page.wait_for_timeout(500)

        await page.screenshot(path="scratch/streamlined_video_mode.png")
        print("Captured streamlined_video_mode.png successfully!")
        await browser.close()

if __name__ == "__main__":
    asyncio.run(run())
