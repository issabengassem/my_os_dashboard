from pathlib import Path
import re

content = Path('public/index.html').read_text(encoding='utf-8')
views = ['home', 'workflows', 'skills', 'memory', 'brain', 'activity', 'cron', 'terminal', 'websites', 'design', 'chats', 'agent']

out = []
for v in views:
    pattern = rf'(<section[^>]*id=["\']view-{v}["\'][^>]*>)'
    m = re.search(pattern, content)
    out.append(f"==================== VIEW: {v} ====================")
    if m:
        start_idx = m.start()
        chunk = content[start_idx:start_idx+1500]
        out.append(chunk)
    else:
        out.append("View not found!")

Path('scratch/view_headers_dump.txt').write_text('\n'.join(out), encoding='utf-8')
print("Dumped to scratch/view_headers_dump.txt")
