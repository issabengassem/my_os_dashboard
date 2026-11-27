import re

with open('public/index.html', 'r', encoding='utf-8') as f:
    lines = f.readlines()

for i, l in enumerate(lines[:1000]):
    if 'rebuildSecondBrainAction' in l or 'sync' in l.lower() and 'brain' in l.lower():
        print(f"Line {i+1}: {l.strip()[:100]}")

