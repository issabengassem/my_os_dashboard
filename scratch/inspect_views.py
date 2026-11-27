import re
import sys
sys.stdout.reconfigure(encoding='utf-8')

with open('public/index.html', 'r', encoding='utf-8') as f:
    content = f.read()

# find all sections with id starting with view-
views = re.findall(r'(<section[^>]*id=["\'](view-[^"\']+)["\'][^>]*>)', content)
print(f"Found {len(views)} views:")
for full_tag, view_id in views:
    idx = content.find(full_tag)
    # grab the next 1200 chars
    snippet = content[idx:idx+1200]
    first_few_lines = "\n".join(snippet.split("\n")[:18])
    print(f"\n--- {view_id} ---")
    print(first_few_lines)
