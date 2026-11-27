with open('public/index.html', 'r', encoding='utf-8') as f:
    text = f.read()

import re
matches = list(re.finditer(r'dashboard-helpers\.js', text))
print(f"Occurrences of dashboard-helpers.js in index.html: {len(matches)}")
for m in matches:
    start = max(0, m.start() - 100)
    end = min(len(text), m.end() + 100)
    print(text[start:end].replace('\n', ' '))

