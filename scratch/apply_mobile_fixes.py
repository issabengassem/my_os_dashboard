import re
from pathlib import Path

path = Path("public/index.html")
# Read keeping original newlines
content = path.read_text(encoding="utf-8")
original_len = len(content)

replacements = []

# 1. Home header path break-all & flex-wrap
replacements.append((
    '''              <h1 class="text-xl sm:text-2xl font-extrabold text-white tracking-tight"><span
                  class="text-slate-500 font-medium">◍</span> <span id="greet">Hello, ISSA.</span> <span
                  class="text-slate-500 font-semibold">Today at a glance.</span>
                <span id="scorePill"
                  class="ml-2 align-middle text-[10px] font-mono px-2 py-1 rounded-full border border-edge text-slate-400">●
                  …</span>
              </h1>
              <p class="text-xs font-mono text-slate-500 mt-1.5">● Currently in <span
                  class="text-slate-300">C:\\Bureau\\LLMS\\OPENCODE\\claude_code_os</span> · <span id="sessCount">…</span>
              </p>
            </div>
            <div class="flex gap-1 text-[10px] font-mono" id="rangeBtns">''',
    '''              <h1 class="text-xl sm:text-2xl font-extrabold text-white tracking-tight flex flex-wrap items-center">
                <span class="text-slate-500 font-medium mr-1.5">◍</span> <span id="greet">Hello, ISSA.</span> <span
                  class="text-slate-500 font-semibold ml-1.5">Today at a glance.</span>
                <span id="scorePill"
                  class="ml-2 align-middle text-[10px] font-mono px-2 py-0.5 rounded-full border border-edge text-slate-400">●
                  …</span>
              </h1>
              <p class="text-xs font-mono text-slate-500 mt-1.5 break-all">● Currently in <span
                  class="text-slate-300">C:\\Bureau\\LLMS\\OPENCODE\\claude_code_os</span> · <span id="sessCount">…</span>
              </p>
            </div>
            <div class="flex gap-1 text-[10px] font-mono flex-wrap" id="rangeBtns">'''
))

# 2. Home backend card header & paths
replacements.append((
    '''          <div class="card p-4 mt-4">
            <div class="flex gap-2 text-[10px] font-mono"><span class="pillbtn on">BACKEND</span><span
                class="pillbtn">KEYS · VERIFIED ON VPS</span><span class="ml-auto text-slate-600">via SSH · no keys in
                browser</span></div>
            <p class="text-xs font-mono text-slate-400 mt-3">Live backend&nbsp; <b
                class="text-white">hermes@104.248.37.168</b> &nbsp;·&nbsp; keys live on VPS only</p>''',
    '''          <div class="card p-4 mt-4">
            <div class="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono">
              <div class="flex items-center gap-1.5">
                <span class="pillbtn on">BACKEND</span>
                <span class="pillbtn">KEYS · VERIFIED ON VPS</span>
              </div>
              <span class="text-slate-500 text-[10px]">via SSH · no keys in browser</span>
            </div>
            <p class="text-xs font-mono text-slate-400 mt-3 break-all">Live backend&nbsp; <b
                class="text-white">hermes@104.248.37.168</b> &nbsp;·&nbsp; keys live on VPS only</p>'''
))

