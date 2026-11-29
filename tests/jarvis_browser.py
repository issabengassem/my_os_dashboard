"""Browser verification for Jarvis OS, Self-Writing Skills, Focus Lock, and Jarvis City."""
import asyncio
import json
import sys
from pathlib import Path
from playwright.async_api import async_playwright, expect

BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:3000'
OUT = Path('artifacts/jarvis')
OUT.mkdir(parents=True, exist_ok=True)


async def main():
    errors = []
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        page = await browser.new_page(viewport={'width': 1440, 'height': 1000})
        page.on('pageerror', lambda e: errors.append(str(e)))

        # Verify zero missing onclick handlers across whole dashboard
        await page.goto(BASE, wait_until='domcontentloaded')
        await page.locator('#sidebar').wait_for()
        missing = await page.evaluate('''() => [...document.querySelectorAll('[onclick]')].flatMap(e => {
          const names = [...e.getAttribute('onclick').matchAll(/(?:^|[;{]\\s*)([A-Za-z_$][\\w$]*)\\(/g)].map(m => m[1]);
          return names.filter(n => n !== 'if' && typeof window[n] !== 'function').map(n => ({id: e.id, handler: n}));
        })''')
        assert not missing, f'Missing onclick handlers: {missing}'

        # Stub LLM-heavy POSTs for deterministic UI check while keeping status/city/focus live
        async def stub_llm(route):
            url = route.request.url
            if '/jarvis/skills/generate' in url:
                return await route.fulfill(json={
                    'ok': True, 'slug': 'browser-check-skill', 'title': 'Browser Check Skill',
                    'description': 'Test skill', 'sampleInput': 'Sample review',
                    'skillMarkdown': '---\nname: browser-check-skill\ndescription: Test\n---\n\n# Test',
                })
            if '/jarvis/skills/test' in url:
                return await route.fulfill(json={'ok': True, 'output': 'Sandbox output OK'})
            if '/jarvis/command' in url:
                return await route.fulfill(json={
                    'ok': True, 'action': 'call_prep', 'topic': 'Tuiglo', 'via': 'test',
                    'spokenReply': 'Tuiglo briefing ready.',
                    'markdown': '### Spoken Summary\nTuiglo briefing ready.\n### Agenda\n- Launch check',
                    'briefingPath': 'data/jarvis-briefings/test.md', 'suggestedView': 'websites',
                })
            if '/jarvis/tts' in url:
                return await route.fulfill(status=200, content_type='audio/mpeg', body=b'ID3\x03')
            return await route.continue_()

        for pattern in ['**/api/jarvis/skills/generate', '**/api/jarvis/skills/test', '**/api/jarvis/command', '**/api/jarvis/tts']:
            await page.route(pattern, stub_llm)

        # Open Jarvis OS
        await page.locator('#sidebar [data-view="jarvis"]').click()
        await expect(page.locator('#view-jarvis')).to_be_visible()
        await expect(page.locator('#jTelCpu')).not_to_have_text('…', timeout=15000)
        await expect(page.locator('#jarvisReactorCanvas')).to_be_visible()
        await expect(page.locator('#jarvisBrainMode')).to_have_value('deepseek')
        opts = await page.locator('#jarvisBrainMode option').evaluate_all('els => els.map(e => e.value)')
        assert opts == [
            'deepseek', 'nvidia-direct-super', 'nvidia-direct-ultra',
            'nvidia-free', 'openrouter', 'hermes', 'local-hermes',
        ], opts
        for opt_val in ('nvidia-direct-super', 'nvidia-direct-ultra', 'nvidia-free', 'openrouter', 'hermes', 'local-hermes'):
            await page.locator('#jarvisBrainMode').select_option(opt_val)
            await expect(page.locator('#jarvisBrainMode')).to_have_value(opt_val)
        await page.locator('#jarvisBrainMode').select_option('deepseek')
        await expect(page.locator('#jarvisBrainMode')).to_have_value('deepseek')
        await expect(page.locator('#jarvisSttMode')).to_have_value('whisper')
        await expect(page.locator('#jarvisCityCanvas')).to_be_visible()
        await page.wait_for_function("Number(document.getElementById('jCityTotal')?.textContent || '0') > 0", timeout=15000)

        # Filter Jarvis City
        await page.locator('.jcity-filter[data-filter="quiet"]').click()
        await page.locator('.jcity-filter[data-filter="all"]').click()

        # Call Prep & Focus Lock + Drift Detection
        await page.locator('#jarvisPrepTopic').fill('Tuiglo')
        await page.locator('#jarvisCallPrepBtn').click()
        await expect(page.locator('#jarvisCallPrepOutput')).to_contain_text('Tuiglo briefing ready.')
        await expect(page.locator('#jarvisFocusStatus')).to_contain_text('LOCKED')
        await page.locator('#sidebar [data-view="design"]').click()
        await page.wait_for_timeout(300)
        await page.locator('#sidebar [data-view="jarvis"]').click()
        await expect(page.locator('#jarvisFocusStatus')).to_contain_text('drifts: 1')
        await page.locator('button[onclick="jarvisStopFocus()"]').click()
        await expect(page.locator('#jarvisFocusStatus')).to_contain_text('Idle')

        # Self-Writing Skill Builder UI (generate + sandbox test; do not persist test artifact)
        await page.locator('#sidebar [data-view="skills"]').click()
        await page.locator('#skillGenPrompt').fill('Reply to Google reviews warmly')
        await page.locator('#skillGenBtn').click()
        await expect(page.locator('#skillGenPreview')).to_be_visible()
        await expect(page.locator('#skillGenSlug')).to_have_value('browser-check-skill')
        await expect(page.locator('#skillTestBtn')).to_have_text('Preview output')
        await page.locator('#skillTestBtn').click()
        await expect(page.locator('#skillGenTestOut')).to_contain_text('Sandbox output OK')

        # Operator Chat voice bar
        await page.locator('#sidebar [data-view="chats"]').click()
        await expect(page.locator('#chatMicBtn')).to_be_visible()
        await expect(page.locator('#chatAutoSpeakBtn')).to_be_visible()

        # Settings modal shows ElevenLabs + HeyGen status
        await page.evaluate('openSettings()')
        await expect(page.locator('#settingsBody')).to_contain_text('ElevenLabs Voice')
        await expect(page.locator('#settingsBody')).to_contain_text('HeyGen Voice')
        await page.evaluate('closeSettings()')

        # Mobile 390px overflow check on Jarvis & Chats
        await page.set_viewport_size({'width': 390, 'height': 844})
        for v in ['jarvis', 'chats', 'skills']:
            await page.evaluate(f"show('{v}')")
            await page.wait_for_timeout(150)
            overflow = await page.evaluate('document.documentElement.scrollWidth > innerWidth')
            assert not overflow, f'Mobile horizontal overflow in {v}'

        await page.set_viewport_size({'width': 1440, 'height': 1000})
        await page.evaluate("show('jarvis')")
        await page.wait_for_timeout(300)
        await page.screenshot(path=str(OUT / 'jarvis-desktop.png'))
        assert not errors, f'Page errors: {errors}'
        await browser.close()

    print(json.dumps({'ok': True, 'missing_handlers': 0, 'page_errors': errors}, indent=2))


asyncio.run(main())
