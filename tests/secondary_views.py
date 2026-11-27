"""Browser checks for secondary actions. Every write is intercepted locally."""
import asyncio, json, sys
from pathlib import Path
from playwright.async_api import async_playwright, expect

BASE=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:3000'
OUT=Path('artifacts/secondary');OUT.mkdir(parents=True,exist_ok=True)

async def main():
  writes=[];errors=[]
  async with async_playwright() as p:
    browser=await p.chromium.launch(headless=True)
    page=await browser.new_page(viewport={'width':1280,'height':900})
    page.on('pageerror',lambda e:errors.append(str(e)))
    async def routes(route):
      r=route.request;u=r.url;path=u.split('/api/')[1].split('?')[0]
      if r.method=='POST':
        writes.append(path)
        if path=='memory/update': data={'ok':True,'file':'MEMORY.md','size':22,'backup':{'path':'test-backup'}};status=200
        else: data={'ok':False,'error':'Test service unavailable'};status=503
      elif path=='memory':
        data={'ok':True,'provider':'fixture','documents':{
          'MEMORY.md': {'state':'ready','content':'Saved memory','revision':'a'*64,'readAt':1795551765000},
          'USER.md': {'state':'ready','content':'Saved user','revision':'b'*64,'readAt':1795551765000}
        },'sections':[]};status=200
      elif path=='cron': data={'ok':True,'scheduler':{'running':True,'summary':['fixture']},'jobs':[{'id':'fixture-job','name':'Fixture job','state':'active','schedule':'every 5m'}],'runs':[]};status=200
      elif path=='n8n/workflows': data={'ok':True,'workflows':[{'id':'fixture-flow','name':'Fixture workflow','active':True,'hasWebhook':True,'webhookPath':'fixture','updatedAt':'2026-09-29T00:00:00Z'},{'id':'internal-flow','name':'Internal workflow','active':False,'hasWebhook':False,'triggers':['schedule']} ]};status=200
      elif path=='n8n/executions': data={'ok':True,'executions':[{'id':'1','workflowId':'fixture-flow','status':'success','startedAt':'2026-09-29T00:00:00Z'},{'id':'2','workflowId':'fixture-flow','status':'failed','startedAt':'2026-09-28T00:00:00Z'}]};status=200
      elif path=='n8n/executions/1/payload': data={'ok':True,'id':'1','state':'available','payload':{'itemCount':1,'output':[{'json':{'token':'[redacted]'}}]}};status=200
      else: data={'ok':False,'error':'Test service unavailable'};status=503
      await route.fulfill(status=status,json=data)
    await page.route('**/api/memory**',routes)
    await page.route('**/api/cron**',routes)
    await page.route('**/api/n8n/**',routes)
    await page.goto(BASE,wait_until='domcontentloaded')
    await page.locator('#sidebar [data-view="memory"]').click()
    await expect(page.locator('#memFull')).to_contain_text('Saved memory')
    await page.locator('#memEditBtn').click()
    await page.locator('#memText').fill('Unsaved draft')
    await page.locator('button[onclick="memCancel()"]:visible').click()
    await expect(page.locator('#memFull')).to_contain_text('Saved memory')
    await page.locator('#memEditBtn').click()
    await page.locator('#memText').fill('Saved update from browser test')
    await page.locator('#memSaveBtn').click()
    await expect(page.locator('#memEditor')).to_be_hidden()
    assert writes.count('memory/update')==1

    await page.locator('#sidebar [data-view="cron"]').click()
    await expect(page.locator('#cronJobs')).to_contain_text('Fixture job')
    await page.locator('#cronJobs button[onclick^="triggerCron"]').click()
    await expect(page.locator('#confirmModal')).to_be_visible()
    await page.locator('#confirmYes').click()
    await expect(page.locator('#cronJobs')).to_contain_text('Test service unavailable')
    assert 'cron/trigger' in writes

    await page.locator('#sidebar [data-view="workflows"]').click()
    await expect(page.locator('#wfGrid')).to_contain_text('Fixture workflow')
    await expect(page.locator('#wfErrorRate')).to_have_text('50%')
    await page.locator('#wfGrid button[onclick^="openPayloadFor"]').first.click()
    await expect(page.locator('#payloadTitle')).to_contain_text('Last execution')
    await expect(page.locator('#payloadPre')).to_contain_text('Execution 1')
    await page.locator('button[onclick="closePayloadModal()"]:visible').first.click()
    await page.locator('#wfGrid button[onclick^="openTriggerModal"]').click()
    await expect(page.locator('#wfTriggerModal')).to_be_visible()
    await page.locator('#trigModalSubmitBtn').click()
    await expect(page.locator('#toast')).to_contain_text('Test service unavailable')
    assert 'n8n/trigger/fixture-flow' in writes
    await page.locator('#wfGrid .card').filter(has_text='Fixture workflow').get_by_role('button', name='Redacted payload').click()
    await expect(page.locator('#payloadPre')).to_contain_text('[redacted]')
    await expect(page.locator('#payloadPre')).not_to_contain_text('Hello from Agentic OS Dashboard')
    await page.locator('button[onclick="closePayloadModal()"]:visible').first.click()
    await page.locator('#wfGrid button[onclick^="toggleWf"]').first.click()
    await page.locator('#confirmYes').click()
    await expect(page.locator('#toast')).to_contain_text('Test service unavailable')
    assert 'n8n/toggle/fixture-flow' in writes
    assert (await page.locator('#wfGrid').inner_text()).count('ACTIVE')>=1
    await page.locator('#wfGrid button[onclick^="showInternalWfInfo"]').click()
    await expect(page.locator('#payloadPre')).to_contain_text('does not have an HTTP Webhook')
    await page.screenshot(path=str(OUT/'workflows.png'))
    assert not errors,errors
    await browser.close()
  (OUT/'results.json').write_text(json.dumps({'writes_mocked':writes,'page_errors':errors},indent=2),encoding='utf-8')
  print(json.dumps({'checks':'memory cancel/save, cron trigger error, workflow metrics/trigger/toggle/internal info','writes_mocked':writes,'page_errors':errors},indent=2))

asyncio.run(main())
