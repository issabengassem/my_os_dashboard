import re
import urllib.request
import os

with open('public/index.html', 'r', encoding='utf-8') as f:
    html = f.read()

# Find all static links/scripts/images
srcs = re.findall(r'(?:src|href)=[\'"]([^\'"]+)[\'"]', html)
print(f"Total resource references: {len(srcs)}")

local_files = []
remote_urls = []
for s in set(srcs):
    if s.startswith('#') or s.startswith('javascript:') or s.startswith('mailto:') or s.startswith('data:'):
        continue
    if s.startswith('http://') or s.startswith('https://'):
        remote_urls.append(s)
    else:
        # local path
        local_files.append(s)

print(f"Checking {len(local_files)} local file references...")
missing_locals = []
for lf in local_files:
    # clean query string or hash
    clean_path = lf.split('?')[0].split('#')[0]
    if clean_path.startswith('/'):
        clean_path = clean_path[1:]
    full_path = os.path.join('public', clean_path)
    if not os.path.exists(full_path):
        # check root dir
        if not os.path.exists(clean_path):
            missing_locals.append((lf, full_path))

print(f"Missing local files: {len(missing_locals)}")
for lf, fp in missing_locals:
    print(f"  [404] '{lf}' not found at '{fp}'")