# 3. Home second brain button row & stat cards
replacements.append((
    '''                <div class="flex items-center gap-3">
                  <div
                    class="w-11 h-11 rounded-xl bg-cyan-500/10 border border-cyan-500/40 grid place-items-center text-xl shadow-[0_0_20px_rgba(6,182,212,0.15)]">
                    🪐</div>
                  <div>
                    <div class="flex items-center gap-2">
                      <span class="text-xs font-mono font-bold text-cyan-400 tracking-wider uppercase">AI OS · Second
                        Brain</span>
                      <span
                        class="text-[9px] font-mono px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">3D
                        UNIVERSE</span>
                    </div>
                    <h3 class="text-sm font-bold text-white mt-0.5">Every idea. Connected.</h3>
                    <p class="text-[11px] font-mono text-slate-400 mt-0.5" id="homeBrainStats">120 notes · 4 sources ·
                      246 connections · Business Wiki &amp; Friszita Studio</p>
                  </div>
                </div>
                <div class="flex items-center gap-2">
                  <button onclick="event.stopPropagation(); rebuildSecondBrainAction(this)"
                    class="pillbtn !text-gold !border-gold/50 hover:!bg-gold hover:!text-black transition"
                    title="Scan local files and update knowledge">🔄 SYNC</button>
                  <span
                    class="text-xs font-mono text-cyan-300 border border-cyan-500/40 px-3 py-1.5 rounded-lg bg-cyan-500/10 hover:bg-cyan-500/20 transition flex items-center gap-1.5">
                    <span>EXPLORE 3D BRAIN</span>
                    <span>→</span>
                  </span>
                </div>''',
    '''                <div class="flex items-center gap-3">
                  <div
                    class="w-11 h-11 rounded-xl bg-cyan-500/10 border border-cyan-500/40 grid place-items-center text-xl shadow-[0_0_20px_rgba(6,182,212,0.15)] shrink-0">
                    🪐</div>
                  <div class="min-w-0">
                    <div class="flex items-center gap-2 flex-wrap">
                      <span class="text-xs font-mono font-bold text-cyan-400 tracking-wider uppercase">AI OS · Second
                        Brain</span>
                      <span
                        class="text-[9px] font-mono px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">3D
                        UNIVERSE</span>
                    </div>
                    <h3 class="text-sm font-bold text-white mt-0.5">Every idea. Connected.</h3>
                    <p class="text-[11px] font-mono text-slate-400 mt-0.5" id="homeBrainStats">120 notes · 4 sources ·
                      246 connections · Business Wiki &amp; Friszita Studio</p>
                  </div>
                </div>
                <div class="flex items-center gap-2 flex-wrap self-stretch sm:self-auto justify-end">
                  <button onclick="event.stopPropagation(); rebuildSecondBrainAction(this)"
                    class="pillbtn !text-gold !border-gold/50 hover:!bg-gold hover:!text-black transition"
                    title="Scan local files and update knowledge">🔄 SYNC</button>
                  <span
                    class="text-xs font-mono text-cyan-300 border border-cyan-500/40 px-2.5 py-1.5 rounded-lg bg-cyan-500/10 hover:bg-cyan-500/20 transition flex items-center gap-1.5">
                    <span>EXPLORE 3D BRAIN</span>
                    <span>→</span>
                  </span>
                </div>'''
))

# 4. Home Spend and Active Model pill wrap
replacements.append((
    '''            <div class="card p-4 mt-4">
              <div class="flex justify-between text-[10px] font-mono text-slate-500"><span>ESTIMATED SPEND · runs.log
                  ledger</span><button class="pillbtn" onclick="spinBtn(this,()=>loadCosts(true))">⟳ CALCULATE</button>
              </div>''',
    '''            <div class="card p-4 mt-4">
              <div class="flex items-center justify-between flex-wrap gap-2 text-[10px] font-mono text-slate-500"><span>ESTIMATED SPEND · runs.log
                  ledger</span><button class="pillbtn shrink-0" onclick="spinBtn(this,()=>loadCosts(true))">⟳ CALCULATE</button>
              </div>'''
))

replacements.append((
    '''            <div class="card p-4 mt-4">
              <div class="flex justify-between text-[10px] font-mono text-slate-500"><span id="syncLine">SYNC ·
                  runs.log</span><button class="pillbtn" onclick="spinBtn(this,loadStats)">⟳ REFRESH</button></div>''',
    '''            <div class="card p-4 mt-4">
              <div class="flex items-center justify-between flex-wrap gap-2 text-[10px] font-mono text-slate-500"><span id="syncLine">SYNC ·
                  runs.log</span><button class="pillbtn shrink-0" onclick="spinBtn(this,loadStats)">⟳ REFRESH</button></div>'''
))

