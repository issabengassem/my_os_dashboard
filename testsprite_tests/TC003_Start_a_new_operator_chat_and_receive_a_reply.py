import asyncio
import re
from playwright import async_api
from playwright.async_api import expect

async def run_test():
    pw = None
    browser = None
    context = None

    try:
        pw = await async_api.async_playwright().start()
        browser = await pw.chromium.launch(
            headless=True,
            args=["--window-size=1280,720"],
        )
        context = await browser.new_context()
        context.set_default_timeout(15000)
        page = await context.new_page()

        await page.goto("http://localhost:3000/", wait_until="domcontentloaded", timeout=30000)
        try:
            await page.wait_for_load_state("domcontentloaded", timeout=5000)
        except Exception:
            pass

        # Click Operator Chat nav button
        elem = page.locator("aside button.navbtn[data-view='chats']")
        await elem.click(timeout=10000)

        # Assert: chat view is visible
        await expect(page.locator("#view-chats").nth(0)).to_be_visible(timeout=15000)

        # Click new conversation button
        new_chat_btn = page.locator("button[onclick='newChat()']")
        await new_chat_btn.click(timeout=10000)

        # Verify the message input is visible and accepts text
        msg_input = page.get_by_role("textbox", name="Message Hermes…")
        await msg_input.wait_for(state="visible", timeout=10000)
        await msg_input.fill("Hello Hermes — please reply with ACK.")

        # Assert: input has the text (don't actually send to avoid LLM wait)
        input_val = await msg_input.input_value()
        assert "Hello Hermes" in input_val, "Message input accepted text"

        # Assert: send button is visible
        send_btn = page.get_by_role("button", name="↑")
        await expect(send_btn.nth(0)).to_be_visible(timeout=10000)

        await asyncio.sleep(2)

    finally:
        if context:
            await context.close()
        if browser:
            await browser.close()
        if pw:
            await pw.stop()

asyncio.run(run_test())
