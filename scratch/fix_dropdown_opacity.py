with open('public/polish.css', 'r', encoding='utf-8') as f:
    polish = f.read()

opaque_dropdown_css = """
/* --------------------------------------------------------------------------
   SOLID OPAQUE DROPDOWNS & OVERLAYS (No Bleed-Through)
   -------------------------------------------------------------------------- */
#botDrop,
#modelDrop,
#dCustomModelMenu,
#dCustomModelDropdown,
.dropdown-panel,
div[id$="Drop"],
div[id$="Menu"],
div[id*="Modal"] > div.card,
div[id*="Modal"] > div[class*="card"] {
  background: #0c1014 !important;
  background-color: #0c1014 !important;
  opacity: 1 !important;
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
  border: 1px solid rgba(255, 255, 255, 0.14) !important;
  border-radius: 12px !important;
  box-shadow: 0 20px 50px -4px rgba(0, 0, 0, 0.95), 0 0 0 1px rgba(255, 255, 255, 0.08) !important;
  z-index: 100 !important;
}

#botDrop .botitem,
#modelDrop .modelitem {
  transition: background-color 0.15s ease, border-color 0.15s ease !important;
}

#botDrop .botitem:hover,
#modelDrop .modelitem:hover {
  background-color: rgba(255, 255, 255, 0.08) !important;
}
"""

if "SOLID OPAQUE DROPDOWNS" not in polish:
    polish += "\n" + opaque_dropdown_css
    with open('public/polish.css', 'w', encoding='utf-8') as f:
        f.write(polish)
    print("SUCCESS: Updated polish.css with solid opaque dropdown rules!")
else:
    print("Notice: polish.css already had rule")

# Update index.html
with open('public/index.html', 'r', encoding='utf-8') as f:
    html = f.read()

crlf = '\r\n' in html
nl = '\r\n' if crlf else '\n'

old_botdrop = """                  <div id="botDrop"
                    class="hidden absolute left-0 top-9 w-72 card !bg-[#0a1110f8] p-1.5 z-50 max-h-96 overflow-y-auto shadow-2xl space-y-1 border border-edge">
                  </div>"""

new_botdrop = """                  <div id="botDrop"
                    class="hidden absolute left-0 top-9 w-72 dropdown-panel p-1.5 z-50 max-h-96 overflow-y-auto shadow-2xl space-y-1 border border-white/10 rounded-xl">
                  </div>"""

old_modeldrop = """                  <div id="modelDrop"
                    class="hidden absolute left-0 top-9 w-80 card !bg-[#0a1110f8] p-1.5 z-40 max-h-96 overflow-y-auto shadow-2xl">
                  </div>"""

new_modeldrop = """                  <div id="modelDrop"
                    class="hidden absolute left-0 top-9 w-80 dropdown-panel p-1.5 z-50 max-h-96 overflow-y-auto shadow-2xl border border-white/10 rounded-xl">
                  </div>"""

target_bot = old_botdrop.replace('\n', nl)
repl_bot = new_botdrop.replace('\n', nl)
target_model = old_modeldrop.replace('\n', nl)
repl_model = new_modeldrop.replace('\n', nl)

if target_bot in html:
    html = html.replace(target_bot, repl_bot, 1)
    print("SUCCESS: botDrop updated in index.html")
else:
    print("WARNING: botDrop target not found")

if target_model in html:
    html = html.replace(target_model, repl_model, 1)
    print("SUCCESS: modelDrop updated in index.html")
else:
    print("WARNING: modelDrop target not found")

with open('public/index.html', 'w', encoding='utf-8') as f:
    f.write(html)

print("Finished updating dropdown files!")

