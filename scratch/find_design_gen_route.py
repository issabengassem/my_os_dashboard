import os, re

for fname in ['server.js', 'websites_service.js']:
    with open(fname, 'r', encoding='utf-8') as f:
        text = f.read()
    m = list(re.finditer(r'/api/design/(?:generate|upload|status)', text))
    print(f"{fname}: {len(m)} matches")
    for match in m:
        start = max(0, match.start() - 50)
        end = min(len(text), match.end() + 100)
        print(" ", text[start:end].replace('\n', ' '))

