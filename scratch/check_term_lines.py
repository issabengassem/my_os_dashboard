with open('public/index.html', 'r', encoding='utf-8') as f:
    lines = f.readlines()

for i, l in enumerate(lines):
    if 'id="view-terminal"' in l:
        print(f"view-terminal starts at line {i+1}")
        for k in range(i-1, i+80):
            print(f"{k+1}: {repr(lines[k])}")
        break

