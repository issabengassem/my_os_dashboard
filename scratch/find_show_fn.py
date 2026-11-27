with open('public/index.html', 'r', encoding='utf-8') as f:
    text = f.read()

import re
m = re.search(r'function show\s*\(\s*v\s*\)\s*\{', text)
if m:
    pos = m.start()
    print(text[pos:pos+600])

