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

        # Open Terminal view
        elem = page.locator("aside button.navbtn[data-view='terminal']")
        await elem.click(timeout=10000)

        # Click CLEAR button
        elem = page.get_by_role("button", name="CLEAR")
        await elem.click(timeout=10000)

        # Click RECONNECT button
        elem = page.get_by_role("button", name="⟳ RECONNECT")
        await elem.click(timeout=10000)

        # Assert: terminal section is still visible after reconnect
        await expect(page.locator("#view-terminal").nth(0)).to_be_visible(timeout=15000)
        await expect(page.locator("#termBoxLocal").nth(0)).to_be_visible(timeout=15000)
        await asyncio.sleep(3)

    finally:
        if context:
            await context.close()
        if browser:
            await browser.close()
        if pw:
            await pw.stop()

asyncio.run(run_test())
