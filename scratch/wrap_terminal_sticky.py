with open('public/index.html', 'r', encoding='utf-8', newline='') as f:
    text = f.read()

crlf = '\r\n' in text
nl = '\r\n' if crlf else '\n'

target = '''        <!-- ===== VIEW: TERMINAL (Dual Target: Local Windows & VPS) ===== -->
        <section id="view-terminal" class="view">
          <div class="flex items-center gap-2 flex-wrap">'''

repl = '''        <!-- ===== VIEW: TERMINAL (Dual Target: Local Windows & VPS) ===== -->
        <section id="view-terminal" class="view">
          <div class="tab-sticky-header">
            <div class="flex items-center gap-2 flex-wrap">'''

target_norm = nl.join(target.splitlines())
repl_norm = nl.join(repl.splitlines())

if target_norm in text:
    text = text.replace(target_norm, repl_norm, 1)
    print("Added opening tab-sticky-header in terminal")
else:
    print("target_norm not found")

target2 = '''            <button class="pillbtn hover:!border-red-500/60 hover:!text-red-300 transition font-mono text-xs"
              title="Send Ctrl+C to cancel current command" onclick="termSendCtrlC()">⏹ CTRL+C</button>
          </div>

          <div class="card mt-4 overflow-hidden">'''

repl2 = '''            <button class="pillbtn hover:!border-red-500/60 hover:!text-red-300 transition font-mono text-xs"
              title="Send Ctrl+C to cancel current command" onclick="termSendCtrlC()">⏹ CTRL+C</button>
          </div>
        </div>

          <div class="card mt-4 overflow-hidden">'''

target2_norm = nl.join(target2.splitlines())
repl2_norm = nl.join(repl2.splitlines())

if target2_norm in text:
    text = text.replace(target2_norm, repl2_norm, 1)
    print("Added closing div for tab-sticky-header in terminal")
else:
    print("target2_norm not found")

with open('public/index.html', 'w', encoding='utf-8', newline='') as f:
    f.write(text)

print("Saved public/index.html")

