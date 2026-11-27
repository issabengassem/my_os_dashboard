import re

with open('public/index.html', 'r', encoding='utf-8') as f:
    html = f.read()

scripts = re.findall(r'<script(?![^>]*\bsrc=)[^>]*>(.*?)</script>', html, re.DOTALL | re.IGNORECASE)
all_script_text = '\n'.join(scripts)

print("Searching for DOM selector patterns...")
for pattern, name in [
    (r'getElementById\s*\(\s*[\'"]([^\'"]+)[\'"]', 'getElementById'),
    (r'\$\(\s*[\'"]#?([^\'"]+)[\'"]', '$(...)'),
    (r'querySelector\s*\(\s*[\'"]#([^\'"]+)[\'"]', 'querySelector(#...)')
]:
    matches = set(re.findall(pattern, all_script_text))
    print(f"{name}: found {len(matches)} unique targets")
    if len(matches) > 0 and len(matches) < 20:
        print(" ", list(matches)[:10])

