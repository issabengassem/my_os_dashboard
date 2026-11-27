with open('public/index.html', 'r', encoding='utf-8', newline='') as f:
    text = f.read()

# 1. Favicon links
title_target = '<title>Claude Code OS — Hermes Agent</title>'
title_repl = '''<title>Claude Code OS — Hermes Agent</title>
  <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
  <link rel="alternate icon" href="/favicon.ico" />'''

if title_target in text:
    text = text.replace(title_target, title_repl, 1)
    print("1. Added favicon link tags")
else:
    print("1. title_target not found")

# 2. botDrop & modelDrop
drop_target = '''                  <div id="botDrop"
                    class="hidden absolute left-0 top-9 w-72 card !bg-[#0a1110f8] p-1.5 z-50 max-h-96 overflow-y-auto shadow-2xl space-y-1 border border-edge">
                  </div>
                </div>
                <div class="relative">
                  <button id="modelBtn" class="pillbtn !text-[11px]">◍ <span id="curModel">Claude 3.7 Sonnet</span>
                    ▾</button>
                  <div id="modelDrop"
                    class="hidden absolute left-0 top-9 w-80 card !bg-[#0a1110f8] p-1.5 z-40 max-h-96 overflow-y-auto shadow-2xl">
                  </div>'''

drop_repl = '''                  <div id="botDrop"
                    class="hidden absolute left-0 top-9 w-72 dropdown-panel p-1.5 z-50 max-h-96 overflow-y-auto shadow-2xl space-y-1 border border-white/10 rounded-xl">
                  </div>
                </div>
                <div class="relative">
                  <button id="modelBtn" class="pillbtn !text-[11px]">◍ <span id="curModel">Claude 3.7 Sonnet</span>
                    ▾</button>
                  <div id="modelDrop"
                    class="hidden absolute left-0 top-9 w-80 dropdown-panel p-1.5 z-50 max-h-96 overflow-y-auto shadow-2xl border border-white/10 rounded-xl">
                  </div>'''

crlf = '\r\n' in text
nl = '\r\n' if crlf else '\n'

drop_target_norm = nl.join(drop_target.splitlines())
drop_repl_norm = nl.join(drop_repl.splitlines())

if drop_target_norm in text:
    text = text.replace(drop_target_norm, drop_repl_norm, 1)
    print("2. Updated botDrop & modelDrop to dropdown-panel")
else:
    print("2. drop_target_norm not found")

# 3. termChipsLocal:
# Move HERMES directly after GEMINI CLI, change CODEX icon from ⚡ to ⌨️
local_target = '''          <!-- Quick Launchers for Local Windows -->
          <div id="termChipsLocal" class="flex gap-2 mt-3 flex-wrap">
            <button class="pillbtn hover:!border-gold/60 hover:!text-gold transition font-bold"
              title="Launch Claude Code CLI in local terminal" onclick="termQuick('claude\\r')">🤖 CLAUDE CODE</button>
            <button class="pillbtn hover:!border-gold/60 hover:!text-gold transition font-bold"
              title="Launch OpenAI Codex CLI in local terminal" onclick="termQuick('codex\\r')">⚡ CODEX</button>
            <button class="pillbtn hover:!border-gold/60 hover:!text-gold transition font-bold"
              title="Launch OpenCode CLI in local terminal" onclick="termQuick('opencode\\r')">🌐 OPEN CODE</button>
            <button class="pillbtn hover:!border-gold/60 hover:!text-gold transition font-bold"
              title="Launch Gemini CLI in local terminal" onclick="termQuick('gemini\\r')">✨ GEMINI CLI</button>
            <button class="pillbtn hover:!border-cyan-500/60 hover:!text-cyan-300 transition font-mono text-xs"
              title="Change directory to dashboard project"
              onclick="termQuick('cd \\&quot;c:\\\\Bureau\\\\LLMS\\\\OPENCODE\\\\claude_code_os\\&quot;\\r')">📁 CD
              PROJECT</button>
            <button class="pillbtn hover:!border-red-500/60 hover:!text-red-300 transition font-mono text-xs"
              title="Send Ctrl+C to cancel current command" onclick="termSendCtrlC()">⏹ CTRL+C</button>

            <span class="h-4 w-px bg-edge mx-0.5"></span>

            <button class="pillbtn !border-gold/40 text-gold hover:!bg-gold/10 transition text-xs"
              title="SSH to Hermes Default Agent" onclick="termQuick('ssh -t hermes &quot;hermes&quot;\\r')">⚡ HERMES</button>
          </div>'''

local_repl = '''          <!-- Quick Launchers for Local Windows -->
          <div id="termChipsLocal" class="flex gap-2 mt-3 flex-wrap items-center">
            <button class="pillbtn hover:!border-gold/60 hover:!text-gold transition font-bold"
              title="Launch Claude Code CLI in local terminal" onclick="termQuick('claude\\r')">🤖 CLAUDE CODE</button>
            <button class="pillbtn hover:!border-gold/60 hover:!text-gold transition font-bold"
              title="Launch OpenAI Codex CLI in local terminal" onclick="termQuick('codex\\r')">⌨️ CODEX</button>
            <button class="pillbtn hover:!border-gold/60 hover:!text-gold transition font-bold"
              title="Launch OpenCode CLI in local terminal" onclick="termQuick('opencode\\r')">🌐 OPEN CODE</button>
            <button class="pillbtn hover:!border-gold/60 hover:!text-gold transition font-bold"
              title="Launch Gemini CLI in local terminal" onclick="termQuick('gemini\\r')">✨ GEMINI CLI</button>
            <button class="pillbtn !border-gold/40 text-gold hover:!bg-gold/10 transition text-xs font-bold"
              title="SSH to Hermes Default Agent" onclick="termQuick('ssh -t hermes &quot;hermes&quot;\\r')">⚡ HERMES</button>

            <span class="h-4 w-px bg-edge mx-0.5"></span>

            <button class="pillbtn hover:!border-cyan-500/60 hover:!text-cyan-300 transition font-mono text-xs"
              title="Change directory to dashboard project"
              onclick="termQuick('cd \\&quot;c:\\\\Bureau\\\\LLMS\\\\OPENCODE\\\\claude_code_os\\&quot;\\r')">📁 CD
              PROJECT</button>
            <button class="pillbtn hover:!border-red-500/60 hover:!text-red-300 transition font-mono text-xs"
              title="Send Ctrl+C to cancel current command" onclick="termSendCtrlC()">⏹ CTRL+C</button>
          </div>'''

local_target_norm = nl.join(local_target.splitlines())
local_repl_norm = nl.join(local_repl.splitlines())

if local_target_norm in text:
    text = text.replace(local_target_norm, local_repl_norm, 1)
    print("3. Updated termChipsLocal (Hermes after Gemini CLI, Codex icon)")
else:
    print("3. local_target_norm not found")

with open('public/index.html', 'w', encoding='utf-8', newline='') as f:
    f.write(text)

print("Saved public/index.html with exact line endings.")