replacements.append((
    '''                  <p class="font-bold text-white mt-1">🟠 <span class="activeModelLbl">openai/gpt-5.6-luna</span> <span
                      class="block text-[10px] font-mono font-normal text-slate-500 activeModelVia">VIA OPENROUTER ·
                      VPS</span></p>
                  <div class="flex gap-1 mt-2 text-[9px] font-mono"><span class="pillbtn on">VPS ●</span><span
                      class="pillbtn">SSH →</span><span class="pillbtn">HERMES</span><span class="pillbtn">LIVE</span>
                  </div>''',
    '''                  <p class="font-bold text-white mt-1">🟠 <span class="activeModelLbl break-all">openai/gpt-5.6-luna</span> <span
                      class="block text-[10px] font-mono font-normal text-slate-500 activeModelVia">VIA OPENROUTER ·
                      VPS</span></p>
                  <div class="flex gap-1 mt-2 text-[9px] font-mono flex-wrap"><span class="pillbtn on">VPS ●</span><span
                      class="pillbtn">SSH →</span><span class="pillbtn">HERMES</span><span class="pillbtn">LIVE</span>
                  </div>'''
))

# 5. Skills View: Runner overflow fix
replacements.append((
    '''        <section id="view-skills" class="view">
          <div class="flex items-center justify-between flex-wrap gap-3">
            <div>
              <h2 class="text-lg font-extrabold text-white">Skills <span class="text-slate-500 font-medium">· executable
                  AI competencies</span></h2>
              <p class="text-[11px] font-mono text-slate-500 mt-1">Discovered in <span id="skillsDirs"
                  class="text-gold">…</span></p>
            </div>
            <div class="flex items-center gap-2">
              <span class="text-xs font-mono text-slate-400">Runner:</span>
              <select id="skillRunner"
                class="bg-[#0b1211] border border-edge rounded-lg px-2.5 py-1.5 text-xs text-gold font-mono outline-none focus:border-gold/60">
                <option value="auto" selected>⚡ Auto (Hermes VPS / Claude)</option>
                <option value="hermes">🤖 Hermes VPS (Online)</option>
                <option value="claude">💻 Claude CLI (Local)</option>
              </select>
              <button class="pillbtn" onclick="spinBtn(this,()=>loadSkills())">⟳ REFRESH</button>
            </div>
          </div>''',
    '''        <section id="view-skills" class="view">
          <div class="flex items-center justify-between flex-wrap gap-3">
            <div class="min-w-0">
              <h2 class="text-lg font-extrabold text-white">Skills <span class="text-slate-500 font-medium">· executable
                  AI competencies</span></h2>
              <p class="text-[11px] font-mono text-slate-500 mt-1 break-all">Discovered in <span id="skillsDirs"
                  class="text-gold">…</span></p>
            </div>
            <div class="flex items-center gap-2 flex-wrap sm:flex-nowrap w-full sm:w-auto">
              <span class="text-xs font-mono text-slate-400">Runner:</span>
              <select id="skillRunner"
                class="flex-1 sm:flex-none max-w-[200px] sm:max-w-none bg-[#0b1211] border border-edge rounded-lg px-2.5 py-1.5 text-xs text-gold font-mono outline-none focus:border-gold/60 min-w-0">
                <option value="auto" selected>⚡ Auto (Hermes VPS / Claude)</option>
                <option value="hermes">🤖 Hermes VPS (Online)</option>
                <option value="claude">💻 Claude CLI (Local)</option>
              </select>
              <button class="pillbtn shrink-0" onclick="spinBtn(this,()=>loadSkills())">⟳ REFRESH</button>
            </div>
          </div>'''
))

# 6. Memory View: Header wrap & editor wrap
replacements.append((
    '''        <section id="view-memory" class="view">
          <div class="flex items-center justify-between">
            <h2 class="text-lg font-extrabold text-white">Memory <span class="text-xs font-mono text-slate-500">live
                from VPS · built-in + provider</span></h2>
            <button class="pillbtn" onclick="spinBtn(this,()=>loadMemory(true))">⟳ REFRESH</button>
          </div>''',
    '''        <section id="view-memory" class="view">
          <div class="flex items-center justify-between flex-wrap gap-2">
            <h2 class="text-lg font-extrabold text-white">Memory <span class="text-xs font-mono text-slate-500">live
                from VPS · built-in + provider</span></h2>
            <button class="pillbtn shrink-0" onclick="spinBtn(this,()=>loadMemory(true))">⟳ REFRESH</button>
          </div>'''
))

