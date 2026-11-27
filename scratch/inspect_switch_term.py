with open('public/index.html', 'r', encoding='utf-8') as f:
    text = f.read()

import re
m = re.search(r'function switchTermTarget\([^)]*\)\s*\{', text)
if m:
    start = m.start()
    print(text[start:start+1200])
