with open('public/index.html', 'r', encoding='utf-8') as f:
    text = f.read()

import re
matches = re.findall(r'function\s+([A-Za-z0-9_]*skill[A-Za-z0-9_]*)\s*\(', text, re.IGNORECASE)
print("All functions matching skill:", matches)
# Check buttons or inputs in view-skills
m = re.search(r'<section id="view-skills".*?</section>', text, re.DOTALL)
if m:
    sec = m.group(0)
    buttons = re.findall(r'onclick=[\'"]([^\'"]+)[\'"]', sec)
    print("Onclick handlers in view-skills:", buttons)

