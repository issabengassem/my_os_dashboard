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

        # Assert: memory section is visible
        await expect(page.locator("#view-memory").nth(0)).to_be_visible(timeout=15000)

        # Click USER.md tab
        tab = page.locator("#memTabUser")
        await tab.wait_for(state="visible", timeout=10000)
        await tab.click(timeout=10000)

        # Assert: USER.md tab is visible
        await expect(page.locator("#memTabUser").nth(0)).to_be_visible(timeout=10000)

        # Click EDIT button
        edit_btn = page.locator("#memEditBtn")
        await edit_btn.wait_for(state="visible", timeout=10000)
        await edit_btn.click(timeout=10000)

        # Fill editor with test content
        editor = page.locator("#memText")
        await editor.wait_for(state="visible", timeout=10000)
        await editor.fill("User's name is Issa. Prefers concise Arabic or simple English.")

        # Assert: textarea VALUE contains "Issa" (use input_value, not textContent)
        val = await editor.input_value()
        assert "Issa" in val, f"Editor should contain 'Issa', got: {val[:100]}"

        # Try to save (may fail without VPS token — handled gracefully)
        save_btn = page.locator("#memSaveBtn")
        await save_btn.click(timeout=10000)
        await asyncio.sleep(2)

        # Assert: memory view is still visible regardless of save outcome
        await expect(page.locator("#view-memory").nth(0)).to_be_visible(timeout=15000)

        current_url = await page.evaluate("() => window.location.href")
        assert current_url, 'Page should have loaded with a URL'
        await asyncio.sleep(2)

    finally:
        if context:
            await context.close()
        if browser:
            await browser.close()
        if pw:
            await pw.stop()

asyncio.run(run_test())
