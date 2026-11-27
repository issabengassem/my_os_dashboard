import re
with open('public/index.html', 'r', encoding='utf-8') as f:
    text = f.read()

matches = re.finditer(r'<[a-zA-Z0-9]+[^>]+>', text)
dropdowns = []
for m in matches:
    tag = m.group(0)
    if ('absolute' in tag or 'fixed' in tag) and ('z-' in tag or 'z-[' in tag):
        id_m = re.search(r'id=["\']([^"\']+)["\']', tag)
        if id_m:
            dropdowns.append((id_m.group(1), tag))

print(f"Found {len(dropdowns)} positioned overlay/modal elements:")
for did, tag in dropdowns:
    print(f"ID: {did} -> {tag.replace(chr(10), ' ')[:150]}")

