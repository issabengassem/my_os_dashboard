with open('public/index.html', 'r', encoding='utf-8') as f:
    lines = f.readlines()

for target in ['openConnectionsModal', 'toggleDesignFullscreen', 'toggleWebsiteInspector']:
    print(f"\nSearching for '{target}':")
    for i, line in enumerate(lines):
        if target in line:
            print(f"Line {i+1}: {line.strip()[:120].encode('ascii', 'replace').decode('ascii')}")

