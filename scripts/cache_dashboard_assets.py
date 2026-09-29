"""Cache the dashboard's existing inspiration photos and fonts for offline use."""
from pathlib import Path
from urllib.request import Request, urlopen
import hashlib, re
root=Path(__file__).resolve().parents[1]
html=root/'public/index.html'
text=html.read_text(encoding='utf-8')
assets=root/'public/vendor/design';assets.mkdir(parents=True,exist_ok=True)
urls=set(re.findall(r'https://images\.unsplash\.com/[^\s\x27"<>`]+',text))
for url in urls:
  try:
    content=urlopen(Request(url,headers={'User-Agent':'Mozilla/5.0'}),timeout=25).read()
    name=hashlib.sha256(url.encode()).hexdigest()[:12]+'.jpg'
    (assets/name).write_bytes(content)
    text=text.replace(url,'/vendor/design/'+name)
    print('Cached inspiration',name,flush=True)
  except Exception as e:print('Image unavailable:',type(e).__name__,flush=True)
font_url='https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;700&display=swap'
try:
  css=urlopen(Request(font_url,headers={'User-Agent':'Mozilla/5.0'}),timeout=25).read().decode()
  for url in set(re.findall(r'https://[^)\s]+',css)):
    name=hashlib.sha256(url.encode()).hexdigest()[:12]+'.woff2'
    (assets/name).write_bytes(urlopen(url,timeout=25).read())
    css=css.replace(url,'/vendor/design/'+name)
  (assets/'fonts.css').write_text(css,encoding='utf-8')
  text=text.replace(font_url,'/vendor/design/fonts.css')
  print('Cached Inter and JetBrains Mono',flush=True)
except Exception as e: print('Fonts unavailable:',type(e).__name__,flush=True)
html.write_text(text,encoding='utf-8')
