import asyncio
import sys
sys.stdout.reconfigure(encoding='utf-8')
from playwright.async_api import async_playwright

async def test_website_os():
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        page = await browser.new_page(viewport={'width': 1600, 'height': 900})
        await page.goto("http://localhost:3000/", wait_until="networkidle")

        # Navigate to Website OS
        await page.locator('button[data-view="websites"]').click()
        await asyncio.sleep(1)

        # Select Tuiglo Store
        await page.locator('#wSiteSelect').select_option('tuiglo-store')
        await asyncio.sleep(2)

        # 1. Switch to Desktop device viewport
        print("Testing Desktop viewport...")
        await page.locator('#btnDeviceDesktop').click()
        await asyncio.sleep(1)
        await page.screenshot(path="scratch/website_os_desktop.png")

        # 2. Test Copy tab & sub-tabs
        print("Testing Copy tab...")
        await page.locator('button[data-wtab="copy"]').click()
        await asyncio.sleep(0.5)

        # Click Products sub-tab
        print("Testing Products sub-tab in Copy...")
        await page.locator('#subtabBtn-products').click()
        await asyncio.sleep(1)
        products_count = await page.locator('#wProductsList .product-mgmt-card, #wProductsList > div').count()
        print(f"Products in management list: {products_count}")
        await page.screenshot(path="scratch/website_os_copy_products.png")

        # Click Slop sub-tab
        print("Testing Slop Scan sub-tab...")
        await page.locator('#subtabBtn-slop').click()
        await asyncio.sleep(2)
        score_text = await page.locator('#wSlopScoreText').inner_text()
        print(f"Slop Scan Humanity Score: {score_text}")
        await page.screenshot(path="scratch/website_os_copy_slop.png")

        # 3. Test Graphics tab
        print("Testing Graphics tab...")
        await page.locator('button[data-wtab="graphics"]').click()
        await asyncio.sleep(1)
        await page.screenshot(path="scratch/website_os_graphics.png")

        # 4. Test Design tab
        print("Testing Design tab...")
        await page.locator('button[data-wtab="design"]').click()
        await asyncio.sleep(1)
        await page.screenshot(path="scratch/website_os_design.png")

        # 5. Test Website manager tab
        print("Testing Website list tab...")
        await page.locator('button[data-wtab="website"]').click()
        await asyncio.sleep(1)
        await page.screenshot(path="scratch/website_os_sites.png")

        print("Website OS full feature audit completed successfully.")
        await browser.close()

if __name__ == '__main__':
    asyncio.run(test_website_os())
