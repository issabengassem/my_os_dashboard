with open('public/index.html', 'r', encoding='utf-8') as f:
    lines = f.readlines()

for i, l in enumerate(lines):
    if 'id="confirmModal"' in l or "id='confirmModal'" in l:
        print(f"Confirm modal found at line {i+1}")
        for j in range(max(0, i-5), min(len(lines), i+30)):
            print(f"{j+1}: {lines[j].rstrip()}")
        break

