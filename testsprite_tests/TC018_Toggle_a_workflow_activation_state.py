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
        
        # -> Click the 'Workflows' button in the left sidebar to open the Workflows section.
        # 📦 Workflows button
        elem = page.get_by_role("button", name="📦 Workflows")
        await elem.click(timeout=10000)
        
        # -> Click the '⏻ OFF' (Deactivate) button on the 'Tattoo — Owner Confirmation (Telegram reply)' workflow card to change it from Active to Inactive.
        # ⏻ OFF button
        elem = page.locator("#wfGrid div").filter(has_text="TaTattoo — Owner Confirmation (Telegram reply)—ACTIVElast run: —▶ RUN⏻ OFF📄").get_by_role("button").nth(1)
        await elem.click(timeout=10000)
        
        # -> Click the 'Deactivate' button in the confirmation modal to confirm deactivating the 'Tattoo — Owner Confirmation (Telegram reply)' workflow.
        # Deactivate button
        elem = page.get_by_role("button", name="Deactivate")
        await elem.click(timeout=10000)
        
        # --> Assertions to verify final state
        
        # --> Workflows page is open and workflow cards are visible.
        await page.locator(".card > div > .w-8").first.nth(0).scroll_into_view_if_needed()
        # Assert-outcome: passed
        # Assert: Verify the workflows list is visible (first workflow card 'Tu' is present).
        await expect(page.locator(".card > div > .w-8").first.nth(0)).to_be_visible(timeout=15000), "Verify the workflows list is visible (first workflow card 'Tu' is present)."
        
        # --> The 'Tattoo — Owner Confirmation (Telegram reply)' workflow is shown as INACTIVE in the list.
        # Assert-outcome: passed
        # Assert: Verify the workflow's activation control shows '⏻ ON', indicating the workflow is inactive.
        await expect(page.locator("xpath=/html/body/div[1]/div/main/section[8]/div[4]/div[6]/div[2]/button[2]").nth(0)).to_have_text("\u23fb ON", timeout=15000), "Verify the workflow's activation control shows '\u23fb ON', indicating the workflow is inactive."
        await asyncio.sleep(5)

    finally:
        if context:
            await context.close()
        if browser:
            await browser.close()
        if pw:
            await pw.stop()

asyncio.run(run_test())
    