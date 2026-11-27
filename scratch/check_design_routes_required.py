with open('server.js', 'r', encoding='utf-8') as f:
    server_code = f.read()

import re
matches = re.findall(r'design_routes', server_code)
print(f"Occurrences of 'design_routes' in server.js: {len(matches)}")

