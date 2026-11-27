import asyncio, json
from playwright.async_api import async_playwright

async def main():
    out = {'tabs': {}, 'mobile': {}, 'commands': {}, 'dropdowns': {}, 'errors': []}
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        page = await browser.new_page(viewport={'width': 1600, 'height': 1000})
        page.on('pageerror', lambda e: out['errors'].append(str(e)))
        await page.goto('http://127.0.0.1:3000', wait_until='domcontentloaded')
        for tab in ['home','websites','design','skills','memory','brain','activity','chats','cron','workflows','terminal']:
            await page.locator(f'#sidebar [data-view="{tab}"]').click()
            out['tabs'][tab] = await page.evaluate('''() => ({
              active: [...document.querySelectorAll('.view.on')].map(x => x.id),
              top: Math.round(document.querySelector('.view.on').getBoundingClientRect().top),
              width: document.documentElement.scrollWidth,
              viewport: innerWidth
            })''')
        await page.locator('#sidebar [data-view="chats"]').click()
        for button, panel in [('botProfileBtn','botDrop'),('modelBtn','modelDrop')]:
            await page.locator('#'+button).click()
            out['dropdowns'][panel] = await page.locator('#'+panel).evaluate('''e => ({
              display:getComputedStyle(e).display, background:getComputedStyle(e).backgroundColor,
              opacity:getComputedStyle(e).opacity,
              parentOverflow:getComputedStyle(e.parentElement.parentElement).overflow,
              z:getComputedStyle(e).zIndex
            })''')
        await page.locator('#sidebar [data-view="terminal"]').click()
        await page.evaluate('window.capturedCommands=[]; window.termQuick=(cmd)=>window.capturedCommands.push(cmd)')
        for name in ['CODEX','GEMINI CLI','⚡ HERMES']:
            await page.locator('#termChipsLocal button', has_text=name).first.click()
        out['commands']['local'] = await page.evaluate('window.capturedCommands')
        await page.locator('#termTabVps').click()
        await page.locator('#termChipsVps button', has_text='HERMES').first.click()
        out['commands']['vps'] = await page.evaluate('window.capturedCommands')
        await page.set_viewport_size({'width': 390, 'height': 844})
        for tab in ['home','websites','design','skills','memory','brain','activity','chats','cron','workflows','terminal']:
            await page.evaluate('(tab) => show(tab)', tab)
            out['mobile'][tab] = await page.evaluate('''() => ({
              active: [...document.querySelectorAll('.view.on')].map(x => x.id),
              width: document.documentElement.scrollWidth,
              viewport: innerWidth,
              top: Math.round(document.querySelector('.view.on').getBoundingClientRect().top)
            })''')
        await browser.close()
    print(json.dumps(out, indent=2))

asyncio.run(main())
