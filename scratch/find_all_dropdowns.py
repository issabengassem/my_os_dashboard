import re
with open('public/index.html', 'r', encoding='utf-8') as f:
    text = f.read()

# search for elements with absolute and z- (dropdowns, popovers)
dropdowns = re.findall(r'<[^>]+(?:absolute|fixed)[^>]+id=["\']([^"\']+)["\'][^>]*>', text)
print("Found dropdowns/modals with IDs:", dropdowns)

for did in dropdowns:
    m = re.search(rf'<[^>]+id=["\']{did}["\'][^>]*>', text)
    if m:
        print(f"--- {did} ---")
        print(m.group(0)[:200])

