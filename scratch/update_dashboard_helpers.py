with open('public/dashboard-helpers.js', 'r', encoding='utf-8') as f:
    text = f.read()

# Replace toggleWebsiteInspector
old_twi = """function toggleWebsiteInspector() {
  const panel=$('wWorkspaceContainer').lastElementChild;
  panel.classList.toggle('inspector-collapsed');
  toast('Inspector collapsed. Choose Copy, Graphics, Design or AI Assistant to reopen.');
}"""

new_twi = """function toggleWebsiteInspector() {
  const panel = $('wInspectorPanel') || $('wWorkspaceContainer')?.lastElementChild;
  if (!panel) return;
  panel.classList.toggle('inspector-collapsed');
  const isCollapsed = panel.classList.contains('inspector-collapsed');
  toast(isCollapsed ? 'Inspector collapsed. Choose Copy, Graphics, Design or AI Assistant to reopen.' : 'Inspector opened.');
}"""

if old_twi in text:
    text = text.replace(old_twi, new_twi)
    print("Updated toggleWebsiteInspector")
else:
    print("old_twi not found")

# Guard preview iframe line 72
old_pif = "document.querySelector('#wPreviewIframe').name=location.origin;"
new_pif = "const pIframe = document.querySelector('#wPreviewIframe'); if (pIframe) pIframe.name = location.origin;"

if old_pif in text:
    text = text.replace(old_pif, new_pif)
    print("Updated pIframe guard")
else:
    print("old_pif not found")

with open('public/dashboard-helpers.js', 'w', encoding='utf-8') as f:
    f.write(text)

print("Saved public/dashboard-helpers.js")

