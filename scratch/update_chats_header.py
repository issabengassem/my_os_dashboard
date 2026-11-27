with open('public/index.html', 'r', encoding='utf-8', newline='') as f:
    content = f.read()

target = '            <div class="card overflow-hidden">\r\n              <div class="flex items-center gap-2 px-3 py-2.5 border-b border-edge">'
if target not in content:
    target = '            <div class="card overflow-hidden">\n              <div class="flex items-center gap-2 px-3 py-2.5 border-b border-edge">'

replacement = '            <div class="card overflow-hidden">\r\n              <div class="sticky top-[53px] z-20 bg-[#0c1312]/98 backdrop-blur-md flex items-center gap-2 px-3 py-2.5 border-b border-edge">' if '\r\n' in content else '            <div class="card overflow-hidden">\n              <div class="sticky top-[53px] z-20 bg-[#0c1312]/98 backdrop-blur-md flex items-center gap-2 px-3 py-2.5 border-b border-edge">'

if target in content:
    content = content.replace(target, replacement, 1)
    with open('public/index.html', 'w', encoding='utf-8', newline='') as f:
        f.write(content)
    print("SUCCESS: view-chats header updated")
else:
    print("ERROR: target not found in view-chats")

