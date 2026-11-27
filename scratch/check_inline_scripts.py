import re
import subprocess
import tempfile
import os

with open('public/index.html', 'r', encoding='utf-8') as f:
    html = f.read()

# Find all script blocks without src
pattern = re.compile(r'<script(?![^>]*\bsrc=)[^>]*>(.*?)</script>', re.DOTALL | re.IGNORECASE)
matches = list(pattern.finditer(html))
print(f"Found {len(matches)} inline script blocks.")

has_error = False
for idx, m in enumerate(matches):
    code = m.group(1)
    if not code.strip():
        continue
    # write to temp file
    with tempfile.NamedTemporaryFile(mode='w', suffix='.js', delete=False, encoding='utf-8') as tf:
        tf.write(code)
        tf_name = tf.name
    
    try:
        res = subprocess.run(['node', '--check', tf_name], capture_output=True, text=True)
        if res.returncode != 0:
            print(f"[ERR] Syntax error in inline script block #{idx+1}:")
            print(res.stderr)
            has_error = True
        else:
            print(f"[OK] Script block #{idx+1} ({len(code.splitlines())} lines) syntax OK.")
    finally:
        if os.path.exists(tf_name):
            os.remove(tf_name)

if not has_error:
    print("\nAll inline scripts pass JavaScript syntax checks!")
