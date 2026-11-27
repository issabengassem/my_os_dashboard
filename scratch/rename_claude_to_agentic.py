# 1. Update public/index.html
with open('public/index.html', 'r', encoding='utf-8', newline='') as f:
    html = f.read()

count_html_before = html.count('Claude Code OS')

html = html.replace('Claude Code OS — Hermes Agent', 'Agentic OS — Hermes Agent')
html = html.replace('Claude Code OS · Hermes Agent', 'Agentic OS · Hermes Agent')
html = html.replace('Claude Code OS · n8n Integration', 'Agentic OS · n8n Integration')
html = html.replace('Hello from Claude Code OS Dashboard', 'Hello from Agentic OS Dashboard')
html = html.replace('source: \'Claude Code OS\'', 'source: \'Agentic OS\'')
html = html.replace('Claude Code OS <span', 'Agentic OS <span')
html = html.replace('\'Claude Code OS Dashboard\'', '\'Agentic OS Dashboard\'')

# Any remaining Claude Code OS
html = html.replace('Claude Code OS', 'Agentic OS')

count_html_after = html.count('Claude Code OS')
print(f"index.html: replaced {count_html_before - count_html_after} occurrences. Remaining: {count_html_after}")

with open('public/index.html', 'w', encoding='utf-8', newline='') as f:
    f.write(html)


# 2. Update server.js
with open('server.js', 'r', encoding='utf-8', newline='') as f:
    srv = f.read()

count_srv_before = srv.count('Claude Code OS')
srv = srv.replace('Claude Code OS', 'Agentic OS')
count_srv_after = srv.count('Claude Code OS')
print(f"server.js: replaced {count_srv_before - count_srv_after} occurrences. Remaining: {count_srv_after}")

with open('server.js', 'w', encoding='utf-8', newline='') as f:
    f.write(srv)

print("Renaming completed successfully.")

