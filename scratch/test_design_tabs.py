import asyncio
import sys
sys.stdout.reconfigure(encoding='utf-8')
from playwright.async_api import async_playwright

async def test_tabs():
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        page = await browser.new_page(viewport={'width': 1600, 'height': 900})
        await page.goto("http://localhost:3000/", wait_until="networkidle")

        design_btn = page.locator('button[data-view="design"]')
        await design_btn.click()
        await asyncio.sleep(1)

        # 1. Click Library
        print("Testing Library sub-tab...")
        await page.locator('#designMainTabs button[data-dtab="library"]').click()
        await asyncio.sleep(1)
        await page.screenshot(path="scratch/design_tab_library.png")

        # 2. Click Insights
        print("Testing Insights sub-tab...")
        await page.locator('#designMainTabs button[data-dtab="insights"]').click()
        await asyncio.sleep(1)
        await page.screenshot(path="scratch/design_tab_insights.png")

        # 3. Click Studio
        print("Testing Studio sub-tab...")
        await page.locator('#designMainTabs button[data-dtab="studio"]').click()
        await asyncio.sleep(1)
        await page.screenshot(path="scratch/design_tab_studio.png")

        print("All sub-tabs captured successfully.")
        await browser.close()

if __name__ == '__main__':
    asyncio.run(test_tabs())
