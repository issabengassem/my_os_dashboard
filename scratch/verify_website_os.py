import asyncio
import sys
import codecs
sys.stdout.reconfigure(encoding='utf-8')

from playwright.async_api import async_playwright

async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        context = await browser.new_context(viewport={'width': 1440, 'height': 900})
        page = await context.new_page()

        print("Navigating to http://localhost:3000/websites...")
        await page.goto("http://localhost:3000/websites", wait_until="networkidle")
        await page.wait_for_timeout(2000)

        # 1. Switch to Tuiglo Store
        print("Selecting Tuiglo Store in dropdown...")
        await page.select_option("#wSiteSelect", "tuiglo-store")
        await page.wait_for_timeout(2500)

        # 2. Check preview iframe using frame_locator
        frame = page.frame_locator("#wPreviewIframe")
        eyebrow = frame.locator("#dom-hero-line1")
        await eyebrow.wait_for(state="visible", timeout=6000)
        eyebrow_text = await eyebrow.inner_text()
        print(f"Iframe Eyebrow Text found: {eyebrow_text}")

        # 3. Click the hero eyebrow directly with the mouse (inspired by Picture 2)
        print("Clicking hero eyebrow with mouse to activate interactive editor...")
        await eyebrow.click()
        await page.wait_for_timeout(1000)

        # 4. Check if inlineActionBubble is displayed inside the iframe
        bubble = frame.locator("#inlineActionBubble")
        bubble_visible = await bubble.is_visible()
        print(f"Inline Action Bubble is visible: {bubble_visible}")

        # 5. Check if bottom dock target badge updated to 'Hero Eyebrow / Line 1'
        badge = page.locator("#wAiSelectedBadge")
        badge_text = await badge.inner_text()
        print(f"Bottom AI Assistant Target Badge: '{badge_text}'")

        # 6. Ask AI to change it via AI prompt input
        print("Typing prompt into AI Assistant chat input...")
        ai_input = page.locator("#wAiInput")
        await ai_input.fill("Change this hero eyebrow to be shorter and cleaner")
        await page.click("#wAiSendBtn")
        print("Sent prompt to OpenRouter AI! Waiting for response...")

        # Wait for the AI bubble and iframe text update
        for i in range(12):
            await page.wait_for_timeout(1000)
            bubbles = await page.query_selector_all("#wAiChatList .rounded-xl")
            if len(bubbles) >= 2:
                last_msg = await bubbles[-1].inner_text()
                print(f"AI response received: {last_msg[:100]}...")
                break

        # Save screenshot
        await page.screenshot(path="scratch/tuiglo_click_to_edit_verified.png")
        print("Saved screenshot to scratch/tuiglo_click_to_edit_verified.png")
        await browser.close()

if __name__ == "__main__":
    asyncio.run(main())
