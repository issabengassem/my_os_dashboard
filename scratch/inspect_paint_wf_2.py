import sys
sys.stdout.reconfigure(encoding='utf-8')

with open('public/index.html', 'r', encoding='utf-8') as f:
    text = f.read()

idx = text.find('function paintWorkflowCards')
if idx != -1:
    print(text[idx+1800:idx+3600])

