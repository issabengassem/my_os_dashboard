import re
with open('public/index.html', 'r', encoding='utf-8') as f:
    text = f.read()

for did in ['botDrop', 'modelDrop', 'dCustomModelMenu', 'dCustomModelDropdown']:
    m = re.search(rf'id=["\']{did}["\'][^>]*>', text)
    if m:
        print(f"{did}: {m.group(0)}")

