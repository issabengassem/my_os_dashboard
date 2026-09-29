import asyncio
import json
import time
import sys
sys.stdout.reconfigure(encoding='utf-8')
from playwright.async_api import async_playwright

async def audit():
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        context = await browser.new_context(viewport={'width': 1600, 'height': 900})
        page = await context.new_page()

        console_logs = []
        page.on("console", lambda msg: console_logs.append(f"[{msg.type}] {msg.text}"))
        page.on("pageerror", lambda err: console_logs.append(f"[PAGE_ERROR] {str(err)}"))

        print("=== STEP 1: Navigating to http://localhost:3000/ ===")
        await page.goto("http://localhost:3000/", wait_until="networkidle")
        await asyncio.sleep(1)

        print(f"Page Title: {await page.title()}")

        # Check console logs so far
        print("\n--- Initial Console Logs ---")
        for log in console_logs[-10:]:
            print(log)

        # -------------------------------------------------------------
        # STEP 2: AUDIT WEBSITE OS
        # -------------------------------------------------------------
        print("\n=== STEP 2: AUDITING WEBSITE OS ===")
        website_nav_btn = page.locator('button[data-view="websites"]')
        if await website_nav_btn.count() == 0:
            print("ERROR: Nav button for Website OS not found!")
        else:
            print("Clicking 'Website OS' in sidebar...")
            await website_nav_btn.click()
            await asyncio.sleep(1)

        # Check if view-websites is visible
        view_websites = page.locator('#view-websites')
        is_visible = await view_websites.is_visible()
        print(f"#view-websites visible: {is_visible}")

        # Check site selector
        site_select = page.locator('#wSiteSelect')
        current_site = await site_select.input_value()
        print(f"Current selected site: {current_site}")

        # Switch to Tuiglo Store
        print("Selecting 'tuiglo-store' in #wSiteSelect...")
        await site_select.select_option('tuiglo-store')
        await asyncio.sleep(2)

        # Verify iframe src and content
        iframe_locator = page.locator('#wPreviewIframe')
        iframe_src = await iframe_locator.get_attribute('src')
        print(f"Iframe src: {iframe_src}")

        # Access iframe content
        frame = page.frame(name="wPreviewIframe") or (await iframe_locator.content_frame())
        if frame:
            print("Inside preview iframe:")
            frame_title = await frame.title()
            print(f"  Iframe Title: {frame_title}")
            headline_el = frame.locator('#dom-hero-line2')
            if await headline_el.count() > 0:
                print(f"  Hero headline text: {await headline_el.inner_text()}")
            else:
                print("  WARNING: #dom-hero-line2 not found in iframe!")

            announcement_el = frame.locator('#dom-hero-line1')
            if await announcement_el.count() > 0:
                print(f"  Announcement text: {await announcement_el.inner_text()}")

            logo_img = frame.locator('.brand-wordmark img')
            if await logo_img.count() > 0:
                print(f"  Logo src: {await logo_img.get_attribute('src')}")
        else:
            print("ERROR: Could not get frame for #wPreviewIframe")

        # Check AI Assistant Dock position
        workspace_container = page.locator('#wWorkspaceContainer')
        ws_class = await workspace_container.get_attribute('class')
        print(f"#wWorkspaceContainer class: {ws_class}")
        if 'lg:flex-row-reverse' in (ws_class or ''):
            print("  -> AI Assistant / Inspector is positioned on the LEFT side of the canvas.")
        else:
            print("  -> AI Assistant / Inspector is positioned on the RIGHT side of the canvas.")

        # Check AI Tab and Input
        ai_tab_btn = page.locator('button[data-wtab="ai"]')
        if await ai_tab_btn.count() > 0:
            print("Switching to AI tab in Website OS...")
            await ai_tab_btn.click()
            await asyncio.sleep(0.5)

        ai_input = page.locator('#wAiInput')
        print(f"AI input visible: {await ai_input.is_visible()}")

        # Take screenshot of Website OS
        await page.screenshot(path="scratch/audit_website_os.png", full_page=False)
        print("Saved scratch/audit_website_os.png")

        # Test clicking an element inside iframe to test interactive selection
        if frame:
            headline_el = frame.locator('#dom-hero-line2')
            if await headline_el.count() > 0:
                print("Clicking hero headline in iframe...")
                await headline_el.click()
                await asyncio.sleep(1)
                bubble = frame.locator('#selectionBubble')
                print(f"Selection bubble visible in iframe: {await bubble.is_visible()}")
                selected_label = page.locator('#wAiSelectedLabel')
                if await selected_label.count() > 0:
                    print(f"Website OS AI panel selected target: {await selected_label.inner_text()}")

        await page.screenshot(path="scratch/audit_website_os_selected.png", full_page=False)
        print("Saved scratch/audit_website_os_selected.png")

        # -------------------------------------------------------------
        # STEP 3: AUDIT DESIGN STUDIO
        # -------------------------------------------------------------
        print("\n=== STEP 3: AUDITING DESIGN STUDIO ===")
        design_nav_btn = page.locator('button[data-view="design"]')
        if await design_nav_btn.count() == 0:
            print("ERROR: Nav button for Design Studio not found!")
        else:
            print("Clicking 'Design Studio' in sidebar...")
            await design_nav_btn.click()
            await asyncio.sleep(1)

        # Check view visibility
        view_design = page.locator('#view-design')
        is_design_visible = await view_design.is_visible()
        print(f"#view-design visible: {is_design_visible}")

        # Check Design Studio sub-tabs
        print("\nChecking sub-tab buttons in Design Studio...")
        subtab_buttons = await page.locator('#designMainTabs button[data-dtab]').all()
        print(f"Found {len(subtab_buttons)} subtab buttons in #designMainTabs:")
        for b in subtab_buttons:
            text = (await b.inner_text()).strip().replace('\n', ' ')
            dtab = await b.get_attribute('data-dtab')
            print(f"  Subtab button: '{text}' | data-dtab: {dtab}")

        # Test clicking each sub-tab
        for tab_name in ['library', 'insights', 'studio', 'create']:
            btn = page.locator(f'#designMainTabs button[data-dtab="{tab_name}"]')
            if await btn.count() > 0:
                print(f"\nClicking sub-tab '{tab_name}'...")
                await btn.click()
                await asyncio.sleep(0.5)

                # Check which panels are visible
                for check_tab in ['create', 'library', 'insights', 'studio']:
                    pane = page.locator(f'#dTab-{check_tab}')
                    if await pane.count() > 0:
                        vis = await pane.is_visible()
                        if vis:
                            print(f"  -> Panel #dTab-{check_tab} IS VISIBLE")
            else:
                print(f"Sub-tab button for '{tab_name}' not found by selector.")

        # Take screenshot of Design Studio
        await page.screenshot(path="scratch/audit_design_studio.png", full_page=False)
        print("Saved scratch/audit_design_studio.png")

        # Check astral_arch image
        astral_imgs = await page.locator('img[src*="astral_arch"]').all()
        print(f"\nFound {len(astral_imgs)} img tags with 'astral_arch':")
        for img in astral_imgs:
            src = await img.get_attribute('src')
            natural_width = await img.evaluate('el => el.naturalWidth')
            print(f"  src: {src}, naturalWidth: {natural_width} (0 means broken/not loaded)")

        # Print all console errors
        print("\n=== CONSOLE SUMMARY ===")
        errors = [c for c in console_logs if '[error]' in c.lower() or '[page_error]' in c.lower()]
        print(f"Total Errors: {len(errors)}")
        for err in errors:
            print(" ", err)

        await browser.close()

if __name__ == '__main__':
    asyncio.run(audit())
