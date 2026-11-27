import re

with open('public/index.html', 'r', encoding='utf-8') as f:
    lines = f.readlines()

missing_ids = ['homeBrainSyncBtn', 'toast', 'wAiLoadingBubble', 'wSlopCountText']

for mid in missing_ids:
    print(f"\n--- References to '{mid}': ---")
    for i, line in enumerate(lines):
        if mid in line:
            print(f"Line {i+1}: {line.strip()[:120].encode('ascii', 'replace').decode('ascii')}")
