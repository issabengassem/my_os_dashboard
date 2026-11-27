import sys
sys.stdout.reconfigure(encoding='utf-8')

with open('public/index.html', 'r', encoding='utf-8') as f:
    lines = f.readlines()

term_idx = None
for i, l in enumerate(lines):
    if 'id="view-terminal"' in l:
        term_idx = i
        break

print(f"view-terminal at line {term_idx+1}")
# print lines up to termBoxHeader
for j in range(term_idx, term_idx + 85):
    print(f"{j+1}: {lines[j]}", end='')
    if 'termBoxHeader' in lines[j]:
        break

