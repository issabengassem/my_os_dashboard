import sys
sys.stdout.reconfigure(encoding='utf-8')

with open('scratch/all_views_heads.txt', 'r', encoding='utf-8') as f:
    text = f.read()

sections = text.split("==============================")
for sec in sections:
    if not sec.strip(): continue
    lines = sec.strip().split("\n")
    header = lines[0]
    if any(k in header for k in ['view-agent', 'view-chats', 'view-workflows']):
        print(f"=== {header} ===")
        print("\n".join(lines[1:35]))
        print("\n" + "-"*40 + "\n")

