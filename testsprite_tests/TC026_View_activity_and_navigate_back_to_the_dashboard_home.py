import asyncio
import re
from playwright import async_api
from playwright.async_api import expect

async def run_test():
    pw = None
    browser = None
    context = None

    try:
        pw = await async_api.async_playwright().start()
        browser = await pw.chromium.launch(
            headless=True,
            args=["--window-size=1280,720"],
        )
        context = await browser.new_context()
        context.set_default_timeout(15000)
        page = await context.new_page()

        await page.goto("http://localhost:3000/", wait_until="domcontentloaded", timeout=30000)
        try:
            await page.wait_for_load_state("domcontentloaded", timeout=5000)
        except Exception:
            pass

        # Click Activity nav button
        elem = page.locator("aside button.navbtn[data-view='activity']")
        await elem.click(timeout=10000)

        # Assert: activity view is visible
        await expect(page.locator("#view-activity").nth(0)).to_be_visible(timeout=15000)

        # Go back to Home
        elem = page.locator("aside button.navbtn[data-view='home']")
        await elem.click(timeout=10000)

        # Assert: home view is visible
        await expect(page.locator("#view-home").nth(0)).to_be_visible(timeout=15000)
        await asyncio.sleep(3)

    finally:
        if context:
            await context.close()
        if browser:
            await browser.close()
        if pw:
            await pw.stop()

asyncio.run(run_test())
