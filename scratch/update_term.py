with open('public/index.html', 'r', encoding='utf-8') as f:
    content = f.read()

old_term = '''        <!-- ===== VIEW: TERMINAL (Dual Target: Local Windows & VPS) ===== -->
        <section id="view-terminal" class="view">
          <div class="flex items-center gap-2 flex-wrap">
            <div class="flex items-center bg-black/50 border border-edge p-1 rounded-lg">
              <button id="termTabLocal"
                class="px-3 py-1.5 rounded-md text-xs font-mono font-bold transition flex items-center gap-1.5 bg-gold text-black shadow"
                onclick="switchTermTarget('local')">
                <span>💻</span>
                <span>Local Windows</span>
              </button>
              <button id="termTabVps"
                class="px-3 py-1.5 rounded-md text-xs font-mono font-bold transition flex items-center gap-1.5 text-slate-400 hover:text-white"
                onclick="switchTermTarget('vps')">
                <span>🌐</span>
                <span>Hermes VPS</span>
              </button>
            </div>

            <span id="termState"
              class="text-[10px] font-mono px-2 py-0.5 rounded border border-edge text-slate-400">…</span>
            <span id="termTargetLabel" class="text-xs font-mono text-slate-400 break-all">PowerShell · C:\\Users\\INSPIRON
              5410</span>

            <div class="ml-auto flex items-center gap-2">
              <button class="pillbtn" onclick="termReconnect()">⟳ RECONNECT</button>
              <button class="pillbtn" onclick="termClear()">CLEAR</button>
            </div>
          </div>

          <!-- Quick Launchers for Local Windows -->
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
          </div>

          <!-- Quick Launchers for Hermes VPS -->
          <div id="termChipsVps" class="hidden flex items-center gap-2 mt-3 flex-wrap">
            <button class="pillbtn !border-gold/60 !text-gold hover:!bg-gold/15 transition font-bold"
              title="Start interactive Hermes default agent" onclick="termQuick('hermes\\n')">⚡ HERMES</button>
            <button class="pillbtn hover:!border-gold/60 hover:!text-gold transition font-medium"
              title="Launch Orchestrator Supervisor Bot" onclick="termQuick('hermes -p orchestrator\\n')">👑 ORCHESTRATOR</button>
            <button class="pillbtn hover:!border-gold/60 hover:!text-gold transition font-medium"
              title="Launch Researcher Fact-Finder Bot" onclick="termQuick('hermes -p researcher\\n')">🔍 RESEARCHER</button>
            <button class="pillbtn hover:!border-gold/60 hover:!text-gold transition font-medium"
              title="Launch Librarian Knowledge Reviewer Bot" onclick="termQuick('hermes -p librarian\\n')">📚 LIBRARIAN</button>
            <button class="pillbtn hover:!border-gold/60 hover:!text-gold transition font-medium"
              title="Launch BengMail Personal Gmail Manager" onclick="termQuick('hermes -p bengmail\\n')">✉️ BENGMAIL</button>
            <button class="pillbtn hover:!border-gold/60 hover:!text-gold transition font-medium"
              title="Launch Domain Market Researcher Bot" onclick="termQuick('hermes -p domain-market-researcher\\n')">🌐 DOMAIN BOT</button>

            <span class="h-4 w-px bg-edge mx-0.5"></span>

            <button class="pillbtn hover:!border-cyan-500/60 hover:!text-cyan-300 transition"
              title="Run the Hermes doctor script" onclick="termQuick('/opt/hermes/doctor-hermes.sh\\n')">🩺 DOCTOR CHECK</button>
            <button class="pillbtn hover:!border-cyan-500/60 hover:!text-cyan-300 transition"
              title="Run the Hermes status script" onclick="termQuick('/opt/hermes/status-hermes.sh\\n')">◍ HERMES STATUS</button>
            <button class="pillbtn hover:!border-purple-400/60 hover:!text-purple-300 transition" title="Show memory and disk usage"
              onclick="termQuick('free -h && df -h\\n')">💾 MEMORY &amp; DISK</button>
            <button class="pillbtn hover:!border-red-500/60 hover:!text-red-300 transition font-mono text-xs"
              title="Send Ctrl+C to cancel current command" onclick="termSendCtrlC()">⏹ CTRL+C</button>
          </div>'''

