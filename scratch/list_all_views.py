import re
with open('public/index.html', 'r', encoding='utf-8') as f:
    text = f.read()

views = re.findall(r'<section[^>]*id=["\'](view-[^"\']+)["\']', text)
print("Views found:", views)

