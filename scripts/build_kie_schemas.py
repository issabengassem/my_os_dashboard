from pathlib import Path
import json,re,yaml
root=Path(__file__).resolve().parents[1]
schemas={}
for p in (root/'artifacts/provider-docs').glob('*.md'):
  try:
    raw=re.search(r'```yaml\n([\s\S]+)```',p.read_text(encoding='utf-8')).group(1)
    doc=yaml.safe_load(raw)
    endpoint=doc['paths'].get('/api/v1/jobs/createTask',{})
    schema=endpoint['post']['requestBody']['content']['application/json']['schema']
    props=schema['properties'];model=props['model'].get('enum',[None])[0]
    if not model: continue
    inp=props['input']
    schemas[model]={'required':inp.get('required',[]),'properties':{k:{key:v for key,v in value.items() if key in ['type','enum','default','minimum','maximum','maxLength','minLength','items']} for k,value in inp.get('properties',{}).items()}}
  except Exception:pass
(root/'lib/kie_schemas.json').write_text(json.dumps(schemas,indent=2),encoding='utf-8')
print(f'Extracted {len(schemas)} documented model schemas')
