import re
from collections import Counter

with open('public/index.html', 'r', encoding='utf-8') as f:
    html = f.read()

ids = re.findall(r'\bid=[\'"]([a-zA-Z0-9_\-]+)[\'"]', html)
counts = Counter(ids)

duplicates = {k: v for k, v in counts.items() if v > 1}
print(f"Total IDs: {len(ids)}, Unique IDs: {len(counts)}")
print(f"Duplicate IDs: {len(duplicates)}")
for k, v in duplicates.items():
    print(f"  [DUPLICATE] ID '{k}' appears {v} times!")