replacements.append((
    '''              <div class="flex items-center gap-2 mt-2">
                <span id="memCount" class="text-[11px] font-mono text-slate-500"></span>
                <span class="ml-auto"></span>
                <button class="pillbtn" onclick="memCancel()">✕ CANCEL</button>
                <button id="memSaveBtn" class="pillbtn !text-gold !border-gold/50" onclick="memSave()">💾 SAVE
                  CHANGES</button>
              </div>''',
    '''              <div class="flex items-center gap-2 mt-2 flex-wrap">
                <span id="memCount" class="text-[11px] font-mono text-slate-500"></span>
                <span class="ml-auto"></span>
                <button class="pillbtn" onclick="memCancel()">✕ CANCEL</button>
                <button id="memSaveBtn" class="pillbtn !text-gold !border-gold/50" onclick="memSave()">💾 SAVE
                  CHANGES</button>
              </div>'''
))

# 7. Second Brain: Header wrap & 3D canvas height responsive
replacements.append((
    '''        <section id="view-brain" class="view">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 class="text-lg font-extrabold text-white flex items-center gap-2">
                <span>🪐</span>
                <span>Issa Second Brain</span>
                <span
                  class="text-xs font-mono font-normal text-cyan-400 border border-cyan-500/40 bg-cyan-500/10 px-2 py-0.5 rounded">3D
                  KNOWLEDGE UNIVERSE</span>
              </h2>
              <p class="text-xs font-mono text-slate-400 mt-1">A living knowledge system connecting your business wiki,
                core context, operating references, and studio.</p>
            </div>
            <div class="flex items-center gap-2 flex-wrap">''',
    '''        <section id="view-brain" class="view">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 class="text-lg font-extrabold text-white flex items-center gap-2 flex-wrap">
                <span>🪐</span>
                <span>Issa Second Brain</span>
                <span
                  class="text-xs font-mono font-normal text-cyan-400 border border-cyan-500/40 bg-cyan-500/10 px-2 py-0.5 rounded">3D
                  KNOWLEDGE UNIVERSE</span>
              </h2>
              <p class="text-xs font-mono text-slate-400 mt-1">A living knowledge system connecting your business wiki,
                core context, operating references, and studio.</p>
            </div>
            <div class="flex items-center gap-2 flex-wrap">'''
))

replacements.append((
    '''          <div class="card mt-4 overflow-hidden border border-edge relative"
            style="height: 680px; box-shadow: 0 20px 50px rgba(0,0,0,0.6);">''',
    '''          <div class="card mt-4 overflow-hidden border border-edge relative h-[460px] sm:h-[680px]"
            style="box-shadow: 0 20px 50px rgba(0,0,0,0.6);">'''
))

replacements.append((
    '''            <div class="flex gap-2">
              <input id="brainSearchInput" type="text"
                placeholder="Search across Tuiglo, Friszita, Agency, 90-day priorities, etc..."
                class="flex-1 bg-black/40 border border-edge rounded-lg px-3.5 py-2 text-xs text-slate-200 outline-none focus:border-cyan-500/60 font-mono"
                onkeydown="if(event.key==='Enter')searchBrainNotes()" />
              <button class="pillbtn !text-cyan-300 !border-cyan-500/50 hover:!bg-cyan-500 hover:!text-black transition"
                onclick="searchBrainNotes()">🔍 SEARCH</button>
            </div>''',
    '''            <div class="flex gap-2 flex-wrap sm:flex-nowrap">
              <input id="brainSearchInput" type="text"
                placeholder="Search across Tuiglo, Friszita, Agency, 90-day priorities, etc..."
                class="flex-1 min-w-[200px] bg-black/40 border border-edge rounded-lg px-3.5 py-2 text-xs text-slate-200 outline-none focus:border-cyan-500/60 font-mono"
                onkeydown="if(event.key==='Enter')searchBrainNotes()" />
              <button class="pillbtn !text-cyan-300 !border-cyan-500/50 hover:!bg-cyan-500 hover:!text-black transition shrink-0"
                onclick="searchBrainNotes()">🔍 SEARCH</button>
            </div>'''
))

