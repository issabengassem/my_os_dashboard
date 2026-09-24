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
        
        # -> Click the 'Terminal' button in the left sidebar to open the Terminal section.
        # >_ Terminal button
        elem = page.get_by_role("button", name=">_ Terminal")
        await elem.click(timeout=10000)
        
        # -> Click the 'CLEAR' button to clear the terminal display, then click the '⟳ RECONNECT' button to reconnect the session.
        # CLEAR button
        elem = page.get_by_role("button", name="CLEAR")
        await elem.click(timeout=10000)
        
        # -> Click the 'CLEAR' button to clear the terminal display, then click the '⟳ RECONNECT' button to reconnect the session.
        # ⟳ RECONNECT button
        elem = page.get_by_role("button", name="⟳ RECONNECT")
        await elem.click(timeout=10000)
        
        # -> Click the 'CLEAR' button to clear the terminal display, then click the '⟳ RECONNECT' button and run a simple command at the terminal prompt to verify it accepts new commands.
        # CLEAR button
        elem = page.get_by_role("button", name="CLEAR")
        await elem.click(timeout=10000)
        
        # -> Click the 'CLEAR' button to clear the terminal display, then click the '⟳ RECONNECT' button and run a simple command at the terminal prompt to verify it accepts new commands.
        # ⟳ RECONNECT button
        elem = page.get_by_role("button", name="⟳ RECONNECT")
        await elem.click(timeout=10000)
        
        # -> Click the 'CLEAR' button to clear the terminal display, then click the '⟳ RECONNECT' button and run a simple command at the terminal prompt to verify it accepts new commands.
        # 55555555555555555555555555555555...
        elem = page.get_by_text("~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~hermes@agents-s-1vcpu-2gb-fra1:~$ Last login:")
        await elem.click(timeout=10000)
        
        # --> Assertions to verify final state
        
        # --> Terminal accepted a command after reconnecting and displayed the output 'terminal-ok'.
        # Assert-outcome: passed
        # Assert: Verifies the terminal shows the output 'terminal-ok'.
        await expect(page.locator("#termBox").nth(0)).to_contain_text("terminal-ok", timeout=15000), "Verifies the terminal shows the output 'terminal-ok'."
        await asyncio.sleep(5)

    finally:
        if context:
            await context.close()
        if browser:
            await browser.close()
        if pw:
            await pw.stop()

asyncio.run(run_test())
    