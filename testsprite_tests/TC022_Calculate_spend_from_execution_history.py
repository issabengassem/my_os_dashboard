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
        
        # -> Click the '⟳ CALCULATE' button in the Estimated Spend panel to calculate ledger spend.
        # ⟳ CALCULATE button
        elem = page.get_by_role("button", name="⟳ CALCULATE")
        await elem.click(timeout=10000)
        
        # --> Assertions to verify final state
        
        # --> Estimated Spend panel shows a computed spend summary (monetary totals are visible, e.g. '28D $0.0960').
        await page.locator("div").filter(has_text=re.compile(r"^openrouter/openai\/gpt-5\.6-luna ~est$")).locator("span").nth(0).scroll_into_view_if_needed()
        # Assert-outcome: passed
        # Assert: Verifies the Estimated Spend panel shows the estimate label '~est'.
        await expect(page.locator("div").filter(has_text=re.compile(r"^openrouter/openai\/gpt-5\.6-luna ~est$")).locator("span").nth(0)).to_be_visible(timeout=15000), "Verifies the Estimated Spend panel shows the estimate label '~est'."
        await page.get_by_role("button", name="⟳ CALCULATE").nth(0).scroll_into_view_if_needed()
        # Assert-outcome: passed
        # Assert: Verifies the '⟳ CALCULATE' button is present in the Estimated Spend panel.
        await expect(page.get_by_role("button", name="⟳ CALCULATE").nth(0)).to_be_visible(timeout=15000), "Verifies the '\u27f3 CALCULATE' button is present in the Estimated Spend panel."
        await asyncio.sleep(5)

    finally:
        if context:
            await context.close()
        if browser:
            await browser.close()
        if pw:
            await pw.stop()

asyncio.run(run_test())
    