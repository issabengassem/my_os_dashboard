import sys
sys.stdout.reconfigure(encoding='utf-8')

with open('public/index.html', 'r', encoding='utf-8') as f:
    lines = f.readlines()

for i, line in enumerate(lines):
    if 'id="view-websites"' in line:
        for j in range(i, i+55):
            print(f"{j+1}: {lines[j]}", end='')
        break

