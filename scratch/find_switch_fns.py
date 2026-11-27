with open('public/index.html', 'r', encoding='utf-8') as f:
    text = f.read()

import re
matches = re.findall(r'function\s+switch([A-Za-z0-9_]+)\(', text)
print("Switch functions found:")
for m in matches:
    print(f"  switch{m}")