# 8. Activity View: 3 stats responsive grid
replacements.append((
    '''          <div class="flex items-center justify-between">
            <h2 class="text-lg font-extrabold text-white">Activity <span
                class="text-xs font-mono text-slate-500">/api/logs · runs.log</span></h2>
            <label class="text-xs font-mono text-slate-400 flex items-center gap-1.5"><input id="actAuto"
                type="checkbox" checked class="accent-yellow-500"> auto 3s</label>
          </div>
          <div class="grid grid-cols-3 gap-4 mt-4">''',
    '''          <div class="flex items-center justify-between flex-wrap gap-2">
            <h2 class="text-lg font-extrabold text-white">Activity <span
                class="text-xs font-mono text-slate-500">/api/logs · runs.log</span></h2>
            <label class="text-xs font-mono text-slate-400 flex items-center gap-1.5"><input id="actAuto"
                type="checkbox" checked class="accent-yellow-500"> auto 3s</label>
          </div>
          <div class="grid grid-cols-3 gap-2.5 sm:gap-4 mt-4">'''
))

# 9. Agent View: Stat cards & quick ask input
replacements.append((
    '''        <section id="view-agent" class="view">
          <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div class="card p-3.5">
              <p class="text-[10px] font-mono text-slate-500">AGENT</p>
              <p class="font-mono font-bold text-white">hermes-vps</p><span id="agentOnline"
                class="text-[10px] font-mono px-1.5 py-0.5 rounded border border-edge text-slate-400">● …</span>
            </div>
            <div class="card p-3.5">
              <p class="text-[10px] font-mono text-slate-500">ACTIVE MODEL</p>
              <p class="font-bold text-white text-sm">🟠 <span class="activeModelLbl">openai/gpt-5.6-luna</span></p>
              <p class="text-[10px] font-mono text-slate-500 activeModelVia">VIA OPENROUTER · VPS</p>
            </div>''',
    '''        <section id="view-agent" class="view">
          <div class="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
            <div class="card p-3 sm:p-3.5">
              <p class="text-[10px] font-mono text-slate-500">AGENT</p>
              <p class="font-mono font-bold text-white">hermes-vps</p><span id="agentOnline"
                class="text-[10px] font-mono px-1.5 py-0.5 rounded border border-edge text-slate-400">● …</span>
            </div>
            <div class="card p-3 sm:p-3.5">
              <p class="text-[10px] font-mono text-slate-500">ACTIVE MODEL</p>
              <p class="font-bold text-white text-xs sm:text-sm">🟠 <span class="activeModelLbl break-all">openai/gpt-5.6-luna</span></p>
              <p class="text-[10px] font-mono text-slate-500 activeModelVia">VIA OPENROUTER · VPS</p>
            </div>'''
))

replacements.append((
    '''            <div class="p-3 border-t border-edge flex gap-2">
              <input id="agentQuick" placeholder="Ask Hermes anything. (drop or paste an image)"
                class="flex-1 bg-black/40 border border-edge rounded-lg px-3.5 py-2.5 text-sm placeholder:text-slate-600 outline-none focus:border-gold/60" />
              <button onclick="quickAsk()"
                class="px-4 py-2 rounded-lg bg-white/10 border border-edge font-mono text-xs font-bold hover:bg-gold hover:text-black hover:border-gold transition">➤
                SEND</button>
            </div>''',
    '''            <div class="p-3 border-t border-edge flex gap-2">
              <input id="agentQuick" placeholder="Ask Hermes anything..."
                class="flex-1 min-w-0 bg-black/40 border border-edge rounded-lg px-3 py-2 text-xs sm:text-sm placeholder:text-slate-600 outline-none focus:border-gold/60" />
              <button onclick="quickAsk()"
                class="px-3.5 py-2 rounded-lg bg-white/10 border border-edge font-mono text-xs font-bold hover:bg-gold hover:text-black hover:border-gold transition shrink-0">➤
                SEND</button>
            </div>'''
))

