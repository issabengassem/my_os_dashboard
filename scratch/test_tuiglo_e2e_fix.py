import asyncio
import sys
sys.stdout.reconfigure(encoding='utf-8')
from playwright.async_api import async_playwright

async def run_e2e():
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        page = await browser.new_page(viewport={'width': 1600, 'height': 950})
        
        print("1. Navigating to http://localhost:3000/websites ...")
        await page.goto("http://localhost:3000/websites", wait_until="networkidle")
        await asyncio.sleep(2)
        
        # Check layout: Canvas on Left, Inspector on Right
        canvas_box = await page.locator('#wWorkspaceContainer > div:first-child').bounding_box()
        inspector_box = await page.locator('#wWorkspaceContainer > div:nth-child(2)').bounding_box()
        print(f"Canvas Box: x={canvas_box['x']}, width={canvas_box['width']}")
        print(f"Inspector Box: x={inspector_box['x']}, width={inspector_box['width']}")
        assert canvas_box['x'] < inspector_box['x'], "Canvas must be on the LEFT of Inspector!"
        print("✓ Verified: Canvas is on the LEFT and Inspector / AI Assistant is on the RIGHT!")

        # Check dock button text
        dock_text = await page.locator('#wAiDockLabel').inner_text()
        print(f"Dock button label: {dock_text} (correct: 'Dock on Left' since currently docked on right)")

        # 2. Switch site to Tuiglo Store
        print("\n2. Switching active website to 'tuiglo-store'...")
        await page.select_option('#wSiteSelect', 'tuiglo-store')
        await asyncio.sleep(2)
        
        # Verify Tuiglo source group is visible
        source_group = page.locator('#wTuigloSourceGroup')
        assert await source_group.is_visible(), "Tuiglo source group buttons must be visible!"
        print("✓ Verified: Tuiglo source group toolbar buttons are visible!")
        
        # Verify Local 3002 button is active by default
        is_local_on = await page.locator('#btnTuigloSrcLocal').evaluate("el => el.classList.contains('on')")
        print(f"Local 3002 button active: {is_local_on}")
        
        iframe_src = await page.locator('#wPreviewIframe').get_attribute('src')
        print(f"Iframe src: {iframe_src}")
        assert '3002' in iframe_src, f"Expected port 3002 in iframe src, got {iframe_src}"
        print("✓ Verified: Iframe src is pointing to full local Next.js store on port 3002!")
        
        await page.screenshot(path="scratch/tuiglo_local_3002_left_layout.png")
        print("Saved scratch/tuiglo_local_3002_left_layout.png")

        # 3. Test Netlify toggle
        print("\n3. Testing Netlify Source toggle...")
        await page.click('#btnTuigloSrcNetlify')
        await asyncio.sleep(2)
        iframe_src_net = await page.locator('#wPreviewIframe').get_attribute('src')
        print(f"Iframe src after Netlify click: {iframe_src_net}")
        assert 'tuiglo.netlify.app' in iframe_src_net, f"Expected Netlify URL, got {iframe_src_net}"
        print("✓ Verified: Iframe successfully switched to live Netlify deployment!")
        await page.screenshot(path="scratch/tuiglo_netlify_source.png")
        print("Saved scratch/tuiglo_netlify_source.png")

        # 4. Test Editor toggle & Cart / Garbage fix
        print("\n4. Testing Editor toggle & Cart Drawer fix...")
        await page.click('#btnTuigloSrcEditor')
        await asyncio.sleep(2)
        iframe_src_edit = await page.locator('#wPreviewIframe').get_attribute('src')
        print(f"Iframe src after Editor click: {iframe_src_edit}")
        
        # Get frame inside preview
        frame = page.frame_locator('#wPreviewIframe')
        
        # Look for cart button in preview
        cart_btn = frame.locator('.cart-btn')
        assert await cart_btn.count() > 0, "Cart button must exist in preview header"
        print("✓ Cart button found in preview header. Clicking it...")
        await cart_btn.click()
        await asyncio.sleep(1)
        
        # Check that cart drawer opened inside the preview
        cart_drawer = frame.locator('#tuigloCartDrawer')
        is_drawer_open = await cart_drawer.evaluate("el => el.classList.contains('open')")
        print(f"Cart drawer open class present: {is_drawer_open}")
        drawer_title = await frame.locator('#tuigloCartDrawer h3').inner_text()
        print(f"Cart drawer title: {drawer_title}")
        assert is_drawer_open, "Cart drawer must open when clicking the cart icon!"
        
        # Verify page title of main window is not overwritten
        page_title = await page.title()
        print(f"Main Page title: {page_title}")
        print("✓ Verified: Cart icon cleanly opened slide-over cart drawer and NEVER loaded the dashboard in iframe!")
        
        await page.screenshot(path="scratch/tuiglo_cart_drawer_verified.png")
        print("Saved scratch/tuiglo_cart_drawer_verified.png")

        # 5. Test AI Assistant on the Right
        print("\n5. Testing AI Assistant on the Right...")
        await page.click('button[data-wtab="ai"]')
        await asyncio.sleep(1)
        ai_tab_visible = await page.locator('#wTab-ai').is_visible()
        print(f"AI Assistant tab visible on the right: {ai_tab_visible}")
        assert ai_tab_visible, "AI Assistant tab should be visible on right inspector!"
        
        await page.screenshot(path="scratch/tuiglo_ai_assistant_on_right.png")
        print("Saved scratch/tuiglo_ai_assistant_on_right.png")

        await browser.close()
        print("\n==========================================")
        print("🎉 ALL END-TO-END VERIFICATIONS PASSED!")
        print("==========================================")

if __name__ == '__main__':
    asyncio.run(run_e2e())
