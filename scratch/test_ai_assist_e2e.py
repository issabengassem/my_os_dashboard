import asyncio
import sys
sys.stdout.reconfigure(encoding='utf-8')
from playwright.async_api import async_playwright

async def test_ai_assist():
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        page = await browser.new_page(viewport={'width': 1600, 'height': 900})

        console_logs = []
        page.on("console", lambda msg: console_logs.append(f"[{msg.type}] {msg.text}"))

        await page.goto("http://localhost:3000/", wait_until="networkidle")

        # Navigate to Website OS
        await page.locator('button[data-view="websites"]').click()
        await asyncio.sleep(1)

        # Select Tuiglo Store
        await page.locator('#wSiteSelect').select_option('tuiglo-store')
        await asyncio.sleep(2)

        # Click Hero Headline in iframe
        frame = page.frame(name="wPreviewIframe") or (await page.locator('#wPreviewIframe').content_frame())
        headline_el = frame.locator('#dom-hero-line2')
        print(f"Original Headline: {await headline_el.inner_text()}")

        print("Clicking headline in iframe...")
        await headline_el.click()
        await asyncio.sleep(1)

        # In AI panel, type prompt: 'اجعلها أقصر وأكثر جاذبية' (Make it shorter and more appealing)
        ai_input = page.locator('#wAiInput')
        print(f"AI input visible: {await ai_input.is_visible()}")
        await ai_input.fill("اجعلها أقصر وأكثر جاذبية")
        
        # Click send button
        print("Submitting AI assist prompt via #wAiSendBtn...")
        send_btn = page.locator('#wAiSendBtn')
        await send_btn.click()

        # Wait for AI response (up to 15s)
        print("Waiting for AI response...")
        for i in range(15):
            await asyncio.sleep(1)
            # Check if updated in iframe
            new_text = await headline_el.inner_text()
            if new_text and new_text != "خفيفة كل يوم، أصيلة من الدار البيضاء":
                print(f"✓ AI Updated Headline successfully to: {new_text}")
                break
        else:
            print(f"Current headline after wait: {await headline_el.inner_text()}")

        await page.screenshot(path="scratch/ai_assist_result.png")
        print("Screenshot saved to scratch/ai_assist_result.png")

        for log in console_logs[-10:]:
            print(log)

        await browser.close()

if __name__ == '__main__':
    asyncio.run(test_ai_assist())
