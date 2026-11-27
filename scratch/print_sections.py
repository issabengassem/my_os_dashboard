import sys
sys.stdout.reconfigure(encoding='utf-8')

with open('scratch/all_views_heads.txt', 'r', encoding='utf-8') as f:
    text = f.read()

sections = text.split("==============================")
for sec in sections:
    if not sec.strip(): continue
    lines = sec.strip().split("\n")
    header = lines[0]
    body = "\n".join(lines[1:30])
    print(f"=== {header} ===")
    print(body)
    print()
