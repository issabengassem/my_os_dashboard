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
        await page.goto("http://localhost:3000/")
        try:
            await page.wait_for_load_state("domcontentloaded", timeout=5000)
        except Exception:
            pass
        
        # Click the 'Activity' button in sidebar
        elem = page.get_by_role("button", name="∿ Activity")
        await elem.click(timeout=10000)
        
        # Verify the 'auto 3s' auto-refresh checkbox is enabled
        chk = page.get_by_role("checkbox", name="auto 3s")
        if not await chk.is_checked():
            await chk.click(timeout=10000)
        
        # Assert: Auto-refresh ('auto 3s') checkbox is checked
        await expect(chk).to_be_checked(timeout=15000)
        
        # Assert: Live activity terminal is visible
        await expect(page.locator("#terminal").nth(0)).to_be_visible(timeout=15000)
        await asyncio.sleep(2)

    finally:
        if context:
            await context.close()
        if browser:
            await browser.close()
        if pw:
            await pw.stop()

asyncio.run(run_test())