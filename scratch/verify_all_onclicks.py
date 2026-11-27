import re

with open('public/index.html', 'r', encoding='utf-8') as f:
    html = f.read()

# Extract script blocks
scripts = re.findall(r'<script(?![^>]*\bsrc=)[^>]*>(.*?)</script>', html, re.DOTALL | re.IGNORECASE)
all_script_text = '\n'.join(scripts)

# Extract declared function names
# function name(...), const name = (...), window.name = (...)
func_declarations = set(re.findall(r'(?:function\s+([a-zA-Z0-9_$]+)|(?:const|let|var)\s+([a-zA-Z0-9_$]+)\s*=\s*(?:function|\([^)]*\)\s*=>)|window\.([a-zA-Z0-9_$]+)\s*=)', all_script_text))
declared_fns = set()
for t in func_declarations:
    for name in t:
        if name:
            declared_fns.add(name)

# Built-in or standard DOM methods
declared_fns.update([
    'alert', 'confirm', 'prompt', 'open', 'close', 'focus', 'blur', 'print',
    'stop', 'scroll', 'scrollTo', 'scrollBy', 'show', 'hide'
])

print(f"Total declared functions in scripts: {len(declared_fns)}")

# Extract all onclick expressions in HTML
onclicks = re.findall(r'onclick=[\'"]([^\'"]+)[\'"]', html)
print(f"Total inline onclick attributes: {len(onclicks)}")

missing_fns = set()
for oc in onclicks:
    # find all function calls: foo(...)
    calls = re.findall(r'([a-zA-Z0-9_$]+)\s*\(', oc)
    for c in calls:
        if c in ['if', 'for', 'while', 'switch', 'catch', 'typeof', 'return']:
            continue
        if c.startswith('event.') or c.startswith('this.'):
            continue
        if c not in declared_fns:
            missing_fns.add((c, oc))

print(f"\nMissing / Undefined onclick functions ({len(missing_fns)}):")
for fn, oc in sorted(missing_fns):
    safe_oc = oc.encode('ascii', 'replace').decode('ascii')
    print(f"  [MISSING FN] '{fn}' in: {safe_oc}")
