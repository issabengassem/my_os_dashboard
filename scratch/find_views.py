import re
from pathlib import Path

content = Path("public/index.html").read_text(encoding="utf-8")
views = re.findall(r'<section[^>]*id=["\']view-([^"\']+)["\']', content)
print("Sections found:", views)

modals = re.findall(r'id=["\']([a-zA-Z0-9_-]*(?:modal|dialog|drawer|overlay|popup|banner|prompt)[a-zA-Z0-9_-]*)["\']', content, re.IGNORECASE)
print("Modals/overlays found:", sorted(list(set(modals))))
