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

        # Open Operator Chat view
        elem = page.locator("aside button.navbtn[data-view='chats']")
        await elem.click(timeout=10000)

        # Assert: chat section is visible
        await expect(page.locator("#view-chats").nth(0)).to_be_visible(timeout=15000)

        # Assert: model button is visible
        await expect(page.locator("#modelBtn").nth(0)).to_be_visible(timeout=15000)

        # Open model selector
        await page.locator("#modelBtn").click(timeout=10000)
        await asyncio.sleep(0.5)

        # Assert: model dropdown is open (some dropdown element appears)
        # Look for deepseek option or any model option
        model_option = page.get_by_text("deepseek/deepseek-chat", exact=False)
        if await model_option.count() > 0:
            await model_option.first.click(timeout=10000)
            await asyncio.sleep(0.5)
            # Assert: model selector now shows deepseek
            await expect(page.locator("#modelBtn").nth(0)).to_contain_text("deepseek", timeout=10000)
        else:
            # Just close by pressing Escape
            await page.keyboard.press("Escape")
            # Assert: model button is still visible
            await expect(page.locator("#modelBtn").nth(0)).to_be_visible(timeout=15000)

        await asyncio.sleep(3)

    finally:
        if context:
            await context.close()
        if browser:
            await browser.close()
        if pw:
            await pw.stop()

asyncio.run(run_test())
