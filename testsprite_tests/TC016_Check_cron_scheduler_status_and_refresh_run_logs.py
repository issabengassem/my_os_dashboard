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
        
        # -> Click the 'Cron' button in the left navigation to open the scheduler page.
        # ◷ Cron button
        elem = page.get_by_role("button", name="◷ Cron")
        await elem.click(timeout=10000)
        
        # -> Click the '⟳ REFRESH' button in the Cron panel to reload scheduler status and recent runs.
        # ⟳ REFRESH button
        elem = page.get_by_role("button", name="⟳ REFRESH")
        await elem.click(timeout=10000)
        
        # -> Open the 'VIEW LOG' for the AI Freebies Multi-Channel Broadcaster job to view its run log.
        # 📄 VIEW LOG button
        elem = page.get_by_role("button", name="📄 VIEW LOG").first
        await elem.click(timeout=10000)
        
        # --> Assertions to verify final state
        
        # --> The run log modal is open for the inspected job (Run log modal controls are visible).
        # Assert-outcome: passed
        # Assert: Verifies the run log modal's COPY LOG button is visible.
        await expect(page.locator("xpath=/html/body/div[3]/div/div/button[1]").nth(0)).to_have_text("COPY LOG", timeout=15000), "Verifies the run log modal's COPY LOG button is visible."
        
        # --> Auto-refresh is enabled in the run log modal (label shows 'auto 4s' and the checkbox input is on).
        # Assert-outcome: passed
        # Assert: Verifies the auto-refresh label reads 'auto 4s'.
        await expect(page.locator("xpath=/html/body/div[3]/div/div/label").nth(0)).to_have_text("auto 4s", timeout=15000), "Verifies the auto-refresh label reads 'auto 4s'."
        # Assert-outcome: passed
        # Assert: Verifies the auto-refresh checkbox input has value 'on'.
        await expect(page.get_by_role("checkbox", name="auto 4s").nth(0)).to_have_attribute("value", "on", timeout=15000), "Verifies the auto-refresh checkbox input has value 'on'."
        await asyncio.sleep(5)

    finally:
        if context:
            await context.close()
        if browser:
            await browser.close()
        if pw:
            await pw.stop()

asyncio.run(run_test())
    