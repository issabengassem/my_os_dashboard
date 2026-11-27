import os
import re

for fn in ['public/index.html', 'public/polish.css', 'public/dashboard.css']:
    if os.path.exists(fn):
        with open(fn, 'r', encoding='utf-8') as f:
            text = f.read()
        m = list(re.finditer(r'inspector-collapsed', text))
        print(f"{fn}: {len(m)} occurrences of inspector-collapsed")
        for match in m:
            start = max(0, match.start() - 100)
            end = min(len(text), match.end() + 100)
            print("  ...", text[start:end].replace('\n', ' '), "...")

