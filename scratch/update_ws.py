with open('public/index.html', 'r', encoding='utf-8', newline='') as f:
    content = f.read()

target = '          <!-- Top Breadcrumb & Status Bar -->\r\n          <div class="flex items-center justify-between gap-3 mb-3 text-xs">'
if target not in content:
    target = '          <!-- Top Breadcrumb & Status Bar -->\n          <div class="flex items-center justify-between gap-3 mb-3 text-xs">'

replacement = '          <!-- Top Breadcrumb & Status Bar -->\r\n          <div class="tab-sticky-header flex items-center justify-between gap-3 mb-3 text-xs">' if '\r\n' in content else '          <!-- Top Breadcrumb & Status Bar -->\n          <div class="tab-sticky-header flex items-center justify-between gap-3 mb-3 text-xs">'

if target in content:
    content = content.replace(target, replacement, 1)
    with open('public/index.html', 'w', encoding='utf-8', newline='') as f:
        f.write(content)
    print("SUCCESS: view-websites updated")
else:
    print("ERROR: target not found")

