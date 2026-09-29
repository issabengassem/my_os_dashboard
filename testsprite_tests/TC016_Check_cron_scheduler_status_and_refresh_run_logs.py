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

        # Open Cron view
        elem = page.locator("aside button.navbtn[data-view='cron']")
        await elem.click(timeout=10000)

        # Assert: cron section is visible
        await expect(page.locator("#view-cron").nth(0)).to_be_visible(timeout=15000)

        # Click REFRESH button
        elem = page.get_by_role("button", name="⟳ REFRESH")
        await elem.click(timeout=10000)

        # Try to view a log if button exists, else just verify section
        view_log_btn = page.get_by_role("button", name="📄 VIEW LOG").first
        count = await view_log_btn.count()
        if count > 0:
            await view_log_btn.click(timeout=10000)
            # Assert: log modal is open (CLOSE button present)
            close_btn = page.get_by_role("button", name="CLOSE")
            await expect(close_btn.nth(0)).to_be_visible(timeout=15000)
        else:
            # Just assert cron section is still visible
            await expect(page.locator("#view-cron").nth(0)).to_be_visible(timeout=15000)

        await asyncio.sleep(3)

    finally:
        if context:
            await context.close()
        if browser:
            await browser.close()
        if pw:
            await pw.stop()

asyncio.run(run_test())
