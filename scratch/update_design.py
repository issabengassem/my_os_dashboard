with open('public/index.html', 'r', encoding='utf-8', newline='') as f:
    content = f.read()

target = 'id="designHeaderBar"\r\n            class="sticky top-[53px] z-20 bg-[#0a0e0e]/95 backdrop-blur-md py-3 -mt-2 mb-4 border-b border-white/5 flex flex-wrap items-end justify-between gap-3 shadow-lg"'
if target not in content:
    target = 'id="designHeaderBar"\n            class="sticky top-[53px] z-20 bg-[#0a0e0e]/95 backdrop-blur-md py-3 -mt-2 mb-4 border-b border-white/5 flex flex-wrap items-end justify-between gap-3 shadow-lg"'

replacement = 'id="designHeaderBar"\r\n            class="tab-sticky-header sticky top-[53px] z-20 bg-[#0a0e0e]/95 backdrop-blur-md py-3 -mt-2 mb-4 border-b border-white/5 flex flex-wrap items-end justify-between gap-3 shadow-lg"' if '\r\n' in content else 'id="designHeaderBar"\n            class="tab-sticky-header sticky top-[53px] z-20 bg-[#0a0e0e]/95 backdrop-blur-md py-3 -mt-2 mb-4 border-b border-white/5 flex flex-wrap items-end justify-between gap-3 shadow-lg"'

if target in content:
    content = content.replace(target, replacement, 1)
    with open('public/index.html', 'w', encoding='utf-8', newline='') as f:
        f.write(content)
    print("SUCCESS: view-design updated")
else:
    print("ERROR: target not found")

