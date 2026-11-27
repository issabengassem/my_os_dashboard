import sys
sys.stdout.reconfigure(encoding='utf-8')

with open('public/index.html', 'r', encoding='utf-8') as f:
    lines = f.readlines()

for i, l in enumerate(lines):
    if 'id="view-chats"' in l:
        for j in range(i, i+30):
            print(f"{j+1}: {lines[j]}", end='')
        break

