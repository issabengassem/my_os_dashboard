with open('public/index.html', 'r', encoding='utf-8') as f:
    text = f.read()

import re
# check main tag and ancestors
main_match = re.search(r'<main[^>]*>', text)
print("main tag:", main_match.group(0) if main_match else "not found")

header_match = re.search(r'<header[^>]*>', text)
print("header tag:", header_match.group(0) if header_match else "not found")

# check body and container
for m in re.finditer(r'<body[^>]*>|<div class="flex[^>]*min-h-screen[^>]*>', text):
    print("ancestor:", m.group(0))

