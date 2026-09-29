import asyncio
import sys
sys.stdout.reconfigure(encoding='utf-8')
from playwright.async_api import async_playwright

async def test_sources():
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        page = await browser.new_page(viewport={'width': 1600, 'height': 900})

        # 1. Test loading local Next.js in iframe
        print("Testing iframe with http://localhost:3002/ ...")
        await page.set_content('<iframe id="testIframe" src="http://localhost:3002/" style="width: 1000px; height: 700px;"></iframe>')
        await asyncio.sleep(2)
        frame = page.frame(name="testIframe") or (await page.locator('#testIframe').content_frame())
        if frame:
            print("Local Next.js Frame Title:", await frame.title())
            headline = await frame.locator('h1').inner_text()
            print("Local Next.js H1:", headline)
            await page.screenshot(path="scratch/test_local_nextjs_iframe.png")
            print("Saved scratch/test_local_nextjs_iframe.png")

        # 2. Test loading Netlify in iframe
        print("\nTesting iframe with https://tuiglo.netlify.app/ ...")
        await page.set_content('<iframe id="testNetlify" src="https://tuiglo.netlify.app/" style="width: 1000px; height: 700px;"></iframe>')
        await asyncio.sleep(3)
        frame_net = page.frame(name="testNetlify") or (await page.locator('#testNetlify').content_frame())
        if frame_net:
            print("Netlify Frame Title:", await frame_net.title())
            headline_net = await frame_net.locator('h1').inner_text()
            print("Netlify H1:", headline_net)
            await page.screenshot(path="scratch/test_netlify_iframe.png")
            print("Saved scratch/test_netlify_iframe.png")

        await browser.close()

if __name__ == '__main__':
    asyncio.run(test_sources())
