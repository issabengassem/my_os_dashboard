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
        
        # -> Click the 'Skills' button in the left sidebar to open the Skills section.
        # ✦ Skills button
        elem = page.get_by_role("button", name="✦ Skills")
        await elem.click(timeout=10000)
        
        # -> Click the '⚡ RUN SKILL' button for the 'check-env' skill to start the skill run with no additional prompt arguments.
        # ⚡ RUN SKILL button
        elem = page.locator("#skillsGrid div").filter(has_text="/check-env LOCALcheck-").get_by_role("button").first
        await elem.click(timeout=10000)
        
        # --> Assertions to verify final state
        
        # --> The skill run produced a visible completed output area showing the run result.
        # Assert-outcome: passed
        # Assert: The skill's UI shows the run output text 'Unknown command: /check-env'.
        await expect(page.locator("#skillsGrid").nth(0)).to_contain_text("Unknown command: /check-env", timeout=15000), "The skill's UI shows the run output text 'Unknown command: /check-env'."
        await asyncio.sleep(5)

    finally:
        if context:
            await context.close()
        if browser:
            await browser.close()
        if pw:
            await pw.stop()

asyncio.run(run_test())
    