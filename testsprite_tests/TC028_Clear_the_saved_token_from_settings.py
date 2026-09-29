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

        # Click Settings button (icon-only, use title attribute)
        elem = page.locator("button[onclick='openSettings()']")
        await elem.wait_for(state="visible", timeout=10000)
        await elem.click(timeout=10000)

        # Assert: settings modal is visible
        await expect(page.locator("#settingsModal").nth(0)).to_be_visible(timeout=15000)

        # Click CLEAR SAVED TOKEN button
        elem = page.get_by_role("button", name="CLEAR SAVED TOKEN")
        await elem.click(timeout=10000)

        # Click CLOSE button
        elem = page.get_by_role("button", name="CLOSE")
        await elem.click(timeout=10000)
        await asyncio.sleep(0.5)

        # Assert: home view is visible (modal closed)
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
