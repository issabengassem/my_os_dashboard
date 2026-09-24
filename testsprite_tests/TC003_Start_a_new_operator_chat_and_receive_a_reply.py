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
        
        # -> Click the 'Operator Chat' button in the sidebar to open the Operator Chat view.
        # ◫ Operator Chat button
        elem = page.get_by_role("button", name="◫ Operator Chat")
        await elem.click(timeout=10000)
        
        # -> Click the '› NEW CONVERSATION' button to start a fresh chat thread.
        # ＋ button
        elem = page.get_by_role("button", name="＋")
        await elem.click(timeout=10000)
        
        # -> Enter a prompt into the 'Message Hermes…' input and click the 'Send' button to send the message.
        # Message Hermes… text field
        elem = page.get_by_role("textbox", name="Message Hermes…")
        await elem.wait_for(state="visible", timeout=10000)
        await elem.fill("Hello Hermes \u2014 please reply with ACK.")
        
        # -> Enter a prompt into the 'Message Hermes…' input and click the 'Send' button to send the message.
        # ↑ button
        elem = page.get_by_role("button", name="↑")
        await elem.click(timeout=10000)
        
        # --> Assertions to verify final state
        
        # --> A new chat thread appears in the Chats list showing the sent message preview.
        await page.get_by_text("▸ hermes ▤ Hello Hermes —").nth(0).scroll_into_view_if_needed()
        # Assert-outcome: passed
        # Assert: The Chats list entry for the new conversation is visible.
        await expect(page.get_by_text("▸ hermes ▤ Hello Hermes —").nth(0)).to_be_visible(timeout=15000), "The Chats list entry for the new conversation is visible."
        await asyncio.sleep(5)

    finally:
        if context:
            await context.close()
        if browser:
            await browser.close()
        if pw:
            await pw.stop()

asyncio.run(run_test())
    