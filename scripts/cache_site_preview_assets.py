"""Cache assets already referenced by bundled website previews."""
import hashlib, json, re
from pathlib import Path
from urllib.request import Request, urlopen

root=Path(__file__).resolve().parents[1]
output=root/'public/vendor/site-preview'
output.mkdir(parents=True,exist_ok=True)
urls=set()
for site in (root/'data/websites').glob('*.json'):
    urls.update(re.findall(r'https://(?:images\.unsplash\.com|assets\.mixkit\.co)[^" ]+',site.read_text(encoding='utf-8')))
mapping={}
for url in sorted(urls):
    extension='.mp4' if '.mp4' in url.split('?')[0] else '.jpg'
    filename=hashlib.sha256(url.encode()).hexdigest()[:16]+extension
    target=output/filename
    if not target.exists():
        try:
            with urlopen(Request(url,headers={'User-Agent':'Mozilla/5.0'}),timeout=35) as response, target.open('wb') as file:
                size=0
                while chunk:=response.read(65536):
                    size+=len(chunk)
                    if size>30_000_000: raise ValueError('asset larger than 30 MB')
                    file.write(chunk)
        except Exception as error:
            target.unlink(missing_ok=True)
            print(f'Unavailable: {url} ({type(error).__name__})',flush=True)
            continue
    mapping[url]='/vendor/site-preview/'+filename
    print(f'Cached: {filename}',flush=True)
(output/'assets.json').write_text(json.dumps(mapping,indent=2),encoding='utf-8')
