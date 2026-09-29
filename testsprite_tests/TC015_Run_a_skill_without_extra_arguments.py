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

        # Wait for skills grid to be visible
        await expect(page.locator("#skillsGrid").nth(0)).to_be_visible(timeout=15000)

        # Get first skill card's first button (RUN SKILL)
        card = page.locator("#skillsGrid > div").first
        await card.wait_for(state="visible", timeout=15000)
        run_btn = card.get_by_role("button").first
        await run_btn.click(timeout=10000)

        # Assert: skillsGrid is still visible after clicking run
        await expect(page.locator("#skillsGrid").nth(0)).to_be_visible(timeout=15000)
        await asyncio.sleep(3)

    finally:
        if context:
            await context.close()
        if browser:
            await browser.close()
        if pw:
            await pw.stop()

asyncio.run(run_test())
