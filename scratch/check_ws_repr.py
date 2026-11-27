with open('public/index.html', 'r', encoding='utf-8') as f:
    lines = f.readlines()

for i in range(1305, 1312):
    print(f"{i+1}: {repr(lines[i])}")

