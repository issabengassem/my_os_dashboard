import re
import sys
sys.stdout.reconfigure(encoding='utf-8')

with open('public/index.html', 'r', encoding='utf-8') as f:
    text = f.read()

matches = [m.start() for m in re.finditer(r'botDrop', text)]
for idx in matches:
    print(text[max(0, idx-50):min(len(text), idx+400)])
    print('='*50)