# 10. Operator Chat View: Sessions list max-h & chat toolbar overflow-x-auto
replacements.append((
    '''        <section id="view-chats" class="view">
          <div class="grid lg:grid-cols-[210px_1fr] gap-4">
            <div class="card p-3 h-fit lg:sticky lg:top-[70px] lg:self-start">
              <div class="flex justify-between items-center px-1 mb-2">
                <p class="text-[10px] tracking-[.2em] font-mono text-slate-500">CHATS</p><span
                  class="text-slate-600 text-xs">❐</span>
              </div>
              <div id="chatList" class="space-y-1"></div>
            </div>
            <div class="card overflow-hidden">
              <div class="flex items-center gap-2 px-3 py-2.5 border-b border-edge">''',
    '''        <section id="view-chats" class="view">
          <div class="grid lg:grid-cols-[210px_1fr] gap-4">
            <div class="card p-3 h-fit lg:sticky lg:top-[70px] lg:self-start">
              <div class="flex justify-between items-center px-1 mb-2">
                <p class="text-[10px] tracking-[.2em] font-mono text-slate-500">CHATS</p><span
                  class="text-slate-600 text-xs">❐</span>
              </div>
              <div id="chatList" class="space-y-1 max-h-44 lg:max-h-[calc(100vh-140px)] overflow-y-auto"></div>
            </div>
            <div class="card overflow-hidden">
              <div class="flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-2 sm:py-2.5 border-b border-edge overflow-x-auto whitespace-nowrap scrollbar-none">'''
))

# 11. Cron View: Header wrap
replacements.append((
    '''        <section id="view-cron" class="view">
          <div class="flex items-center justify-between">
            <h2 class="text-lg font-extrabold text-white">Cron <span class="text-xs font-mono text-slate-500">read-only
                · live from VPS</span></h2>
            <button class="pillbtn" onclick="spinBtn(this,()=>loadCron(true))">⟳ REFRESH</button>
          </div>''',
    '''        <section id="view-cron" class="view">
          <div class="flex items-center justify-between flex-wrap gap-2">
            <h2 class="text-lg font-extrabold text-white">Cron <span class="text-xs font-mono text-slate-500">read-only
                · live from VPS</span></h2>
            <button class="pillbtn shrink-0" onclick="spinBtn(this,()=>loadCron(true))">⟳ REFRESH</button>
          </div>'''
))

# 12. Workflows View: Stat cards fix from 3 cols to 2 cols
replacements.append((
    '''          <div class="grid grid-cols-3 gap-4 mt-4">
            <div class="statcard bg-gradient-to-br from-[#0a241c] to-[#07110d]">
              <p class="text-[10px] font-mono tracking-widest text-emerald-300/70">Total</p>
              <p id="wfTotal" class="text-3xl font-extrabold text-white mt-1">0</p>
              <p class="text-[11px] text-slate-500">workflows</p>
            </div>
            <div class="statcard bg-gradient-to-br from-[#1a1530] to-[#0c0a18]">
              <p class="text-[10px] font-mono tracking-widest text-violet-300/70">Error Rate</p>
              <p id="wfErrorRate" class="text-3xl font-extrabold text-red-300 mt-1">0%</p>
              <p class="text-[11px] text-slate-500">last executions</p>
            </div>
          </div>''',
    '''          <div class="grid grid-cols-2 gap-3 sm:gap-4 mt-3 sm:mt-4">
            <div class="statcard bg-gradient-to-br from-[#0a241c] to-[#07110d]">
              <p class="text-[10px] font-mono tracking-widest text-emerald-300/70">Total</p>
              <p id="wfTotal" class="text-3xl font-extrabold text-white mt-1">0</p>
              <p class="text-[11px] text-slate-500">workflows</p>
            </div>
            <div class="statcard bg-gradient-to-br from-[#1a1530] to-[#0c0a18]">
              <p class="text-[10px] font-mono tracking-widest text-violet-300/70">Error Rate</p>
              <p id="wfErrorRate" class="text-3xl font-extrabold text-red-300 mt-1">0%</p>
              <p class="text-[11px] text-slate-500">last executions</p>
            </div>
          </div>'''
))

# 13. Terminal View: Header wrap & break-all
replacements.append((
    '''        <section id="view-terminal" class="view">
          <div class="flex items-center gap-3 flex-wrap">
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
            <span id="termTargetLabel" class="text-xs font-mono text-slate-400">PowerShell · C:\\Users\\INSPIRON
              5410</span>''',
    '''        <section id="view-terminal" class="view">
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
              5410</span>'''
))

