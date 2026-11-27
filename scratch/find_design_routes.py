with open('server.js', 'r', encoding='utf-8') as f:
    server_code = f.read()

import re
matches = [m.start() for m in re.finditer(r'/api/design', server_code)]
print(f"Matches for /api/design in server.js: {len(matches)}")
for pos in matches:
    print(server_code[max(0, pos-40):min(len(server_code), pos+120)].replace('\n', ' '))
    print("-" * 50)

