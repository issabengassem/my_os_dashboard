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

        # Open Workflows view
        elem = page.locator("aside button.navbtn[data-view='workflows']")
        await elem.click(timeout=10000)

        # Assert: workflows section is visible
        await expect(page.locator("#view-workflows").nth(0)).to_be_visible(timeout=15000)

        # Wait for wfGrid to populate
        await page.wait_for_selector("#wfGrid > div", timeout=15000)

        # Get first workflow card
        first_card = page.locator("#wfGrid > div").first
        await expect(first_card).to_be_visible(timeout=15000)

        # Try clicking the activation toggle button (2nd button in card)
        buttons = first_card.get_by_role("button")
        btn_count = await buttons.count()
        if btn_count >= 2:
            toggle_btn = buttons.nth(1)
            btn_text = await toggle_btn.inner_text()
            await toggle_btn.click(timeout=10000)
            # If a confirmation modal appears, click the first confirm button
            await asyncio.sleep(0.5)
            confirm_btn = page.get_by_role("button", name="Deactivate")
            if await confirm_btn.count() > 0:
                await confirm_btn.click(timeout=5000)
            confirm_btn2 = page.get_by_role("button", name="Activate")
            if await confirm_btn2.count() > 0:
                await confirm_btn2.click(timeout=5000)

        # Assert: workflow grid is still visible
        await expect(page.locator("#wfGrid").nth(0)).to_be_visible(timeout=15000)
        await asyncio.sleep(3)

    finally:
        if context:
            await context.close()
        if browser:
            await browser.close()
        if pw:
            await pw.stop()

asyncio.run(run_test())
