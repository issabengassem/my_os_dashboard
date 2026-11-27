with open('public/index.html', 'r', encoding='utf-8') as f:
    text = f.read()

import re
matches = [m.start() for m in re.finditer(r'wInspectorPanel|inspector-collapsed', text)]
for pos in matches:
    print(text[max(0, pos-80):min(len(text), pos+150)].replace('\n', ' '))
    print("-" * 50)

