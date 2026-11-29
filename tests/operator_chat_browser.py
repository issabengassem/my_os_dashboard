"""Verify the app shell and Operator Chat in Chromium.

Run with an isolated server URL. Pass --live to also exercise DeepSeek and
delete the conversation created by the check.
"""
import argparse
import json
import re

from playwright.sync_api import expect, sync_playwright


TABS = (
    'home', 'jarvis', 'websites', 'design', 'skills', 'memory', 'brain',
    'activity', 'chats', 'cron', 'workflows', 'terminal', 'agent',
)
LONG_REPLY = '\n\n'.join(
    f'### Paragraph {n}\n' + 'This is part of the long streamed reply. ' * 18
    for n in range(1, 31)
)


def open_view(page, view, mobile):
    if mobile:
        page.locator('#menuBtn').click()
        expect(page.locator('#menuBtn')).to_have_attribute('aria-expanded', 'true')
        nav = page.locator('#sidebar').bounding_box()
        assert nav['y'] == 0 and nav['height'] == page.viewport_size['height'], nav
    page.locator(f'#sidebar [data-view="{view}"]').click()
    expect(page.locator(f'#view-{view}')).to_be_visible()
    if mobile:
        expect(page.locator('#sidebar')).to_be_hidden()


def geometry(page):
    return page.evaluate("""() => {
      const rect = selector => {
        const { x, y, right, bottom } = document.querySelector(selector).getBoundingClientRect();
        return { x, y, right, bottom };
      };
      const main = document.querySelector('#app-main');
      const feed = document.querySelector('#conv');
      const list = document.querySelector('#chatList');
      const root = document.documentElement;
      return {
        header: rect('#topbar'), sidebar: rect('#sidebar'), main: rect('#app-main'),
        list: rect('#chatList'), toolbar: rect('#chatToolbar'),
        composer: rect('#chatComposer'), feed: rect('#conv'),
        body: [document.body.scrollWidth, document.body.scrollHeight, document.body.scrollTop],
        root: [root.scrollWidth, root.scrollHeight, root.scrollTop],
        scroll: [main.scrollTop, list.scrollTop, feed.scrollTop, window.scrollY],
        viewport: [innerWidth, innerHeight],
        mainWidth: [main.scrollWidth, main.clientWidth],
      };
    }""")


def check_bounds(state, chat=False):
    width, height = state['viewport']
    for region in ('root', 'body'):
        assert state[region][0] <= width and state[region][1] <= height, state
        assert state[region][2] == 0, state
    assert state['header']['y'] == 0 and state['main']['y'] == state['header']['bottom'], state
    assert state['scroll'][3] == 0, state
    assert state['mainWidth'][0] == state['mainWidth'][1], state
    if chat:
        assert state['feed']['bottom'] == state['composer']['y'], state
        assert state['toolbar']['bottom'] == state['feed']['y'], state
        for region in ('list', 'toolbar', 'composer', 'feed'):
            rect = state[region]
            assert 0 <= rect['x'] < rect['right'] <= width, state
            assert state['header']['bottom'] <= rect['y'] < rect['bottom'] <= height, state


