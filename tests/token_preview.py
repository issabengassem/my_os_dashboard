"""Verify token-authenticated Website OS iframe and unauthenticated rejection."""
import asyncio
import sys
import urllib.error
import urllib.request

from playwright.async_api import async_playwright, expect

BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:3030'
TOKEN = sys.argv[2] if len(sys.argv) > 2 else 'audit-only-secret'


async def main():
    try:
        urllib.request.urlopen(BASE + '/api/websites/issa-ai/preview', timeout=10)
        raise AssertionError('Unauthenticated preview was accepted')
    except urllib.error.HTTPError as exc:
        assert exc.code == 401, f'Expected 401, got {exc.code}'

    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch(headless=True)
        context = await browser.new_context()
        await context.add_init_script(f"try {{ localStorage.setItem('dash_token', {TOKEN!r}); }} catch (e) {{}}")
        page = await context.new_page()
        errors = []
        page.on('pageerror', lambda exc: errors.append(str(exc)))
        await page.goto(BASE, wait_until='domcontentloaded')
        await page.locator('#sidebar [data-view="websites"]').click()
        await page.locator('#wSiteSelect').select_option('issa-ai')
        await expect(page.frame_locator('#wPreviewIframe').locator('#dom-hero-line1')).to_be_visible(timeout=30000)
        cookies = await context.cookies(BASE + '/api/websites/issa-ai/preview')
        assert any(cookie['name'] == 'preview_session' and cookie['httpOnly'] for cookie in cookies)
        assert not errors, errors
        print('PASS: unauthenticated preview 401; authenticated iframe renders; session cookie is HTTP-only; no page errors')
        await browser.close()


asyncio.run(main())
