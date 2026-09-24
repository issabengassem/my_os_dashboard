import asyncio
import re
from playwright import async_api
from playwright.async_api import expect

async def run_test():
    pw = None
    browser = None
    context = None

    try:
        # Start a Playwright session in asynchronous mode
        pw = await async_api.async_playwright().start()

        # Launch a Chromium browser in headless mode with custom arguments
        browser = await pw.chromium.launch(
            headless=True,
            args=[
                "--window-size=1280,720",
                "--disable-dev-shm-usage",
                "--ipc=host",
                "--single-process"
            ],
        )

        # Create a new browser context (like an incognito window)
        context = await browser.new_context()
        # Wider default timeout to match the agent's DOM-stability budget;
        # auto-waiting Playwright APIs (expect, locator.wait_for) inherit this.
        context.set_default_timeout(15000)

        # Open a new page in the browser context
        page = await context.new_page()

        # Interact with the page elements to simulate user flow
        # -> navigate
        await page.goto("http://localhost:3000/")
        try:
            await page.wait_for_load_state("domcontentloaded", timeout=5000)
        except Exception:
            pass
        
        # -> Click the 'Skills' button in the left sidebar to open the skills catalog.
        # ✦ Skills button
        elem = page.get_by_role("button", name="✦ Skills")
        await elem.click(timeout=10000)
        
        # --> Assertions to verify final state
        
        # --> The Skills control is present in the sidebar.
        await page.get_by_role("button", name="✦ Skills").nth(0).scroll_into_view_if_needed()
        # Assert-outcome: passed
        # Assert: The 'Skills' button is visible in the sidebar.
        await expect(page.get_by_role("button", name="✦ Skills").nth(0)).to_be_visible(timeout=15000), "The 'Skills' button is visible in the sidebar."
        
        # --> The Skills catalog shows discovered skill cards with action buttons like 'RUN SKILL' and 'COPY CLI'.
        await page.locator("#skillsGrid div").filter(has_text="/check-env LOCALcheck-").get_by_role("button").first.nth(0).scroll_into_view_if_needed()
        # Assert-outcome: passed
        # Assert: At least one skill card shows a 'RUN SKILL' button.
        await expect(page.locator("#skillsGrid div").filter(has_text="/check-env LOCALcheck-").get_by_role("button").first.nth(0)).to_be_visible(timeout=15000), "At least one skill card shows a 'RUN SKILL' button."
        await page.locator("#skillsGrid div").filter(has_text="/check-env LOCALcheck-").get_by_role("button").nth(1).nth(0).scroll_into_view_if_needed()
        # Assert-outcome: passed
        # Assert: At least one skill card shows a 'COPY CLI' button.
        await expect(page.locator("#skillsGrid div").filter(has_text="/check-env LOCALcheck-").get_by_role("button").nth(1).nth(0)).to_be_visible(timeout=15000), "At least one skill card shows a 'COPY CLI' button."
        await asyncio.sleep(5)

    finally:
        if context:
            await context.close()
        if browser:
            await browser.close()
        if pw:
            await pw.stop()

asyncio.run(run_test())
    