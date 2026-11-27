"""Browser integration tests. Provider writes are stubbed to avoid executing jobs/billing.
Local dashboard APIs, real store iframe and terminal are exercised live.
"""
import asyncio, json, re, sys, base64
from pathlib import Path
from playwright.async_api import async_playwright, expect
BASE=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:3000'
OUT=Path('artifacts/regression');OUT.mkdir(parents=True,exist_ok=True)
PNG=base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lXcAAAAASUVORK5CYII=')

async def main():
  results=[]; errors=[]; posts=[]
  async with async_playwright() as p:
    browser=await p.chromium.launch(headless=True)
    page=await browser.new_page(viewport={'width':1600,'height':1000})
    page.on('pageerror',lambda e:errors.append(str(e)))
    async def stub(route):
      req=route.request;url=req.url
      if req.method=='POST':posts.append({'path':url.split('/api/')[1],'body':req.post_data_json})
      if '/design/generate' in url: data={'ok':True,'taskId':'regression-task','status':'queued'}
      elif '/design/status/' in url: data={'ok':True,'status':'completed','localAsset':{'type':'image','localPath':'/tuiglo-assets/hero/hero_poster.png'}}
      elif '/design/upload-reference' in url: data={'ok':True,'url':'/media/references/regression-fixture.png'}
      elif '/chat/stream' in url: data={'ok':True,'content':'**Verified**\n```js\nconst value = 1;\n```\n<script>throw 1</script>','model':'test'}
      elif '/api/hermes' in url: data={'ok':True,'output':'Hermes **reply**','via':'vps'}
      elif '/settings/keys' in url: data={'ok':True}
      elif '/cron/trigger' in url: data={'ok':False,'error':'Test scheduler unavailable'}
      else: data={'ok':False,'error':'Test workflow unavailable'}
      await route.fulfill(json=data)
    for glob in ['**/api/design/generate','**/api/design/status/**','**/api/design/upload-reference','**/api/chat/stream','**/api/hermes','**/api/settings/keys','**/api/cron/trigger','**/api/n8n/trigger/**','**/api/n8n/toggle/**']:
      await page.route(glob,stub)
    await page.goto(BASE,wait_until='domcontentloaded')
    await page.wait_for_function("typeof designGenerating !== 'undefined'")
    for tab in ['home','websites','design','skills','memory','brain','activity','chats','cron','workflows','terminal']:
      await page.locator(f'#sidebar [data-view="{tab}"]').click()
      await expect(page.locator('#view-'+tab)).to_be_visible()
      results.append('navigation: '+tab)
    # Store selection, real Next.js iframe, canvas left and inspector right.
    await page.locator('#sidebar [data-view="websites"]').click()
    await page.locator('#wSiteSelect').select_option('tuiglo-store')
    await expect(page.locator('#wPreviewIframe')).to_have_attribute('src',re.compile('/store-preview/'))
    preview_origin=await page.evaluate('window.storePreviewOrigin')
    for _ in range(100):
      preview_frame=next((f for f in page.frames if f.url.startswith(preview_origin+'/')),None)
      if preview_frame: break
      await page.wait_for_timeout(200)
    assert preview_frame, 'The real Tuiglo preview did not navigate to its own origin'
    frame=page.frame_locator('#wPreviewIframe')
    await expect(frame.locator('h1').first).to_be_visible(timeout=60000)
    await expect(frame.locator('[data-key="hero.line1"]')).to_be_visible(timeout=30000)
    assert await frame.locator('#sidebar').count()==0
    left=await page.locator('#wWorkspaceContainer > div').nth(0).bounding_box()
    right=await page.locator('#wWorkspaceContainer > div').nth(1).bounding_box()
    assert left['x']<right['x']
    await frame.locator('[data-key="hero.line1"]').click()
    await expect(page.locator('#wAiSelectedBadge')).to_contain_text('Hero')
    await page.locator('[data-wtab="copy"]').click()
    await expect(page.locator('#wLocalCopyNotice')).to_be_visible()
    await expect(page.locator('#inp-hero-line2')).to_be_hidden()
    await page.locator('#inp-hero-line1').fill('Browser regression headline')
    await expect(frame.locator('h1').first).to_have_text('Browser regression headline')
    await page.locator('#inp-hero-cta').fill('Shop the test collection')
    await expect(frame.locator('[data-key="hero.cta"]')).to_have_text('Shop the test collection')
    await page.screenshot(path=str(OUT/'01-website-desktop.png'))
    await page.locator('#btnDeviceTablet').click()
    await expect(page.locator('#wDeviceFrame')).to_have_class(re.compile('device-tablet'))
    await page.screenshot(path=str(OUT/'02-website-tablet.png'))
    await page.evaluate("activeAssetForModal='hero-orb'; applyGraphicUrl('/tuiglo-assets/hero/hero_poster.png')")
    await expect(frame.locator('img[data-asset-id="hero-orb"]')).to_have_attribute('src',re.compile(r'^'+re.escape(BASE)+r'/tuiglo-assets/hero/hero_poster.png$'))
    results += ['Tuiglo real preview isolation and layout','preview click-to-edit and copy sync','preview image replacement and tablet']
    # Design catalog and duration estimates.
    await page.locator('#sidebar [data-view="design"]').click()
    await page.locator('#dProvBtn-kie').click()
    await page.locator('#dModeStill').click()
    assert await page.locator('#dModelSelect option').count()==21
    for i in range(21):
      await page.locator('#dCustomModelPicker > button').click()
      choice=page.locator('#dCustomModelMenu [data-model-val]').nth(i)
      value=await choice.get_attribute('data-model-val');await choice.click()
      await expect(page.locator('#dModelSelect')).to_have_value(value)
    await page.locator('#dModeVideo').click()
    assert await page.locator('#dModelSelect option').count()==20
    for i in range(20):
      await page.locator('#dCustomModelPicker > button').click()
      choice=page.locator('#dCustomModelMenu [data-model-val]').nth(i)
      value=await choice.get_attribute('data-model-val');await choice.click()
      await expect(page.locator('#dModelSelect')).to_have_value(value)
    costs=[]
    for duration in ['4s','5s','8s','10s','15s']:
      await page.locator('#dDur-'+duration).click();costs.append(await page.locator('#dCreditEstimate').inner_text())
    assert len(set(costs))==5
    results+=['all 21 Kie image and 20 video options selectable','five duration estimates']
    await page.locator('#dProvBtn-higgsfield').click()
    assert await page.locator('#dModelSelect option').count()==8
    await expect(page.locator('#dSourceVideoRow')).to_be_visible()
    await page.locator('button[onclick="attachTuigloProductRef()"]').click()
    await expect(page.locator('#dRefPreviewStrip')).to_be_visible()
    await page.wait_for_function("document.querySelector('#dRefPreviewImg').complete && document.querySelector('#dRefPreviewImg').naturalWidth>0")
    await page.locator('#dRefFileInput').set_input_files({'name':'test.png','mimeType':'image/png','buffer':PNG})
    await page.wait_for_function('!referenceUploading')
    assert await page.evaluate('currentReferenceImage.startsWith("/media/references/")')
    await page.locator('#dModeStill').click()
    await expect(page.locator('#dSourceVideoRow')).to_be_hidden()
    await page.locator('#dPromptInput').fill('Regression output')
    await page.locator('#dGenerateBtn').click()
    await expect(page.locator('#dGenerateBtn')).to_be_disabled()
    await page.evaluate('triggerDesignGenerate()')
    await page.screenshot(path=str(OUT/'03-generation-progress.png'))
    await expect(page.locator('#dLiveOutputArea')).to_be_visible(timeout=15000)
    await expect(page.locator('#dGenerateBtn')).to_be_enabled()
    await expect(page.locator('#dMediaContainer img')).to_have_attribute('src','/tuiglo-assets/hero/hero_poster.png')
    assert len([x for x in posts if x['path']=='design/generate'])==1
    assert [x for x in posts if x['path']=='design/generate'][0]['body']['reference_images']
    await page.screenshot(path=str(OUT/'04-generation-complete.png'))
    await page.locator('#dSendToSiteBtn').click()
    await expect(page.locator('#view-websites')).to_be_visible()
    assert await page.evaluate("activeSiteData.previewOverrides.graphics['hero-orb']")=='/tuiglo-assets/hero/hero_poster.png'
    await page.locator('#sidebar [data-view="design"]').click()
    results+=['Higgsfield catalog selectable','store photo and uploaded image attachments','generation lock, progress, polling and output']
    results+=['generated media linked to Website OS']
    # Failed provider result must unlock without showing placeholder output.
    await page.unroute('**/api/design/status/**')
    await page.route('**/api/design/status/**',lambda route:route.fulfill(json={'ok':True,'status':'failed','error':'Quota exceeded'}))
    await page.locator('#dGenerateBtn').click()
    await expect(page.locator('#dGenerateBtn')).to_be_enabled(timeout=15000)
    await expect(page.locator('#toast')).to_contain_text('Quota exceeded')
    await expect(page.locator('#dLiveOutputArea')).to_be_hidden()
    results+=['failed generation has no fake success']
    # Chat markdown and escaping, real timestamp, settings key handler.
    await page.locator('#sidebar [data-view="chats"]').click()
    await page.evaluate("setModel('openai/gpt-4o')")
    await page.locator('#chatInput').fill('Regression chat')
    await page.locator('#sendBtn').click()
    await expect(page.locator('#conv strong').last).to_have_text('Verified')
    await expect(page.locator('#conv pre code').last).to_contain_text('const value')
    assert await page.locator('#conv script').count()==0
    await page.evaluate("openSettings()")
    await page.locator('#settingsKieKeyInput').fill('regression-key')
    await page.locator('button[onclick="saveKieApiKey()"]').click()
    await page.wait_for_timeout(200)
    assert any(x['path']=='settings/keys' and x['body'].get('kieKey')=='regression-key' for x in posts)
    await page.evaluate('closeSettings()')
    results+=['chat Markdown and XSS escaping','Settings Kie key reaches backend']
    # Security boundary: messages from other windows cannot edit the site.
    original=await page.evaluate('activeSiteData.copy.hero.line1')
    await page.evaluate("window.postMessage({type:'ELEMENT_INLINE_EDITED',payload:{key:'hero.line1',value:'forged'}},location.origin)")
    await page.wait_for_timeout(100)
    assert await page.evaluate('activeSiteData.copy.hero.line1')==original
    results+=['preview sender validation']
    await page.locator('#sidebar [data-view="terminal"]').click()
    await expect(page.locator('#termBoxLocal .xterm')).to_be_visible()
    await expect(page.locator('#termState')).to_have_text('Shell ready', timeout=15000)
    await page.evaluate("termQuick('Write-Output DASHBOARD_AUDIT_OK\\r')")
    await page.wait_for_function("() => { const b=termSessions.local.obj?.buffer.active; return b && Array.from({length:b.length},(_,i)=>b.getLine(i)?.translateToString()||'').some(x=>x.includes('DASHBOARD_AUDIT_OK')); }",timeout=15000)
    results+=['local xterm and PTY WebSocket']
    await page.set_viewport_size({'width':390,'height':844})
    await page.evaluate("show('design')")
    await page.screenshot(path=str(OUT/'05-design-mobile.png'))
    overflow=await page.evaluate('document.documentElement.scrollWidth > innerWidth')
    assert not overflow, 'mobile horizontal overflow'
    assert not errors, errors
    await browser.close()
  (OUT/'results.json').write_text(json.dumps({'passed':results,'page_errors':errors},indent=2),encoding='utf-8')
  print(json.dumps({'passed':len(results),'checks':results,'page_errors':errors},indent=2))

asyncio.run(main())
