"""Read-only smoke probe for dashboard endpoints; no jobs or provider spend."""
import json, sys
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import urlopen

BASE=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:3000'
ROUTES=[
  '/api/config','/api/status','/api/stats','/api/skills','/api/second-brain/stats',
  '/api/second-brain/search?q=agent','/api/chats','/api/memory','/api/cron',
  '/api/costs','/api/n8n/workflows','/api/n8n/executions?limit=5',
  '/api/hermes/status','/api/logs','/api/websites','/api/websites/issa-ai',
  '/api/websites/tuiglo-store','/api/websites/tuiglo-store/products',
  '/api/websites/tuiglo-store/dev-server-status','/api/websites/issa-ai/preview',
  '/api/design/library','/api/design/insights','/api/openrouter/models',
  '/dashboard.css','/preview-config.js','/store-preview/'
]
def probe(route):
  try:
    with urlopen(BASE+route,timeout=35) as response:
      raw=response.read()
      result={'route':route,'status':response.status,'content_type':response.headers.get('content-type','')}
      if 'application/json' in result['content_type']:
        data=json.loads(raw)
        result['ok']=data.get('ok')
        if data.get('error'):result['error']=str(data['error'])[:120]
      elif route=='/store-preview/':result['final_url']=response.url
      return result
  except HTTPError as error:
    return {'route':route,'status':error.code,'error':error.read(400).decode('utf-8','replace')[:120]}
  except (URLError,TimeoutError) as error:
    return {'route':route,'status':0,'error':str(error)[:120]}
with ThreadPoolExecutor(max_workers=6) as pool:
  futures={pool.submit(probe,route):route for route in ROUTES}
  records={}
  for future in as_completed(futures):records[futures[future]]=future.result()
results=[records[route] for route in ROUTES]
out=Path('artifacts/api-probe.json');out.parent.mkdir(exist_ok=True)
out.write_text(json.dumps(results,indent=2),encoding='utf-8')
for item in results:print(f"{item['status']:>3} {item['route']} {item.get('error','')[:60]}")
print('Saved',out)
