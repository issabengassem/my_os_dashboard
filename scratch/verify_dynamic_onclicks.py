import re

with open('public/index.html', 'r', encoding='utf-8') as f:
    html = f.read()

# Extract script blocks
scripts = re.findall(r'<script(?![^>]*\bsrc=)[^>]*>(.*?)</script>', html, re.DOTALL | re.IGNORECASE)
all_script_text = '\n'.join(scripts)

# Collect all declared functions
func_declarations = set(re.findall(r'(?:function\s+([a-zA-Z0-9_$]+)|(?:const|let|var)\s+([a-zA-Z0-9_$]+)\s*=\s*(?:function|\([^)]*\)\s*=>)|window\.([a-zA-Z0-9_$]+)\s*=)', all_script_text))
declared_fns = set()
for t in func_declarations:
    for name in t:
        if name:
            declared_fns.add(name)

declared_fns.update([
    'alert', 'confirm', 'prompt', 'open', 'close', 'focus', 'blur', 'print',
    'stop', 'scroll', 'scrollTo', 'scrollBy', 'show', 'hide', 'toast', '$'
])

# Find all onclick in template literals
dynamic_onclicks = re.findall(r'onclick=[\\]*[\'"]([^\'"]+)[\\]*[\'"]', all_script_text)
print(f"Total dynamic onclick attributes in scripts: {len(dynamic_onclicks)}")

missing_dynamic_fns = set()
for oc in dynamic_onclicks:
    calls = re.findall(r'([a-zA-Z0-9_$]+)\s*\(', oc)
    for c in calls:
        if c in ['if', 'for', 'while', 'switch', 'catch', 'typeof', 'return', 'esc', 'encodeURIComponent']:
            continue
        if c.startswith('event.') or c.startswith('this.'):
            continue
        if c not in declared_fns:
            missing_dynamic_fns.add((c, oc))

print(f"Missing dynamic onclick functions ({len(missing_dynamic_fns)}):")
for fn, oc in sorted(missing_dynamic_fns):
    safe_oc = oc.encode('ascii', 'replace').decode('ascii')
    print(f"  [MISSING DYNAMIC FN] '{fn}' in: {safe_oc}")

