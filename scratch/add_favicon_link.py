with open('public/index.html', 'r', encoding='utf-8') as f:
    text = f.read()

target = '<title>Claude Code OS — Hermes Agent</title>'
replacement = '''<title>Claude Code OS — Hermes Agent</title>
  <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
  <link rel="alternate icon" href="/favicon.ico" />'''

if target in text:
    text = text.replace(target, replacement, 1)
    print("Added favicon link tags")
else:
    print("target not found")

with open('public/index.html', 'w', encoding='utf-8') as f:
    f.write(text)

