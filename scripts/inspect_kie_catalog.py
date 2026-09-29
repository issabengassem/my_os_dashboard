from pathlib import Path
import re, json, concurrent.futures, urllib.request
root=Path(__file__).resolve().parents[1]
index=(root/'artifacts/kie-model-docs.txt').read_text(encoding='utf-8')
urls=list(dict.fromkeys(re.findall(r'https://docs.kie.ai/(?:market/[^)]+|4o-image-api/generate-4-o-image.md|flux-kontext-api/generate-or-edit-image.md)',index)))
urls=[u for u in urls if any(x in u for x in ['text-to','seedance','gemini','wan/3','kling','gpt-image','nano','2-7-image','z-image','1-5-preview','pro-image-to-image'])]
def inspect(url):
  try:
    text=urllib.request.urlopen(url,timeout=25).read().decode()
    name=url.replace('https://docs.kie.ai/','').replace('/','_')
    folder=root/'artifacts/provider-docs';folder.mkdir(exist_ok=True)
    (folder/name).write_text(text,encoding='utf-8')
    models=re.findall(r'(?:model:|"model":)\s*[\x27"]?([\w./-]+)',text)
    enum=re.search(r'model:\s*\n[\s\S]{0,900}?enum:\s*\n\s*- ([\w./-]+)',text)
    if enum:models.append(enum[1])
    return {'url':url,'models':list(dict.fromkeys(x for x in models if x!='type'))}
  except Exception as e:return {'url':url,'error':type(e).__name__}
with concurrent.futures.ThreadPoolExecutor(max_workers=8) as ex: rows=list(ex.map(inspect,urls))
(root/'artifacts/provider-model-audit.json').write_text(json.dumps(rows,indent=2),encoding='utf-8')
print(json.dumps(rows,indent=2))
