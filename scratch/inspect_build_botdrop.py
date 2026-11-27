import sys
sys.stdout.reconfigure(encoding='utf-8')

with open('public/index.html', 'r', encoding='utf-8') as f:
    text = f.read()

idx = text.find('function buildBotDrop()')
if idx != -1:
    print(text[idx:idx+1500])

