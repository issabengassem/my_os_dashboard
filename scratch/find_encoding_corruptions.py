with open('public/index.html', 'r', encoding='utf-8') as f:
    text = f.read()

import re
corrupted = []
for i, line in enumerate(text.splitlines()):
    if '\ufffd' in line:
        corrupted.append((i+1, line.strip()))

print(f"Total lines with \\ufffd (replacement char): {len(corrupted)}")
for ln, l in corrupted[:20]:
    # safe print
    safe_l = l.encode('ascii', 'replace').decode('ascii')
    print(f"Line {ln}: {safe_l[:120]}")

