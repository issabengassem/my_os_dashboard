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

        # Open Skills view
        elem = page.locator("aside button.navbtn[data-view='skills']")
        await elem.click(timeout=10000)

        # Assert: Skills nav button is visible
        await expect(elem.nth(0)).to_be_visible(timeout=15000)

        # Assert: skills grid has at least one card
        await page.wait_for_selector("#skillsGrid > div", timeout=15000)
        first_card = page.locator("#skillsGrid > div").first

        # Assert: first card has at least one button (RUN SKILL)
        run_btn = first_card.get_by_role("button").first
        await expect(run_btn).to_be_visible(timeout=15000)

        # Assert: first card has a second button (COPY CLI)
        copy_btn = first_card.get_by_role("button").nth(1)
        await expect(copy_btn).to_be_visible(timeout=15000)

        await asyncio.sleep(3)

    finally:
        if context:
            await context.close()
        if browser:
            await browser.close()
        if pw:
            await pw.stop()

asyncio.run(run_test())
