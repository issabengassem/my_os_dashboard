with open('public/index.html', 'r', encoding='utf-8') as f:
    html = f.read()

import re
for term in ['second-brain/index.html', 'preview-config.js', 'favicon.ico']:
    print(f"\n--- Occurrences of '{term}': ---")
    for m in re.finditer(re.escape(term), html):
        start = max(0, m.start() - 100)
        end = min(len(html), m.end() + 100)
        snippet = html[start:end].replace('\n', ' ')
        print(snippet.encode('ascii', 'replace').decode('ascii'))
