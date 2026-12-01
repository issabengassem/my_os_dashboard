"""Playwright checks for P1/P2/P3 browser remediations."""
import asyncio
import json
import sys

from playwright.async_api import async_playwright, expect


BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:7777'


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        page = await browser.new_page(viewport={'width': 1440, 'height': 900})
        page_errors = []
        requested_site_urls = []
        page.on('pageerror', lambda err: page_errors.append(str(err)))
        page.on('request', lambda req: requested_site_urls.append(req.url) if '/api/websites/' in req.url else None)

        await page.route('**/api/hermes/status*', lambda r: r.fulfill(json={'ok': True, 'state': 'offline'}))
        await page.route('**/api/cron', lambda r: r.fulfill(json={
            'ok': True,
            'scheduler': {'running': True},
            'checkedAt': '2026-11-30T10:00:00Z',
            'historyState': 'ready',
            'jobs': [{
                'id': "job'xss",
                'name': "Director's Review",
                'state': 'active',
                'schedule': 'every 60m',
                'next': 'soon',
                'last': 'today',
            }],
            'runs': [{
                'id': "run'1",
                'job': "job'xss",
                'status': 'completed',
                'at': '2026-11-30T09:00:00Z',
            }],
        }))
        await page.route('**/api/cron/log/**', lambda r: r.fulfill(json={
            'ok': True, 'completed': True, 'source': 'builtin', 'log': 'Clean cron output',
        }))
        await page.route('**/api/n8n/workflows*', lambda r: r.fulfill(json={
            'ok': True,
            'workflows': [{
                'id': "wf'1",
                'name': "Client's Webhook <script>window.__xss=1</script>",
                'active': True,
                'hasWebhook': True,
                'webhookPath': "hook'path",
                'updatedAt': '2026-11-30T09:00:00Z',
            }],
        }))
        await page.route('**/api/n8n/executions*', lambda r: r.fulfill(json={'ok': True, 'executions': []}))
        await page.route('**/api/memory*', lambda r: r.fulfill(status=502, json={'ok': False, 'error': 'VPS unreachable'}))
        await page.route('**/api/websites', lambda r: r.fulfill(json={'ok': True, 'websites': []}))

        await page.goto(BASE, wait_until='domcontentloaded')

        # 1. Cron job with apostrophe & delegated handler
        await page.locator('#sidebar [data-view="cron"]').click()
        cron_btn = page.locator('#cronJobs [data-cron-action="log"]').first
        await expect(cron_btn).to_be_visible()
        await cron_btn.click()
        await expect(page.locator('#logTitle')).to_contain_text("Director's Review")
        await page.keyboard.press('Escape')

        # 2. Workflow with apostrophe & script chars in name
        await page.locator('#sidebar [data-view="workflows"]').click()
        wf_btn = page.locator('#wfGrid [data-wf-action="trigger"]').first
        await expect(wf_btn).to_be_visible()
        await wf_btn.click()
        await expect(page.locator('#trigModalTitle')).to_contain_text("Client's Webhook")
        assert not await page.evaluate('Boolean(window.__xss)')
        await page.keyboard.press('Escape')

        # 3. Memory failure clears 'loading…' and displays Retry
        await page.locator('#sidebar [data-view="memory"]').click()
        await expect(page.locator('#memSections')).not_to_contain_text('loading')
        await expect(page.locator('#memSections').get_by_role('button', name='Retry')).to_be_visible()

        # 4. Empty Websites list does NOT request /api/websites/issa-ai (no 404)
        await page.locator('#sidebar [data-view="websites"]').click()
        await expect(page.locator('#wPreviewStatus')).to_contain_text('No websites configured')
        await page.locator('#wMainTabs [data-wtab="website"]').click()
        await expect(page.locator('#wAllSitesList').get_by_role('button', name='Create a site')).to_be_visible()
        assert not any('issa-ai' in u for u in requested_site_urls), requested_site_urls

        assert not page_errors, page_errors
        print(json.dumps({'ok': True, 'cron_apostrophe': True, 'wf_xss_safe': True, 'memory_error_clear': True, 'empty_websites_no_404': True}))
        await browser.close()


if __name__ == '__main__':
    asyncio.run(main())
