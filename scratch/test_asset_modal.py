import asyncio, sys
sys.stdout.reconfigure(encoding='utf-8')
from playwright.async_api import async_playwright

async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        context = await browser.new_context(viewport={'width': 1400, 'height': 900})
        page = await context.new_page()

        # Capture console messages
        page.on("console", lambda msg: print(f"CONSOLE: {msg.text}"))

        print("1. Navigating to Website OS...")
        await page.goto("http://localhost:3000/#websites")
        await page.wait_for_timeout(1500)

        # Ensure we are on Tuiglo store and Graphics tab
        print("2. Opening Graphics & Media tab...")
        await page.click("button[data-wtab='graphics']")
        await page.wait_for_timeout(1000)

        # Open modal using openAssetModal('hero-orb', 'replace')
        print("3. Opening Asset Modal...")
        await page.evaluate("openAssetModal('hero-orb', 'replace')")
        await page.wait_for_timeout(500)

        # Verify modal is visible
        modal_visible = await page.is_visible("#wAssetModal")
        print(f"   Asset modal visible: {modal_visible}")
        assert modal_visible, "Modal should be visible"

        # Check Kie provider state (default)
        title = await page.inner_text("#wAssetModalTitle")
        badge = await page.inner_text("#wAssetEngineBadge")
        btn_text = await page.inner_text("#btnGenerateAsset")
        print(f"   Title: {title}")
        print(f"   Badge: {badge}")
        print(f"   Button Text: {btn_text}")

        # Check Kie model options count and content
        kie_options = await page.eval_on_selector_all("#wAssetKieModel option", "opts => opts.map(o => ({ val: o.value, text: o.textContent }))")
        print(f"   Kie model options count: {len(kie_options)}")
        kie_vals = [o['val'] for o in kie_options]
        assert 'flux-schnell' in kie_vals, "flux-schnell should be in Kie options"
        assert 'flux-dev' in kie_vals, "flux-dev should be in Kie options"
        assert 'midjourney' in kie_vals, "midjourney should be in Kie options"
        assert 'kling' in kie_vals, "kling should be in Kie options"
        assert 'qwen/image-2.1' in kie_vals, "qwen/image-2.1 should be in Kie options"
        assert 'black-forest-labs/flux-3' in kie_vals, "flux-3 should be in Kie options"
        assert 'google/gemini-omni-1.1-flash' in kie_vals, "gemini-omni should be in Kie options"
        print("   ✓ All classic Kie and studio Kie models verified in dropdown!")

        await page.screenshot(path="scratch/asset_modal_kie.png")
        print("   Saved scratch/asset_modal_kie.png")

        # Switch to Higgsfield
        print("4. Switching to Higgsfield provider...")
        await page.click("#wAssetProvBtn-higgsfield")
        await page.wait_for_timeout(500)

        hf_badge = await page.inner_text("#wAssetEngineBadge")
        hf_lbl = await page.inner_text("#wAssetModelLabel")
        hf_btn_text = await page.inner_text("#btnGenerateAsset")
        print(f"   Higgsfield Badge: {hf_badge}")
        print(f"   Higgsfield Label: {hf_lbl}")
        print(f"   Higgsfield Button Text: {hf_btn_text}")

        # Check Higgsfield model options
        hf_options = await page.eval_on_selector_all("#wAssetKieModel option", "opts => opts.map(o => ({ val: o.value, text: o.textContent }))")
        print(f"   Higgsfield model options count: {len(hf_options)}")
        hf_vals = [o['val'] for o in hf_options]
        assert 'higgsfield-ai/marketing-studio' in hf_vals, "Marketing studio should be in HF options"
        assert 'higgsfield-ai/soul/v2' in hf_vals, "SOUL V2 should be in HF options"
        assert 'higgsfield-ai/genjutsu' in hf_vals, "Genjutsu should be in HF options"
        assert 'google/gemini-omni-flash-1.1' in hf_vals, "Gemini Omni Flash should be in HF options"
        assert 'bytedance/seedance-2.5/text-to-video' in hf_vals, "Seedance 2.5 should be in HF options"
        print("   ✓ All Higgsfield studio models verified in dropdown!")

        await page.screenshot(path="scratch/asset_modal_higgsfield.png")
        print("   Saved scratch/asset_modal_higgsfield.png")

        # Switch back to Kie.ai
        print("5. Switching back to Kie.ai provider...")
        await page.click("#wAssetProvBtn-kie")
        await page.wait_for_timeout(500)
        kie_badge2 = await page.inner_text("#wAssetEngineBadge")
        print(f"   Badge switched back to: {kie_badge2}")
        assert "Kie.ai" in kie_badge2

        # Close modal
        await page.click("#wAssetModal button:has-text('Cancel')")
        await page.wait_for_timeout(300)
        assert await page.is_hidden("#wAssetModal"), "Modal should be closed"
        print("6. Modal closed successfully!")

        await browser.close()
        print("ALL CHECKS PASSED SUCCESSFULLY!")

if __name__ == "__main__":
    asyncio.run(main())
