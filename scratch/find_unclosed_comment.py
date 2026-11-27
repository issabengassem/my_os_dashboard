with open('public/dashboard.css', 'r', encoding='utf-8') as f:
    text = f.read()

import re
starts = [m.start() for m in re.finditer(r'/\*', text)]
ends = [m.start() for m in re.finditer(r'\*/', text)]

print(f"Comment starts at positions: {starts}")
print(f"Comment ends at positions: {ends}")

for s in starts:
    print("\nComment start snippet:")
    print(text[s:s+200])

