with open('server.js', 'r', encoding='utf-8') as f:
    text = f.read()

import re
for term in ['second-brain', 'preview-config', 'favicon']:
    matches = list(re.finditer(re.escape(term), text, re.IGNORECASE))
    print(f"Matches for '{term}' in server.js: {len(matches)}")
    for m in matches:
        start = max(0, m.start() - 60)
        end = min(len(text), m.end() + 60)
        print("  ...", text[start:end].replace('\n', ' '), "...")

