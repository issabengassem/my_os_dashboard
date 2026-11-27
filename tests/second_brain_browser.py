import asyncio
import json
import sys
from pathlib import Path
from playwright.async_api import async_playwright, expect

BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:3016'


async def main():
    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch(headless=True)
        page = await browser.new_page(viewport={'width': 1440, 'height': 1000})
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))

        async def route_api(route):
            request_path = route.request.url.split('/api/', 1)[-1]
            if request_path == 'second-brain/rebuild':
                await route.fulfill(json={'ok': True, 'notesCount': 0, 'connectionsCount': 0})
            elif request_path.startswith(('second-brain/', 'graph', 'node')):
                await route.continue_()
            else:
                await route.fulfill(json={'ok': True})

        await page.route('**/api/**', route_api)
        await page.goto(BASE, wait_until='domcontentloaded')
        await page.locator('#sidebar [data-view="brain"]').click()
        await expect(page.locator('#brainSyncStatus')).to_have_text('Up to date')
        await page.locator('#rebuildBrainBtn').click()
        await expect(page.locator('#rebuildBrainBtn')).to_be_enabled(timeout=30000)
        await expect(page.locator('#brainSyncStatus')).to_have_text('Up to date')
        await page.locator('#brainSearchInput').fill('logo_fixed')
        await page.locator('#brainSearchInput').press('Enter')
        await expect(page.locator('#brainSearchResults')).to_contain_text('AI Build Lab')
        response = await page.request.get(BASE + '/api/second-brain/search?q=logo_fixed')
        results = (await response.json())['results']
        assert any(note['source'] == 'executive-assistant' and note['kind'] == 'history' for note in results)
        await page.locator('#brainIframe').scroll_into_view_if_needed()
        frame = page.frame_locator('#brainIframe')
        await expect(frame.locator('canvas').first).to_be_visible(timeout=30000)
        graph_response = await page.request.get(BASE + '/api/graph')
        graph = await graph_response.json()
        history = next(node for node in graph['nodes'] if node['source'] == 'executive-assistant' and node['kind'] == 'history')
        note_response = await page.request.get(BASE + '/api/node?id=' + history['id'])
        assert 'markdown' in await note_response.json()
        assert len(graph['nodes']) == int(await page.locator('#brainStatNotes').inner_text())
        assert not errors, errors
        output = Path('artifacts/second-brain')
        output.mkdir(parents=True, exist_ok=True)
        await page.screenshot(path=str(output / 'synced.png'), full_page=True)
        print(json.dumps({'notes': len(graph['nodes']), 'sources': len(graph['sources']),
                          'connections': len(graph['links']), 'search': 'logo_fixed history found',
                          'canvas': 'visible', 'page_errors': errors}, indent=2))
        await browser.close()


asyncio.run(main())
