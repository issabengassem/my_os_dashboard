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
        
        # -> Click the 'Activity' button in the left sidebar to open the Activity view.
        # ∿ Activity button
        elem = page.get_by_role("button", name="∿ Activity")
        await elem.click(timeout=10000)
        
        # -> Click the 'auto 3s' checkbox to disable automatic refresh of the activity log.
        # checkbox
        elem = page.get_by_role("checkbox", name="auto 3s")
        await elem.click(timeout=10000)
        
        # --> Assertions to verify final state
        
        # --> The 'auto 3s' auto-refresh control is disabled (checkbox is unchecked).
        # Assert-outcome: passed
        # Assert: The 'auto 3s' checkbox is unchecked, so auto-refresh is disabled.
        await expect(page.get_by_role("checkbox", name="auto 3s").nth(0)).to_have_attribute("checked", "false", timeout=15000), "The 'auto 3s' checkbox is unchecked, so auto-refresh is disabled."
        
        # --> Recent activity log entries are still visible in the Activity pane.
        # Assert-outcome: passed
        # Assert: A timestamped log line is present in the activity pane, showing recent entries are visible.
        await expect(page.locator("#terminal").nth(0)).to_contain_text("[2026-09-08T22:05:51.845Z]  skill=hermes-vps model=status status=done", timeout=15000), "A timestamped log line is present in the activity pane, showing recent entries are visible."
        await asyncio.sleep(5)

    finally:
        if context:
            await context.close()
        if browser:
            await browser.close()
        if pw:
            await pw.stop()

asyncio.run(run_test())
    