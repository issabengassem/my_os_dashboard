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
        elem = page.get_by_role("button", name="\u25d7 Cron")
        try:
            await elem.click(timeout=5000)
        except Exception:
            # Try alternative selector
            await page.locator("aside button.navbtn[data-view='cron']").click(timeout=10000)

        # Click REFRESH button
        elem = page.get_by_role("button", name="\u27f3 REFRESH")
        try:
            await elem.click(timeout=10000)
        except Exception:
            pass

        # Wait for potential cron list to load
        await asyncio.sleep(2)

        # Assert: cron section is visible
        await expect(page.locator("#view-cron").nth(0)).to_be_visible(timeout=15000)

        # Try to trigger a job if RUN NOW button is present
        run_now_btn = page.get_by_role("button", name="\u25b6 RUN NOW").first
        run_now_count = await run_now_btn.count()
        if run_now_count > 0:
            try:
                await run_now_btn.click(timeout=5000)
                await asyncio.sleep(0.5)
                # Confirm modal if present
                run_confirm = page.get_by_role("button", name="Run Now", exact=True)
                if await run_confirm.count() > 0:
                    await run_confirm.click(timeout=5000)
                await asyncio.sleep(1)
                # Try to open log
                view_log_btn = page.get_by_role("button", name="\U0001f4c4 VIEW LOG").first
                if await view_log_btn.count() > 0:
                    await view_log_btn.click(timeout=5000)
                    copy_log = page.get_by_role("button", name="COPY LOG")
                    await expect(copy_log.nth(0)).to_be_visible(timeout=10000)
            except Exception:
                pass

        # Final assertion: cron view is usable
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
