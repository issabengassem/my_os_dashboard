with open('public/index.html', 'r', encoding='utf-8') as f:
    text = f.read()

import re
matches = re.findall(r'function\s+([A-Za-z0-9_]*skill[A-Za-z0-9_]*)\s*\(', text, re.IGNORECASE)
print("Skill functions found:", matches)

