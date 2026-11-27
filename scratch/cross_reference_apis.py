import re

with open('public/index.html', 'r', encoding='utf-8') as f:
    client_code = f.read()

with open('server.js', 'r', encoding='utf-8') as f:
    server_code = f.read()

with open('websites_service.js', 'r', encoding='utf-8') as f:
    ws_code = f.read()

# Find client API calls
api_calls = set()
for m in re.finditer(r'(?:api|fetch)\s*\(\s*([`\'"])(/api/[^`\'"?]+)', client_code):
    api_calls.add(m.group(2))

# Also template literal calls: `/api/websites/${activeSiteId}/...`
template_calls = set()
for m in re.finditer(r'(?:api|fetch)\s*\(\s*`(/api/[^`?]+)`', client_code):
    template_calls.add(m.group(1))

# Also string concatenation calls: '/api/websites/' + activeSiteId + '/...'
concat_calls = set()
for m in re.finditer(r'(?:api|fetch)\s*\(\s*[\'"](/api/[^\'"]+)[\'"]\s*\+', client_code):
    concat_calls.add(m.group(1))

print(f"Direct API calls found: {len(api_calls)}")
for a in sorted(api_calls):
    print(f"  - {a}")

print(f"\nTemplate API calls: {len(template_calls)}")
for t in sorted(template_calls):
    print(f"  - {t}")

print(f"\nConcat API calls: {len(concat_calls)}")
for c in sorted(concat_calls):
    print(f"  - {c}")

# Find backend endpoints
backend_routes = set()
for code in [server_code, ws_code]:
    # app.get('/...', router.get('/...
    for m in re.finditer(r'(?:app|router)\.(?:get|post|put|delete|patch)\s*\(\s*(?:\[\s*)?[\'"]([^,\'"]+)[\'"]', code):
        backend_routes.add(m.group(1))

print(f"\nTotal backend route paths: {len(backend_routes)}")
for r in sorted(backend_routes):
    if r.startswith('/api/'):
        print(f"  Backend: {r}")

