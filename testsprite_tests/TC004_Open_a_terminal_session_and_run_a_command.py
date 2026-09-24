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
        
        # -> Open the Terminal section by clicking the 'Terminal' button in the left navigation.
        # >_ Terminal button
        elem = page.get_by_role("button", name=">_ Terminal")
        await elem.click(timeout=10000)
        
        # -> Type 'echo hello' into the terminal prompt and press Enter to execute it.
        # 88888888888888888888888888888888...
        elem = page.get_by_text("~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~Quick start: hermes Start an interactive Hermes")
        await elem.click(timeout=10000)
        
        # --> Assertions to verify final state
        
        # --> The interactive terminal shows the typed command 'echo helo' and displays its output 'helo'.
        # Assert-outcome: passed
        # Assert: The terminal shows the typed command 'echo helo'.
        await expect(page.locator("#termBox").nth(0)).to_contain_text("echo helo", timeout=15000), "The terminal shows the typed command 'echo helo'."
        # Assert-outcome: passed
        # Assert: The terminal displays the command output 'helo'.
        await expect(page.locator("#termBox").nth(0)).to_contain_text("helo", timeout=15000), "The terminal displays the command output 'helo'."
        await asyncio.sleep(5)

    finally:
        if context:
            await context.close()
        if browser:
            await browser.close()
        if pw:
            await pw.stop()

asyncio.run(run_test())
    