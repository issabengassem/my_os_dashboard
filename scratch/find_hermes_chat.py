with open('public/index.html', 'r', encoding='utf-8') as f:
    text = f.read()

import re
matches = [m.start() for m in re.finditer(r'HERMES CHAT', text, re.IGNORECASE)]
print("HERMES CHAT matches:", len(matches))
for idx in matches:
    print(text[max(0, idx-100):min(len(text), idx+100)])

