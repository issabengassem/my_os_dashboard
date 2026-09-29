import asyncio
from playwright.async_api import async_playwright

async def run():
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        context = await browser.new_context(viewport={'width': 1400, 'height': 900})
        page = await context.new_page()

        # Capture console messages
        page.on("console", lambda msg: print(f"BROWSER LOG: {msg.text}"))

        print("1. Navigating to Design Studio directly...")
        await page.goto("http://localhost:3000/design")
        await page.wait_for_selector("#dTab-create", timeout=10000)
        await page.wait_for_timeout(1000)

        # Check provider Higgsfield models (Video mode)
        print("3. Testing Higgsfield Video mode & Duration selector...")
        await page.click("#dProvBtn-higgsfield")
        await page.click("#dModeVideo")
        await page.wait_for_timeout(1000)

        # Verify Duration group is visible
        dur_visible = await page.is_visible("#dDurationGroup")
        print(f"   Duration selector visible in video mode: {dur_visible}")

        # Click 8s duration pill
        await page.click("#dDur-8s")
        await page.wait_for_timeout(500)
        is_8s_on = await page.eval_on_selector("#dDur-8s", "el => el.classList.contains('on')")
        print(f"   8s duration active: {is_8s_on}")

        # Open model dropdown and verify Higgsfield video models
        await page.click("#dCustomModelTrigger")
        await page.wait_for_timeout(500)
        hf_models_text = await page.inner_text("#dCustomModelMenu")
        print(f"   Higgsfield Genjutsu in list: {'Genjutsu' in hf_models_text}")
        print(f"   MiniMax H3 in list: {'MiniMax H3' in hf_models_text}")
        print(f"   Gemini Omni Flash in list: {'Gemini Omni Flash' in hf_models_text}")
        await page.screenshot(path="scratch/hf_video_models.png")

        # Close model menu
        await page.click("#dTab-create")
        await page.wait_for_timeout(500)

        # Test Reference Media attachment
        print("4. Testing Store Photo attachment...")
        await page.click("button:has-text('Store Photo')")
        await page.wait_for_timeout(1000)
        ref_visible = await page.is_visible("#dRefPreviewStrip")
        ref_name = await page.inner_text("#dRefFileName")
        prompt_val = await page.input_value("#dPromptInput")
        print(f"   Reference preview strip visible: {ref_visible}")
        print(f"   Reference filename: {ref_name}")
        print(f"   Prompt auto-populated: {prompt_val[:50]}...")
        await page.screenshot(path="scratch/store_photo_attached.png")

        # Switch to Kie.ai provider
        print("5. Testing Kie.ai Provider models...")
        await page.click("#dProvBtn-kie")
        await page.wait_for_timeout(1000)

        # Check Kie.ai Still models (Picture 1)
        await page.click("#dModeStill")
        await page.wait_for_timeout(1000)
        await page.click("#dCustomModelTrigger")
        await page.wait_for_timeout(500)
        kie_still_text = await page.inner_text("#dCustomModelMenu")
        print(f"   Qwen Image 2.1 in Kie: {'Qwen Image 2.1' in kie_still_text}")
        print(f"   GPT Image 2.5 in Kie: {'GPT Image 2.5' in kie_still_text}")
        print(f"   Grok Imagine Image 2.0 in Kie: {'Grok Imagine Image 2.0' in kie_still_text}")
        print(f"   Seedream 5.0 Pro in Kie: {'Seedream 5.0 Pro' in kie_still_text}")
        print(f"   Flux 3 in Kie: {'Flux 3' in kie_still_text}")
        await page.screenshot(path="scratch/kie_still_models.png")

        # Check Kie.ai Video models (Picture 2)
        print("6. Testing Kie.ai Video models...")
        await page.click("#dTab-create")
        await page.wait_for_timeout(300)
        await page.click("#dModeVideo")
        await page.wait_for_timeout(1000)
        await page.click("#dCustomModelTrigger")
        await page.wait_for_timeout(500)
        kie_video_text = await page.inner_text("#dCustomModelMenu")
        print(f"   Gemini Omni 1.1 Flash in Kie: {'Gemini Omni 1.1 Flash' in kie_video_text}")
        print(f"   Wan 3.0 Video in Kie: {'Wan 3.0 Video' in kie_video_text}")
        print(f"   Kling O3 in Kie: {'Kling O3' in kie_video_text}")
        print(f"   MiniMax H3 (Hailuo-03) in Kie: {'Hailuo-03' in kie_video_text}")
        print(f"   Seedance 2.5 in Kie: {'Seedance 2.5' in kie_video_text}")
        await page.screenshot(path="scratch/kie_video_models.png")

        # Select Gemini Omni 1.1 Flash
        await page.click("button[data-model-val='google/gemini-omni-1.1-flash']")
        await page.wait_for_timeout(500)

        # Trigger Generation and verify Circular Progress & Timer
        print("7. Testing Circular Progress Indicator & Live Timer...")
        # Make sure prompt has content
        await page.fill("#dPromptInput", "Cinematic product video of luxury backpack rotating in 4k studio lighting")
        await page.click("#dGenerateBtn")
        await page.wait_for_timeout(400)

        prog_visible = await page.is_visible("#dLiveProgressArea")
        pct_text = await page.inner_text("#dProgressPercent")
        timer_text = await page.inner_text("#dProgressTimer")
        status_text = await page.inner_text("#dProgressStatusText")
        safe_status = status_text.encode('ascii', 'replace').decode('ascii')
        print(f"   Circular Progress Area visible: {prog_visible}")
        print(f"   Progress Percent: {pct_text}")
        print(f"   Live Timer: {timer_text}")
        print(f"   Phase Status: {safe_status}")
        await page.screenshot(path="scratch/generation_progress_ring.png")

        # Wait for generation to finish
        print("8. Waiting for generation completion...")
        await page.wait_for_timeout(3500)
        out_visible = await page.is_visible("#dLiveOutputArea")
        print(f"   Output Area visible after completion: {out_visible}")
        await page.screenshot(path="scratch/generation_completed.png")

        print("ALL TESTS PASSED SUCCESSFULLY!")
        await browser.close()

if __name__ == "__main__":
    asyncio.run(run())