new_term = '''        <!-- ===== VIEW: TERMINAL (Dual Target: Local Windows & VPS) ===== -->
        <section id="view-terminal" class="view">
          <div class="tab-sticky-header">
            <div class="flex items-center gap-2 flex-wrap">
              <div class="flex items-center bg-black/50 border border-edge p-1 rounded-lg">
                <button id="termTabLocal"
                  class="px-3 py-1.5 rounded-md text-xs font-mono font-bold transition flex items-center gap-1.5 bg-gold text-black shadow"
                  onclick="switchTermTarget('local')">
                  <span>💻</span>
                  <span>Local Windows</span>
                </button>
                <button id="termTabVps"
                  class="px-3 py-1.5 rounded-md text-xs font-mono font-bold transition flex items-center gap-1.5 text-slate-400 hover:text-white"
                  onclick="switchTermTarget('vps')">
                  <span>🌐</span>
                  <span>Hermes VPS</span>
                </button>
              </div>

              <span id="termState"
                class="text-[10px] font-mono px-2 py-0.5 rounded border border-edge text-slate-400">…</span>
              <span id="termTargetLabel" class="text-xs font-mono text-slate-400 break-all">PowerShell · C:\\Users\\INSPIRON
                5410</span>

              <div class="ml-auto flex items-center gap-2">
                <button class="pillbtn" onclick="termReconnect()">⟳ RECONNECT</button>
                <button class="pillbtn" onclick="termClear()">CLEAR</button>
              </div>
            </div>

            <!-- Quick Launchers for Local Windows -->
            <div id="termChipsLocal" class="flex gap-2 mt-2.5 flex-wrap">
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
            </div>

            <!-- Quick Launchers for Hermes VPS -->
            <div id="termChipsVps" class="hidden flex items-center gap-2 mt-2.5 flex-wrap">
              <button class="pillbtn !border-gold/60 !text-gold hover:!bg-gold/15 transition font-bold"
                title="Start interactive Hermes default agent" onclick="termQuick('hermes\\n')">⚡ HERMES</button>
              <button class="pillbtn hover:!border-gold/60 hover:!text-gold transition font-medium"
                title="Launch Orchestrator Supervisor Bot" onclick="termQuick('hermes -p orchestrator\\n')">👑 ORCHESTRATOR</button>
              <button class="pillbtn hover:!border-gold/60 hover:!text-gold transition font-medium"
                title="Launch Researcher Fact-Finder Bot" onclick="termQuick('hermes -p researcher\\n')">🔍 RESEARCHER</button>
              <button class="pillbtn hover:!border-gold/60 hover:!text-gold transition font-medium"
                title="Launch Librarian Knowledge Reviewer Bot" onclick="termQuick('hermes -p librarian\\n')">📚 LIBRARIAN</button>
              <button class="pillbtn hover:!border-gold/60 hover:!text-gold transition font-medium"
                title="Launch BengMail Personal Gmail Manager" onclick="termQuick('hermes -p bengmail\\n')">✉️ BENGMAIL</button>
              <button class="pillbtn hover:!border-gold/60 hover:!text-gold transition font-medium"
                title="Launch Domain Market Researcher Bot" onclick="termQuick('hermes -p domain-market-researcher\\n')">🌐 DOMAIN BOT</button>

              <span class="h-4 w-px bg-edge mx-0.5"></span>

              <button class="pillbtn hover:!border-cyan-500/60 hover:!text-cyan-300 transition"
                title="Run the Hermes doctor script" onclick="termQuick('/opt/hermes/doctor-hermes.sh\\n')">🩺 DOCTOR CHECK</button>
              <button class="pillbtn hover:!border-cyan-500/60 hover:!text-cyan-300 transition"
                title="Run the Hermes status script" onclick="termQuick('/opt/hermes/status-hermes.sh\\n')">◍ HERMES STATUS</button>
              <button class="pillbtn hover:!border-purple-400/60 hover:!text-purple-300 transition" title="Show memory and disk usage"
                onclick="termQuick('free -h && df -h\\n')">💾 MEMORY &amp; DISK</button>
              <button class="pillbtn hover:!border-pink-400/60 hover:!text-pink-300 transition"
                title="Start interactive Hermes chat" onclick="termQuick('hermes chat\\n')">💬 HERMES CHAT</button>
              <button class="pillbtn hover:!border-red-500/60 hover:!text-red-300 transition font-mono text-xs"
                title="Send Ctrl+C to cancel current command" onclick="termSendCtrlC()">⏹ CTRL+C</button>
            </div>
          </div>'''

if old_term in content:
    content = content.replace(old_term, new_term)
    with open('public/index.html', 'w', encoding='utf-8') as f:
        f.write(content)
    print("SUCCESS: view-terminal updated!")
else:
    print("ERROR: old_term not matched")

