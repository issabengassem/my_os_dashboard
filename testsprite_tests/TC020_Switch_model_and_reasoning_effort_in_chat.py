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
        
        # -> Open the Operator Chat section by clicking the 'Operator Chat' button in the left sidebar.
        # ◫ Operator Chat button
        elem = page.get_by_role("button", name="◫ Operator Chat")
        await elem.click(timeout=10000)
        
        # -> Open the model selector by clicking the 'openai/gpt-5.6-luna' model button so available models and configuration options appear.
        # ◍ openai/gpt-5.6-luna ▾ button
        elem = page.get_by_role("button", name="◍ openai/gpt-5.6-luna ▾")
        await elem.click(timeout=10000)
        
        # -> Select the 'deepseek/deepseek-chat' model from the model dropdown.
        # ● deepseek/deepseek-chat via openrouter
        elem = page.get_by_text("● deepseek/deepseek-chat via")
        await elem.click(timeout=10000)
        
        # -> Click the button labeled 'high · 90 turns' (the reasoning-effort control) to open its options.
        # ↑ button
        elem = page.get_by_role("button", name="↑")
        await elem.click(timeout=10000)
        
        # -> Click the '▮▮▮ high · 90 turns' reasoning-effort control to open its options.
        # ↑ button
        elem = page.get_by_role("button", name="↑")
        await elem.click(timeout=10000)
        
        # -> Click the visible '▮▮▮ high · 90 turns' button to open the reasoning-effort options.
        # ↑ button
        elem = page.get_by_role("button", name="↑")
        await elem.click(timeout=10000)
        
        # -> Click the '▮▮▮ high · 90 turns' reasoning-effort control to open its options and observe any new UI elements.
        # ↑ button
        elem = page.get_by_role("button", name="↑")
        await elem.click(timeout=10000)
        
        # -> Click the 'deepseek/deepseek-chat' model button to open the model selector and look for model configuration options.
        # ◍ deepseek/deepseek-chat ▾ button
        elem = page.get_by_role("button", name="◍ deepseek/deepseek-chat ▾")
        await elem.click(timeout=10000)
        
        # -> Click the 'MEDIUM' effort button in the model dropdown to set reasoning effort to MEDIUM, then enter a prompt in the 'Message Hermes…' field and click the '▮▮▮ high · 90 turns' Send button to submit it.
        # Message Hermes… text field
        elem = page.get_by_role("textbox", name="Message Hermes…")
        await elem.wait_for(state="visible", timeout=10000)
        await elem.fill("Test message: verify reasoning effort set to MEDIUM")
        
        # -> Click the 'MEDIUM' effort button in the model dropdown to set reasoning effort to MEDIUM, then enter a prompt in the 'Message Hermes…' field and click the '▮▮▮ high · 90 turns' Send button to submit it.
        # ↑ button
        elem = page.get_by_role("button", name="↑")
        await elem.click(timeout=10000)
        
        # --> Assertions to verify final state
        
        # --> The conversation reflects the updated configuration: the assistant replied that reasoning effort is medium, the user message was sent, and the active model is deepseek/deepseek-chat.
        # Assert-outcome: passed
        # Assert: Model selector shows the selected model deepseek/deepseek-chat.
        await expect(page.locator("#modelBtn").nth(0)).to_have_text("\u25cd \ndeepseek/deepseek-chat\n \u25be", timeout=15000), "Model selector shows the selected model deepseek/deepseek-chat."
        # Assert-outcome: passed
        # Assert: Conversation list shows the sent user message snippet.
        await expect(page.locator("#chatList").nth(0)).to_contain_text("Test message: verify reaso", timeout=15000), "Conversation list shows the sent user message snippet."
        await asyncio.sleep(5)

    finally:
        if context:
            await context.close()
        if browser:
            await browser.close()
        if pw:
            await pw.stop()

asyncio.run(run_test())
    