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

        # Open Memory view
        elem = page.locator("aside button.navbtn[data-view='memory']")
        await elem.click(timeout=10000)

        # Click USER.md tab
        elem = page.locator("#memTabUser")
        await elem.wait_for(state="visible", timeout=10000)
        await elem.click(timeout=10000)

        # Click EDIT button
        edit_btn = page.locator("#memEditBtn")
        await edit_btn.wait_for(state="visible", timeout=10000)
        await edit_btn.click(timeout=10000)

        # Fill temporary edit
        textarea = page.locator("#memText")
        await textarea.wait_for(state="visible", timeout=10000)
        await textarea.fill("User's name is Issa. (temporary edit — will cancel)")

        # Click CANCEL
        cancel_btn = page.get_by_role("button", name="✕ CANCEL")
        await cancel_btn.click(timeout=10000)
        await asyncio.sleep(0.5)

        # Assert: USER.md tab is visible
        await expect(page.locator("#memTabUser").nth(0)).to_have_text("USER.md", timeout=15000)

        # Assert: EDIT button is back (cancel worked)
        await expect(page.locator("#memEditBtn").nth(0)).to_have_text("✏️ EDIT", timeout=15000)
        await asyncio.sleep(3)

    finally:
        if context:
            await context.close()
        if browser:
            await browser.close()
        if pw:
            await pw.stop()

asyncio.run(run_test())