# 14. Website OS: Hide Dock on Left on mobile & Canvas toolbar responsive
replacements.append((
    '''            <div class="flex items-center gap-2">
              <button id="wAiDockBtn" onclick="toggleAiAssistantDock()" class="pillbtn flex items-center gap-1.5 text-[11px]" title="Switch AI Assistant to the Left or Right of preview">
                <span id="wAiDockIcon">⇋</span>
                <span id="wAiDockLabel">Dock on Left</span>
              </button>
              <button onclick="toggleWebsiteFullscreen()" class="pillbtn flex items-center gap-1 text-[11px]">
                <span>⛶</span> Full screen
              </button>
            </div>''',
    '''            <div class="flex items-center gap-2">
              <button id="wAiDockBtn" onclick="toggleAiAssistantDock()" class="pillbtn hidden sm:flex items-center gap-1.5 text-[11px]" title="Switch AI Assistant to the Left or Right of preview">
                <span id="wAiDockIcon">⇋</span>
                <span id="wAiDockLabel">Dock on Left</span>
              </button>
              <button onclick="toggleWebsiteFullscreen()" class="pillbtn flex items-center gap-1 text-[11px]">
                <span>⛶</span> Full screen
              </button>
            </div>'''
))

replacements.append((
    '''              <!-- Canvas Control Toolbar -->
              <div class="sticky top-0 z-20 flex items-center justify-between gap-3 px-4 py-2.5 border-b border-edge bg-[#0a0e0f]/95 backdrop-blur-md text-xs font-mono">''',
    '''              <!-- Canvas Control Toolbar -->
              <div class="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-edge bg-[#0a0e0f]/95 backdrop-blur-md text-xs font-mono">'''
))

replacements.append((
    '''              <!-- Interactive Canvas Area -->
              <div class="canvas-grid p-6 sm:p-10 flex-1 flex flex-col items-center justify-start overflow-auto relative">''',
    '''              <!-- Interactive Canvas Area -->
              <div class="canvas-grid p-2 sm:p-6 lg:p-10 flex-1 flex flex-col items-center justify-start overflow-auto relative">'''
))

# 15. Design Studio: Header Tabs and Picker
replacements.append((
    '''            <!-- Sub-tabs: 01 Create | 02 Library | 03 Insights | 04 Studio + Header Icons (Picture 4) -->
            <div class="flex items-center gap-3">
              <div class="flex items-center gap-5 text-xs font-mono text-slate-400 border-b border-white/5 pb-1" id="designMainTabs">
                <button class="relative pb-2 font-medium text-white transition flex items-center gap-1.5 cursor-pointer" data-dtab="create" onclick="switchDesignTab('create')">
                  <span class="text-slate-500 text-[10px]">01</span> Create
                  <span class="tab-indicator absolute bottom-0 left-0 right-0 h-[2px] bg-gradient-to-r from-cyan-400 via-purple-500 to-pink-500 rounded-full shadow-[0_0_10px_rgba(168,85,247,0.8)]"></span>
                </button>
                <button class="relative pb-2 font-medium text-slate-400 hover:text-white transition flex items-center gap-1.5 cursor-pointer" data-dtab="library" onclick="switchDesignTab('library')">
                  <span class="text-slate-500 text-[10px]">02</span> Library
                </button>
                <button class="relative pb-2 font-medium text-slate-400 hover:text-white transition flex items-center gap-1.5 cursor-pointer" data-dtab="insights" onclick="switchDesignTab('insights')">
                  <span class="text-slate-500 text-[10px]">03</span> Insights
                </button>
                <button class="relative pb-2 font-medium text-slate-400 hover:text-white transition flex items-center gap-1.5 cursor-pointer" data-dtab="studio" onclick="switchDesignTab('studio')">
                  <span class="text-slate-500 text-[10px]">04</span> Studio
                </button>
              </div>

              <!-- Header Action Icons -->
              <div class="flex items-center gap-1 text-slate-400 pl-2">''',
    '''            <!-- Sub-tabs: 01 Create | 02 Library | 03 Insights | 04 Studio + Header Icons (Picture 4) -->
            <div class="flex items-center gap-2 w-full sm:w-auto justify-between sm:justify-start">
              <div class="flex items-center gap-3 sm:gap-5 text-xs font-mono text-slate-400 border-b border-white/5 pb-1 flex-1 sm:flex-none overflow-x-auto whitespace-nowrap scrollbar-none" id="designMainTabs">
                <button class="relative pb-2 font-medium text-white transition flex items-center gap-1.5 cursor-pointer" data-dtab="create" onclick="switchDesignTab('create')">
                  <span class="text-slate-500 text-[10px]">01</span> Create
                  <span class="tab-indicator absolute bottom-0 left-0 right-0 h-[2px] bg-gradient-to-r from-cyan-400 via-purple-500 to-pink-500 rounded-full shadow-[0_0_10px_rgba(168,85,247,0.8)]"></span>
                </button>
                <button class="relative pb-2 font-medium text-slate-400 hover:text-white transition flex items-center gap-1.5 cursor-pointer" data-dtab="library" onclick="switchDesignTab('library')">
                  <span class="text-slate-500 text-[10px]">02</span> Library
                </button>
                <button class="relative pb-2 font-medium text-slate-400 hover:text-white transition flex items-center gap-1.5 cursor-pointer" data-dtab="insights" onclick="switchDesignTab('insights')">
                  <span class="text-slate-500 text-[10px]">03</span> Insights
                </button>
                <button class="relative pb-2 font-medium text-slate-400 hover:text-white transition flex items-center gap-1.5 cursor-pointer" data-dtab="studio" onclick="switchDesignTab('studio')">
                  <span class="text-slate-500 text-[10px]">04</span> Studio
                </button>
              </div>

              <!-- Header Action Icons -->
              <div class="flex items-center gap-1 text-slate-400 pl-1 shrink-0">'''
))

