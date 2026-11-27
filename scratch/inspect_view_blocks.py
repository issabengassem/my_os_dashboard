from pathlib import Path

content = Path('public/index.html').read_text(encoding='utf-8')
lines = content.splitlines()

views = [
    'view-home',
    'view-workflows',
    'view-skills',
    'view-memory',
    'view-brain',
    'view-activity',
    'view-cron',
    'view-terminal',
    'view-websites',
    'view-chats'
]

out = []
for v in views:
    idx = -1
    for i, line in enumerate(lines):
        if f'id="{v}"' in line:
            idx = i
            break
    out.append(f"\n=== {v} at line {idx+1} ===")
    if idx >= 0:
        for j in range(idx, min(len(lines), idx+30)):
            out.append(f"{j+1}: {lines[j]}")

Path('scratch/view_blocks.txt').write_text('\n'.join(out), encoding='utf-8')
print("Wrote view_blocks.txt")
