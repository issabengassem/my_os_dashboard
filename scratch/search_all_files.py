import os, re

for root, dirs, files in os.walk('.'):
    dirs[:] = [d for d in dirs if d not in ['node_modules', '.git', 'scratch', '.user_uploaded']]
    for f in files:
        if f.endswith('.js') or f.endswith('.html'):
            p = os.path.join(root, f)
            with open(p, 'r', encoding='utf-8', errors='ignore') as fp:
                content = fp.read()
                if 'upload-reference' in content or '/api/design/generate' in content:
                    print(f"Match in {p}")
                    for line in content.splitlines():
                        if 'upload-reference' in line or '/api/design/generate' in line:
                            print(f"  {line.strip()[:120]}")

