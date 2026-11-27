import re

with open('public/index.html', 'r', encoding='utf-8') as f:
    html = f.read()

# Extract script blocks
scripts = re.findall(r'<script(?![^>]*\bsrc=)[^>]*>(.*?)</script>', html, re.DOTALL | re.IGNORECASE)
all_script_text = '\n'.join(scripts)

# Find getElementById
ids_in_script = set(re.findall(r'getElementById\([\'"]([a-zA-Z0-9_\-]+)[\'"]\)', all_script_text))

# Find all ids in HTML
all_html_ids = set(re.findall(r'\bid=[\'"]([a-zA-Z0-9_\-]+)[\'"]', html))

print(f"Total IDs in HTML: {len(all_html_ids)}")
print(f"Total getElementById targets: {len(ids_in_script)}")

missing = ids_in_script - all_html_ids
print(f"Missing IDs ({len(missing)}):")
for mid in sorted(missing):
    # Search for context of this ID in scripts
    occurrences = [m.start() for m in re.finditer(re.escape(mid), all_script_text)]
    print(f"  - '{mid}' (used {len(occurrences)} times)")