def check_layout(browser, base, width, height):
    page = browser.new_page(viewport={'width': width, 'height': height}, has_touch=width < 500)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    chats = [
        {'id': f'fixture-{n}', 'title': f'Planning the garden {n}',
         'updatedAt': '2026-11-27T12:00:00.000Z'}
        for n in range(40)
    ]
    page.route('**/api/chats', lambda route: route.fulfill(json={'ok': True, 'chats': chats}))
    frames = [
        ('meta', {'threadId': chats[0]['id']}),
        ('token', {'text': LONG_REPLY}),
        ('done', {'ok': True, 'output': LONG_REPLY}),
    ]
    page.route('**/api/chat/stream', lambda route: route.fulfill(
        content_type='text/event-stream',
        body=''.join(f'event: {name}\ndata: {json.dumps(data)}\n\n' for name, data in frames),
    ))
    page.goto(base, wait_until='domcontentloaded')
    page.keyboard.press('Tab')
    skip = page.get_by_role('link', name='Skip to main content')
    expect(skip).to_be_focused()
    page.keyboard.press('Enter')
    expect(page.locator('main')).to_be_focused()

    mobile = width < 880
    for view in TABS:
        open_view(page, view, mobile)
        before = geometry(page)
        scroll_pane = '#jarvisScroll' if view == 'jarvis' else '#app-main'
        pane = page.locator(scroll_pane)
        pane.evaluate('(main) => main.scrollTop = main.scrollHeight')
        after = geometry(page)
        check_bounds(after, chat=view == 'chats')
        assert after['header'] == before['header'] and after['sidebar'] == before['sidebar'], view
        if view in ('home', 'jarvis'):
            assert pane.evaluate('main => main.scrollTop') > 0, view

    if mobile:
        page.locator('#menuBtn').click()
    page.locator('#sidebar').get_by_role('button', name='Settings').click()
    settings = page.locator('#settingsModal')
    expect(settings).to_be_visible()
    assert settings.evaluate("""dialog => {
      const panel = dialog.firstElementChild;
      return panel.scrollWidth <= panel.clientWidth && panel.getBoundingClientRect().bottom <= innerHeight;
    }""")
    settings.get_by_role('button', name='Close settings').click()
    if mobile:
        page.keyboard.press('Escape')
        expect(page.locator('#menuBtn')).to_be_focused()
    open_view(page, 'chats', mobile)
    expect(page.locator('#chatList .chat-thread')).to_have_count(40)
    for trigger, dropdown in (('#modelBtn', '#modelDrop'), ('#botProfileBtn', '#botDrop')):
        page.locator(trigger).click()
        menu = page.locator(dropdown)
        expect(menu).to_be_visible()
        bounds = menu.bounding_box()
        assert 0 <= bounds['x'] and bounds['x'] + bounds['width'] <= width, bounds
        assert 0 <= bounds['y'] and bounds['y'] + bounds['height'] <= height, bounds
        page.locator(trigger).click()
    page.locator('main').focus()
    page.keyboard.press('Tab')
    expect(page.get_by_role('link', name='Skip to message composer')).to_be_focused()
    page.keyboard.press('Enter')
    composer = page.get_by_role('textbox', name='Message Hermes', exact=True)
    expect(composer).to_be_focused()
    assert composer.evaluate("(el) => getComputedStyle(el).outlineStyle") == 'solid'
    assert geometry(page)['scroll'] == [0, 0, 0, 0]
    composer.fill('Plan a garden for pollinators')
    composer.press('Enter')
    expect(page.locator('#sendBtn')).to_be_enabled()
    expect(page.locator('#conv')).to_contain_text('Paragraph 30')

    feed = page.locator('#conv')
    feed.evaluate('(feed) => feed.scrollTop = 0')
    before = geometry(page)
    feed.hover()
    page.mouse.wheel(0, 1000)
    page.wait_for_function("document.querySelector('#conv').scrollTop > 0")
    after = geometry(page)
    check_bounds(after, chat=True)
    assert after['scroll'][0:2] == [0, 0], after
    assert all(after[region] == before[region] for region in ('header', 'sidebar', 'list', 'toolbar', 'composer', 'feed'))
    list_box = page.locator('#chatList')
    list_box.evaluate('(list) => list.scrollTop = list.scrollHeight')
    history_scroll = geometry(page)['scroll']
    assert history_scroll[1] > 0 and history_scroll[2] == after['scroll'][2], history_scroll

    # Verify Copy, Edit, Quote selection/button, and Voice dictation staying in composer
    if width >= 1024:
        captured_requests = []
        page.unroute('**/api/chat/stream')
        def handle_stream(route):
            body = json.loads(route.request.post_data or '{}')
            captured_requests.append(body)
            route.fulfill(
                content_type='text/event-stream',
                body=''.join(f'event: {n}\ndata: {json.dumps(d)}\n\n' for n, d in frames),
            )
        page.route('**/api/chat/stream', handle_stream)

        # User Copy & Edit
        first_row = page.locator('#chatMessages .chat-msg-row').first
        expect(first_row.get_by_role('button', name='Copy', exact=True)).to_be_visible()
        first_row.get_by_role('button', name='Edit', exact=True).click()
        edit_box = first_row.locator('textarea')
        expect(edit_box).to_be_visible()
        edit_box.fill('Edited pollinator question')
        first_row.get_by_role('button', name='Save & Send').click()
        expect(page.locator('#sendBtn')).to_be_enabled(timeout=10000)
        expect(page.locator('#conv .userbubble').first).to_have_text('Edited pollinator question')
        assert captured_requests[-1].get('editIndex') == 0, captured_requests

        # Quote from assistant answer card into composer quote chip + send
        quote_btn = page.locator('#conv .assistantcard').first.locator('.jarvis-bubble-quote')
        expect(quote_btn).to_be_visible()
        quote_btn.click()
        expect(page.locator('#chatQuoteBar')).to_be_visible()
        expect(composer).to_be_focused()
        composer.fill('Summarize this line only')
        composer.press('Enter')
        expect(page.locator('#sendBtn')).to_be_enabled(timeout=10000)
        assert '> ' in captured_requests[-1].get('message', '') and 'Summarize this line only' in captured_requests[-1].get('message', ''), captured_requests[-1]
        expect(page.locator('#chatQuoteBar')).to_be_hidden()

        # Highlight selection floating Ask popover test
        page.evaluate("""() => {
          const card = document.querySelector('#conv .assistantcard');
          const walker = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
          const node = walker.nextNode();
          if (node && node.textContent.length > 10) {
            const range = document.createRange();
            range.setStart(node, 0);
            range.setEnd(node, Math.min(18, node.textContent.length));
            const sel = window.getSelection();
            sel.removeAllRanges();
            sel.addRange(range);
            card.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
          }
        }""")
        expect(page.locator('#chatQuoteFloat')).to_be_visible(timeout=3000)
        page.locator('#chatQuoteFloat').click()
        expect(page.locator('#chatQuoteBar')).to_be_visible()
        page.locator('#chatQuoteClearBtn').click()
        expect(page.locator('#chatQuoteBar')).to_be_hidden()

        # Dictated voice transcription via mic button populates #chatInput WITHOUT auto-sending
        count_before = len(captured_requests)
        page.evaluate("""() => {
          window.setJarvisSttMode('browser');
          window.SpeechRecognition = function () {
            this.start = () => setTimeout(() => {
              if (this.onresult) this.onresult({ results: [[{ transcript: 'Dictated draft text' }]] });
            }, 20);
          };
          document.getElementById('chatInput').value = '';
        }""")
        page.locator('#chatMicBtn').click()
        expect(composer).to_have_value('Dictated draft text', timeout=5000)
        page.wait_for_timeout(120)
        assert len(captured_requests) == count_before, 'Voice dictation must NOT auto-send in Operator Chat'
        composer.fill('Dictated draft text edited')
        composer.press('Enter')
        expect(page.locator('#sendBtn')).to_be_enabled(timeout=10000)
        assert captured_requests[-1].get('message') == 'Dictated draft text edited', captured_requests[-1]
        page.evaluate("() => window.setJarvisSttMode('whisper')")

        # Auto-Fallback toggle between model selector and Second Brain button
        fb_btn = page.locator('#chatFallbackBtn')
        expect(fb_btn).to_be_visible()
        expect(fb_btn).to_have_attribute('aria-pressed', 'false')
        assert 'Auto-Fallback: OFF' in fb_btn.inner_text()
        assert captured_requests[-1].get('allowFallback') is False, captured_requests[-1]
        model_box = page.locator('#modelBtn').bounding_box()
        fb_box = fb_btn.bounding_box()
        brain_box = page.locator('#brainToggleBtn').bounding_box()
        assert model_box['x'] < fb_box['x'] < brain_box['x'], (model_box, fb_box, brain_box)
        fb_btn.click()
        expect(fb_btn).to_have_attribute('aria-pressed', 'true')
        assert 'on' in (fb_btn.get_attribute('class') or '').split()

        # Rich GFM table, italic emphasis, callout, and local Mermaid diagram SVG rendering
        rich_md = (
            "## Comparison\n\n"
            "Focused on *discovering patterns you didn't know to look for*.\n\n"
            "| | Data analysis | Data mining |\n"
            "|---|---|---|\n"
            "| **Starting point** | A hypothesis | No predefined hypothesis |\n"
            "| **Output** | Insight | Patterns & models |\n\n"
            "> [!TIP] Use Mermaid blocks for schemas.\n\n"
            "```mermaid\nflowchart LR\n  A[Raw Data] --> B{Process}\n  B --> C[Insights]\n```"
        )
        rich_frames = [
            ('meta', {'threadId': 'mock-rich', 'provider': 'deepseek-api', 'model': 'deepseek-v4-flash'}),
            ('token', {'text': rich_md}),
            ('done', {'ok': True, 'via': 'deepseek-api', 'model': 'deepseek-v4-flash', 'output': rich_md}),
        ]
        rich_reqs = []
        page.unroute('**/api/chat/stream')
        def handle_rich(route):
            rich_reqs.append(json.loads(route.request.post_data or '{}'))
            route.fulfill(
                content_type='text/event-stream',
                body=''.join(f'event: {n}\ndata: {json.dumps(d)}\n\n' for n, d in rich_frames),
            )
        page.route('**/api/chat/stream', handle_rich)
        composer.fill('Show comparison table and schema')
        composer.press('Enter')
        expect(page.locator('#sendBtn')).to_be_enabled(timeout=10000)
        assert rich_reqs[-1].get('allowFallback') is True, rich_reqs[-1]
        fb_btn.click()
        expect(fb_btn).to_have_attribute('aria-pressed', 'false')
        expect(page.locator('#conv table.md-table th')).to_have_count(3)
        expect(page.locator('#conv table.md-table')).to_contain_text('No predefined hypothesis')
        expect(page.locator('#conv em')).to_contain_text("discovering patterns you didn't know to look for")
        expect(page.locator('#conv .md-callout-tip')).to_be_visible()
        diagram_svg = page.locator('#conv .md-diagram-card svg')
        expect(diagram_svg).to_be_visible(timeout=10000)
        assert diagram_svg.bounding_box()['width'] > 40 and diagram_svg.bounding_box()['height'] > 20
        page.locator('#conv .md-diagram-card [data-md-action="toggle-code"]').click()
        expect(page.locator('#conv .md-diagram-card .md-diagram-source')).to_be_visible()
        page.locator('#conv .md-diagram-card [data-md-action="toggle-code"]').click()
        expect(diagram_svg).to_be_visible()

    assert not errors, errors
    print(json.dumps({'viewport': [width, height], 'views': len(TABS), 'before': before,
                      'after': after, 'listScroll': history_scroll[1], 'pageErrors': errors}), flush=True)
    page.close()


