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

        # Click MEMORY.md tab
        tab = page.locator("#memTabMem")
        await tab.wait_for(state="visible", timeout=10000)
        await tab.click(timeout=10000)

        # Assert: memory section is visible
        await expect(page.locator("#view-memory").nth(0)).to_be_visible(timeout=15000)

        # Click EDIT button
        edit_btn = page.locator("#memEditBtn")
        await edit_btn.wait_for(state="visible", timeout=10000)
        await edit_btn.click(timeout=10000)

        # Fill editor with QA test content
        editor = page.locator("#memText")
        await editor.wait_for(state="visible", timeout=10000)
        current = await editor.input_value()
        new_content = current + "\n\n## QA TEST: Memory edited — verify save"
        await editor.fill(new_content)

        # Assert: textarea VALUE contains the QA marker (use input_value, not textContent)
        val = await editor.input_value()
        assert "QA TEST" in val, f"Editor should contain QA TEST, got: {val[:100]}"

        # Try to save (may fail without VPS token — that's OK)
        save_btn = page.locator("#memSaveBtn")
        await save_btn.click(timeout=10000)
        await asyncio.sleep(2)

        # Assert: memory view is still visible regardless of save outcome
        await expect(page.locator("#view-memory").nth(0)).to_be_visible(timeout=15000)
        await asyncio.sleep(2)

    finally:
        if context:
            await context.close()
        if browser:
            await browser.close()
        if pw:
            await pw.stop()

asyncio.run(run_test())
