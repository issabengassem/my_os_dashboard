import re
import sys
sys.stdout.reconfigure(encoding='utf-8')

with open('public/index.html', 'r', encoding='utf-8') as f:
    text = f.read()

views = ['view-home', 'view-skills', 'view-memory', 'view-brain', 'view-activity', 'view-agent', 'view-chats', 'view-cron', 'view-workflows', 'view-terminal', 'view-websites', 'view-design']

with open('scratch/all_views_heads.txt', 'w', encoding='utf-8') as out:
    for vid in views:
        pattern = rf'(<section[^>]*id=["\']{vid}["\'][^>]*>)'
        m = re.search(pattern, text)
        if m:
            start = m.start()
            # print up to 1500 chars
            out.write(f"\n{'='*30} {vid} {'='*30}\n")
            out.write(text[start:start+1800])
            out.write("\n\n")

print("Wrote scratch/all_views_heads.txt")

