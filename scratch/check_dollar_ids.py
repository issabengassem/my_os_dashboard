import re

with open('public/index.html', 'r', encoding='utf-8') as f:
    html = f.read()

scripts = re.findall(r'<script(?![^>]*\bsrc=)[^>]*>(.*?)</script>', html, re.DOTALL | re.IGNORECASE)
all_script_text = '\n'.join(scripts)

# Find all $(...) calls
targets = set(re.findall(r'\$\(\s*[\'"]([a-zA-Z0-9_\-]+)[\'"]\s*\)', all_script_text))
all_html_ids = set(re.findall(r'\bid=[\'"]([a-zA-Z0-9_\-]+)[\'"]', html))

print(f"Total HTML IDs: {len(all_html_ids)}")
print(f"Total $('...') targets: {len(targets)}")

missing = targets - all_html_ids
print(f"Missing DOM elements referenced by $('...'): {len(missing)}")
for m in sorted(missing):
    # count usage in script
    usages = len(re.findall(r'\$\(\s*[\'"]' + re.escape(m) + r'[\'"]\s*\)', all_script_text))
    print(f"  [MISSING] '{m}' (used {usages} times)")
