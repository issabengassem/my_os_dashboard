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
        
        # -> Fill the 'Prompt arguments (optional)...' field for the 'check-env' skill and click its '⚡ RUN SKILL' button to start a run.
        # Prompt arguments (optional)... text field
        elem = page.locator("#skillArg-0")
        await elem.wait_for(state="visible", timeout=10000)
        await elem.fill("verify ports and keys")
        
        # -> Fill the 'Prompt arguments (optional)...' field for the 'check-env' skill and click its '⚡ RUN SKILL' button to start a run.
        # ⚡ RUN SKILL button
        elem = page.locator("#skillsGrid div").filter(has_text="/check-env LOCALcheck-").get_by_role("button").first
        await elem.click(timeout=10000)
        
        # --> Assertions to verify final state
        
        # --> The execution output area shows a running status.
        # Assert-outcome: passed
        # Assert: Execution output area displays the 'RUNNING' status.
        await expect(page.locator("#skillRunStatus").nth(0)).to_have_text("RUNNING", timeout=15000), "Execution output area displays the 'RUNNING' status."
        
        # --> The skill's run control indicates the skill is running.
        # Assert-outcome: passed
        # Assert: Skill run button displays '⚡ RUNNING…', indicating an active run.
        await expect(page.locator("xpath=/html/body/div[1]/div/main/section[2]/div[2]/div[1]/div[2]/button[1]").nth(0)).to_have_text("\u26a1 RUNNING\u2026", timeout=15000), "Skill run button displays '\u26a1 RUNNING\u2026', indicating an active run."
        await asyncio.sleep(5)

    finally:
        if context:
            await context.close()
        if browser:
            await browser.close()
        if pw:
            await pw.stop()

asyncio.run(run_test())
    