import sys
sys.stdout.reconfigure(encoding='utf-8')

with open('public/index.html', 'r', encoding='utf-8') as f:
    lines = f.readlines()

for j in range(1003, 1025):
    print(f'{j+1}: {lines[j]}', end='')

