with open('public/index.html', 'r', encoding='utf-8') as f:
    text = f.read()

import re
matches = [m.start() for m in re.finditer(r'botProfileBtn', text)]
for pos in matches:
    s = text[max(0, pos-100):min(len(text), pos+300)]
    print(s.encode('ascii', 'replace').decode('ascii'))
    print("-" * 50)