def check_live(browser, base):
    page = browser.new_page()
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    title = 'Germinate basil seeds indoors'
    prompt = f'How do I {title.lower()}? In your brief answer, call the seed tray "Amber Fern".'
    thread_id = None
    try:
        page.goto(base, wait_until='domcontentloaded')
        open_view(page, 'chats', False)
        page.evaluate("setModel('deepseek-v4-flash', 'deepseek'); brainContextActive = false")
        composer = page.locator('#chatInput')
        composer.fill(prompt)
        with page.expect_response('**/api/chat/stream', timeout=120000) as stream:
            composer.press('Enter')
        thread = page.get_by_role('button', name=re.compile(f'^{re.escape(title)}'))
        expect(thread).to_be_visible(timeout=15000)
        thread_id = thread.locator('..').get_attribute('data-id')
        expect(page.locator('#sendBtn')).to_be_enabled(timeout=120000)
        first_stream = stream.value.text()
        assert 'event: done' in first_stream and '"via":"deepseek-api"' in first_stream, first_stream[-500:]
        expect(page.locator('#conv .assistantcard')).to_contain_text('Amber Fern')

        page.reload(wait_until='domcontentloaded')
        open_view(page, 'chats', False)
        expect(thread).to_be_visible()
        thread.click()
        expect(page.locator('#conv .userbubble')).to_have_text(prompt)
        expect(page.locator('#conv .assistantcard')).to_contain_text('Amber Fern')
        expect(page.locator('#tokline')).to_contain_text('DIRECT · DEEPSEEK')
        assert not re.search(r'\bChat [0-9a-f]{6,}\b', page.locator('#chatList').inner_text(), re.I)
        composer.fill('What nickname did I give the seed tray? Reply with that nickname only.')
        with page.expect_response('**/api/chat/stream', timeout=120000) as stream:
            composer.press('Enter')
        expect(page.locator('#sendBtn')).to_be_enabled(timeout=120000)
        assert 'event: done' in stream.value.text()
        expect(page.locator('#conv .assistantcard').last).to_contain_text('Amber Fern')
        expect(page.locator('#conv .assistantcard')).to_have_count(2)

        page.get_by_role('button', name=f'Rename {title}').focus()
        page.keyboard.press('Enter')
        page.get_by_label('Rename conversation').fill('Indoor basil planting notes')
        page.get_by_role('button', name='Save', exact=True).click()
        renamed = page.get_by_role('button', name=re.compile('^Indoor basil planting notes'))
        expect(renamed).to_be_visible()
        page.get_by_role('button', name='Delete Indoor basil planting notes').focus()
        page.keyboard.press('Enter')
        page.locator('#confirmYes').click()
        expect(renamed).to_have_count(0)
        assert page.request.get(f'{base}/api/chats/{thread_id}').status == 404
        assert not errors, errors
        print(json.dumps({'live': 'deepseek-api', 'persistedTurns': 2, 'renamed': True,
                          'deleted': True, 'pageErrors': errors}), flush=True)
    finally:
        if thread_id:
            page.request.delete(f'{base}/api/chats/{thread_id}')
        page.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('base')
    parser.add_argument('--live', action='store_true')
    args = parser.parse_args()
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch()
        for width, height in [(1440, 900), (390, 844)]:
            check_layout(browser, args.base.rstrip('/'), width, height)
        if args.live:
            check_live(browser, args.base.rstrip('/'))
        browser.close()
