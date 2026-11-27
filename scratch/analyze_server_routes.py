import re

with open('server.js', 'r', encoding='utf-8') as f:
    code = f.read()

routes = re.findall(r'app\.(get|post|put|delete|patch)\([\'"]([^\'"]+)[\'"]', code)
print(f'Total Express routes: {len(routes)}')
for method, path in sorted(routes):
    print(f'{method.upper():6} {path}')

