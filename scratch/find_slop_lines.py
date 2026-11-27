import re

with open('public/index.html', 'r', encoding='utf-8') as f:
    lines = f.readlines()

for i, l in enumerate(lines):
    if 'wSlop' in l or 'slop' in l.lower():
        print(f"Line {i+1}: {l.strip()[:100].encode('ascii', 'replace').decode('ascii')}")

