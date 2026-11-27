import re
import sys
sys.stdout.reconfigure(encoding='utf-8')

with open('public/index.html', 'r', encoding='utf-8') as f:
    content = f.read()

matches = re.findall(r'(<[^>]+class="[^"]*tab-sticky-header[^"]*"[^>]*>)', content)
print(f"Total tab-sticky-header occurrences: {len(matches)}")
for m in matches:
    print(m[:100] + "...")