# 16. Studio Tab 4: Filter sliders grid
replacements.append((
    '''                  <!-- Live Filters Bar -->
                  <div id="dStudioFiltersBar" class="w-full pt-3 border-t border-edge/60 mt-3 grid grid-cols-3 sm:grid-cols-4 gap-3 text-[11px] font-mono text-slate-400">''',
    '''                  <!-- Live Filters Bar -->
                  <div id="dStudioFiltersBar" class="w-full pt-3 border-t border-edge/60 mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-[11px] font-mono text-slate-400">'''
))

# 17. Settings Modal bottom buttons
replacements.append((
    '''      <div class="flex gap-2 mt-5 pt-3 border-t border-edge">
        <button class="pillbtn" onclick="checkVps()">⟳ CHECK VPS</button>
        <button class="pillbtn !text-red-300 !border-red-500/40 hover:!bg-red-500/20" onclick="clearToken()">CLEAR SAVED TOKEN</button>
        <button class="pillbtn ml-auto" onclick="closeSettings()">CLOSE</button>
      </div>''',
    '''      <div class="flex flex-wrap gap-2 mt-5 pt-3 border-t border-edge items-center justify-between">
        <button class="pillbtn" onclick="checkVps()">⟳ CHECK VPS</button>
        <button class="pillbtn !text-red-300 !border-red-500/40 hover:!bg-red-500/20" onclick="clearToken()">CLEAR SAVED TOKEN</button>
        <button class="pillbtn ml-auto" onclick="closeSettings()">CLOSE</button>
      </div>'''
))

# Normalize line endings in replacement pairs for exact matching
success = 0
for idx, (target, repl) in enumerate(replacements, 1):
    # Try direct
    if target in content:
        content = content.replace(target, repl, 1)
        success += 1
    else:
        # Try normalizing CRLF to LF
        target_norm = target.replace('\r\n', '\n')
        content_norm = content.replace('\r\n', '\n')
        if target_norm in content_norm:
            # Replace in normalized then restore \r\n if original had \r\n
            content = content_norm.replace(target_norm, repl.replace('\r\n', '\n'), 1).replace('\n', '\r\n')
            success += 1
        else:
            print(f"Warning: Replacement {idx} target not found!")

print(f"Applied {success} of {len(replacements)} replacements.")
path.write_text(content, encoding="utf-8")
