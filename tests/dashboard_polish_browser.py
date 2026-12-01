"""Check dashboard feedback under controlled loading and streaming in Chromium."""
import asyncio
import json
import sys

from playwright.async_api import async_playwright, expect


BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:3000'
EASING = 'cubic-bezier(0.2, 0.65, 0.3, 1)'
STREAM = """
  const nativeFetch = window.fetch;
  window.fetch = function (url, options) {
    if (!String(url).endsWith('/api/chat/stream')) return nativeFetch.call(this, url, options);
    return Promise.resolve(new Response(new ReadableStream({
      start(controller) {
        window.emitFixture = (event, data) => {
          controller.enqueue(new TextEncoder().encode(
            'event: ' + event + '\\ndata: ' + JSON.stringify(data) + '\\n\\n'
          ));
          if (event === 'done') controller.close();
        };
      }
    }), { headers: {'Content-Type': 'text/event-stream'} }));
  };
"""


async def main():
    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch()
        page = await browser.new_page(viewport={'width': 1440, 'height': 900})
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        await page.add_init_script(STREAM)

        async def hold(pattern, **response):
            gate = asyncio.Event()

            async def handle(route):
                await gate.wait()
                await route.fulfill(**response)

            await page.route(pattern, handle)
            return gate

        chats = [{
            'id': 'a1',
            'title': 'Plan the vegetable garden',
            'updatedAt': '2026-11-27T00:00:00Z',
        }]
        history_gate = await hold('**/api/chats', json={'ok': True, 'chats': chats})
        skills_gate = await hold('**/api/skills', json={'ok': True, 'skills': []})
        mem_gate = await hold('**/api/memory', json={
            'ok': True, 'provider': 'built-in',
            'documents': {
                'MEMORY.md': {
                    'state': 'ready', 'content': '## Schedule\nA plan', 'bytes': 18,
                    'revision': 'rev-1', 'readAt': 1795551765000,
                },
                'USER.md': {'state': 'missing'},
            },
            'sections': [{'title': 'Schedule', 'preview': 'A plan', 'lines': 2, 'chars': 18}],
        })
        graph_gate = await hold('**/second-brain/index.html', body='<canvas></canvas>', content_type='text/html')
        search_gate = await hold('**/api/second-brain/search?*', json={'ok': True, 'results': []})
        health_gate = await hold('**/api/hermes/status?fresh=1', json={'ok': True, 'state': 'ready'})
        await page.route('**/api/hermes/status', lambda route: route.fulfill(json={'ok': True, 'state': 'offline'}))

        async def view(name):
            nav = page.locator(f'#sidebar [data-view="{name}"]')
            await nav.click()
            await expect(nav).to_have_attribute('aria-current', 'page')
            await expect(page.locator(f'#view-{name}')).to_be_visible()

        async def shimmer(selector):
            piece = page.locator(selector).locator('.skeleton-piece').first
            await expect(piece).to_be_visible()
            assert await piece.evaluate("""node => {
              const style = getComputedStyle(node, '::after');
              return style.animationName === 'skeleton-sweep' && style.animationDuration === '1.65s';
            }""")

        await page.goto(BASE, wait_until='domcontentloaded')
        status = page.locator('#vpsPill')
        await expect(status).to_contain_text('Service unavailable')
        await status.click()
        await expect(status).to_contain_text('Checking')
        health_gate.set()
        await expect(status).to_contain_text('Service available')
        assert await status.get_attribute('data-state') == 'ready'

        await view('skills')
        await shimmer('#skillsGrid')
        skills_gate.set()
        await expect(page.get_by_role('button', name='Refresh skills')).to_be_visible()
        await view('memory')
        await shimmer('#memSections')
        mem_gate.set()
        card = page.locator('#memSections .card').first
        await expect(card).to_contain_text('Schedule')
        await expect(page.locator('#memFull')).to_contain_text('A plan')
        initial_border = await card.evaluate('el => getComputedStyle(el).borderTopColor')
        await card.hover()
        await expect(card).not_to_have_css('border-top-color', initial_border)

        await view('brain')
        await shimmer('#view-brain .dashboard-frame-placeholder')
        graph_gate.set()
        await expect(page.locator('#view-brain .dashboard-frame-placeholder')).to_be_hidden()
        await page.locator('#brainSearchInput').fill('No matching record')
        await page.locator('#brainSearchInput').press('Enter')
        await shimmer('#brainSearchResults')
        search_gate.set()
        await expect(page.get_by_role('button', name='Change search')).to_be_visible()
        await page.get_by_role('button', name='Change search').click()
        await expect(page.locator('#brainSearchInput')).to_be_focused()

        await view('chats')
        await shimmer('#chatList')
        history_gate.set()
        thread = page.locator('#chatList [data-chat-action="open"]').first
        await expect(thread).to_contain_text('Plan the vegetable garden')
        await thread.hover()
        await expect(thread.locator('..').locator('.chat-thread-actions')).to_have_css('opacity', '1')

        for selector in ('#modelBtn', '#botProfileBtn', '#chatMicBtn', '#sendBtn', '#sidebar [data-view="chats"]'):
            control = page.locator(selector)
            await control.hover()
            durations = await control.evaluate("el => getComputedStyle(el).transitionDuration.split(', ')")
            assert all(duration == '0.15s' for duration in durations), (selector, durations)
            assert await control.evaluate("el => getComputedStyle(el).transitionTimingFunction.includes('" + EASING + "')")
            await expect(control).not_to_have_css('filter', 'none')
        assert await page.locator('#view-chats').evaluate("el => getComputedStyle(el).animationDuration") == '0.3s'

        await page.locator('#modelBtn').click()
        effort = page.locator('#modelDrop [data-e="LOW"]')
        await effort.click()
        await expect(page.locator('#effPill')).to_contain_text('low · 25 turns')
        await page.keyboard.press('Escape')
        await page.locator('#app-main').focus()
        await page.keyboard.press('Tab')
        await expect(page.get_by_role('link', name='Skip to message composer')).to_be_focused()
        await page.keyboard.press('Enter')
        composer = page.locator('#chatInput')
        await expect(composer).to_be_focused()
        await expect(composer).to_have_css('outline-style', 'solid')
        await composer.fill('Plan the vegetable garden')
        await composer.press('Enter')
        await shimmer('#conv')

        async def emit(event, data):
            await page.evaluate('([event, data]) => window.emitFixture(event, data)', [event, data])

        async def frame():
            return await page.evaluate("""() => Object.fromEntries(
              ['topbar', 'sidebar', 'chatToolbar', 'chatList', 'chatComposer'].map(id => {
                const {x,y,right,bottom} = document.getElementById(id).getBoundingClientRect();
                return [id, [x,y,right,bottom]];
              })
            )""")

        await emit('meta', {'threadId': 'a1'})
        await expect(thread).to_have_attribute('aria-current', 'true')
        before = await frame()
        first = 'First paragraph.\n\n' + 'Water the garden regularly.\n\n' * 65
        await emit('token', {'text': first})
        reply = page.locator('#conv .assistantcard').last
        assert await reply.evaluate("el => getComputedStyle(el).animationName") == 'dashboard-enter'
        assert await page.evaluate('chatAtBottom()')
        jump = page.get_by_role('button', name='Scroll to latest message')
        await expect(jump).to_be_hidden()
        await page.locator('#conv').evaluate('el => { el.scrollTop = 100; }')
        await expect(jump).to_be_visible()
        second = 'A second update from Hermes.\n\n' + 'Water again.\n\n' * 65
        await emit('token', {'text': second})
        await expect(reply).to_contain_text('A second update')
        assert await page.locator('#conv').evaluate('el => el.scrollTop') == 100
        await jump.click()
        await expect(jump).to_be_hidden()
        final = first + second + '\n\nGarden plan complete.'
        await emit('done', {'ok': True, 'output': final})
        await expect(reply).to_contain_text('Garden plan complete.')
        speak = reply.get_by_role('button', name='Speak reply')
        await expect(speak).to_be_visible()
        await speak.hover()
        await expect(speak).not_to_have_css('filter', 'none')
        assert await page.evaluate('chatAtBottom()')
        assert await frame() == before
        assert await page.evaluate('window.scrollY === 0 && document.documentElement.scrollHeight === innerHeight')

        await page.set_viewport_size({'width': 390, 'height': 844})
        await expect(page.locator('#sidebar')).to_be_hidden()
        await page.locator('#menuBtn').click()
        await expect(page.locator('#sidebar')).to_have_css('transition-duration', '0.3s')
        await expect(page.locator('#sidebarCloseBtn')).to_be_focused()
        await page.keyboard.press('Escape')
        await expect(page.locator('#sidebar')).to_be_hidden()
        assert await page.evaluate('document.documentElement.scrollWidth === innerWidth')
        await page.emulate_media(reduced_motion='reduce')
        assert await page.locator('#view-chats').evaluate("el => parseFloat(getComputedStyle(el).animationDuration) < 0.001")
        assert not errors, errors
        print(json.dumps({'views': ['home', 'skills', 'memory', 'brain', 'chats'],
                          'stream_follow': True, 'fixed_geometry': True, 'page_errors': errors}))
        await browser.close()


asyncio.run(main())
