from pathlib import Path

lines = Path('public/index.html').read_text(encoding='utf-8').splitlines()

targets = ['view-home', 'view-workflows', 'view-skills', 'view-memory', 'view-brain', 'view-activity', 'view-cron', 'view-terminal', 'view-websites', 'view-design', 'view-chats', 'view-agent']

out = []
for t in targets:
    out.append(f"\n==================== {t} ====================")
    for i, line in enumerate(lines):
        if f'id="{t}"' in line:
            out.append(f"Line {i+1}:")
            out.append('\n'.join(lines[i:i+40]))
            break

Path('scratch/tabs_headers.txt').write_text('\n'.join(out), encoding='utf-8')
print("Saved to scratch/tabs_headers.txt")
