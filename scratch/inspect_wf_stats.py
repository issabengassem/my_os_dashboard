import sys
sys.stdout.reconfigure(encoding='utf-8')

with open('public/index.html', 'r', encoding='utf-8') as f:
    lines = f.readlines()

for i in range(1105, 1145):
    print(f'{i+1}: {lines[i]}', end='')

