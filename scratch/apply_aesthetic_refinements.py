with open('public/index.html', 'r', encoding='utf-8', newline='') as f:
    content = f.read()

# 1. Update Sidebar Brandmark
old_brand = '''      <div class="p-4 flex items-center justify-between">
        <div class="flex items-center gap-2.5">
          <div
            class="w-9 h-9 rounded-lg bg-gradient-to-br from-violet-600 via-indigo-500 to-amber-500 grid place-items-center text-lg shadow-[0_0_15px_rgba(99,102,241,0.35)]">
            ⚡
          </div>
          <div>
            <p class="text-[13px] font-bold text-white leading-none">Agentic OS</p>
            <p class="text-[10px] tracking-[.25em] text-slate-500 font-mono mt-1">JARVIS · HUB</p>
          </div>
        </div>
        <div class="flex items-center gap-1">'''

new_brand = '''      <div class="p-4 flex items-center justify-between">
        <div class="flex items-center gap-3">
          <div
            class="w-9 h-9 rounded-xl bg-gradient-to-b from-[#1e252c] to-[#0d1115] border border-white/10 grid place-items-center text-base shadow-[0_4px_16px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.15)] text-amber-400">
            ⚡
          </div>
          <div>
            <p class="text-sm font-bold text-white tracking-tight leading-none">Agentic OS</p>
            <p class="text-[10px] tracking-widest text-slate-400 font-mono mt-1">MISSION CONTROL</p>
          </div>
        </div>
        <div class="flex items-center gap-1">'''

if old_brand in content:
    content = content.replace(old_brand, new_brand, 1)
    print("1. Sidebar brandmark replaced")
else:
    print("WARNING: Sidebar brandmark target not found")

# 2. Update Sidebar User Chip
old_user = '''      <div class="mt-auto p-4 space-y-3">
        <div class="flex items-center gap-2.5 card p-2.5">
          <div
            class="w-8 h-8 rounded-full bg-gradient-to-br from-stone-400 to-stone-600 grid place-items-center text-xs font-bold text-black">
            I</div>
          <div>
            <p class="text-xs font-bold text-white leading-none">ISSA</p>
            <p class="text-[10px] font-mono text-slate-500 mt-0.5">LOCAL</p>
          </div>
        </div>
      </div>'''

new_user = '''      <div class="mt-auto p-4 space-y-3">
        <div class="flex items-center gap-3 card p-3 border border-white/10">
          <div
            class="w-8 h-8 rounded-full bg-gradient-to-b from-amber-400/20 to-amber-600/10 border border-amber-500/40 grid place-items-center text-xs font-mono font-bold text-amber-300 shadow-sm">
            I</div>
          <div class="min-w-0 flex-1">
            <p class="text-xs font-semibold text-white leading-none truncate">ISSA</p>
            <p class="text-[10px] font-mono text-emerald-400 mt-1 flex items-center gap-1.5">
              <span class="w-1.5 h-1.5 rounded-full bg-emerald-400 inline-block animate-pulse"></span>
              <span>Local Host</span>
            </p>
          </div>
        </div>
      </div>'''

if old_user in content:
    content = content.replace(old_user, new_user, 1)
    print("2. Sidebar user chip replaced")
else:
    print("WARNING: Sidebar user chip target not found")

# 3. Update Home Greeting & Telemetry Header
old_home_head = '''          <div class="tab-sticky-header flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 class="text-xl sm:text-2xl font-extrabold text-white tracking-tight flex flex-wrap items-center">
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
            <div class="flex gap-1 text-[10px] font-mono flex-wrap" id="rangeBtns">
              <button class="pillbtn" data-range="1" onclick="setRange(1)">TODAY</button><button class="pillbtn"
                data-range="7" onclick="setRange(7)">7 DAYS</button><button
                class="pillbtn on !bg-white !text-black !border-white" data-range="28" onclick="setRange(28)">28
                DAYS</button>
            </div>
          </div>'''

new_home_head = '''          <div class="tab-sticky-header flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 class="text-xl sm:text-2xl font-extrabold text-white tracking-tight flex flex-wrap items-center gap-2">
                <span id="greet">Good evening, ISSA.</span>
                <span class="text-slate-400 font-normal text-lg">Today at a glance</span>
                <span id="scorePill"
                  class="ml-1 align-middle text-[10px] font-mono px-2 py-0.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 text-emerald-300">Operational</span>
              </h1>
              <p class="text-xs font-mono text-slate-400 mt-1 flex items-center gap-2 flex-wrap">
                <span class="w-1.5 h-1.5 rounded-full bg-emerald-400 inline-block animate-pulse"></span>
                <span class="text-slate-300">Local Windows &amp; Hermes VPS</span>
                <span class="text-slate-600">·</span>
                <span id="sessCount" class="text-slate-400">…</span>
              </p>
            </div>
            <div class="flex gap-1 text-[10px] font-mono flex-wrap p-1 rounded-lg bg-black/40 border border-white/5" id="rangeBtns">
              <button class="pillbtn" data-range="1" onclick="setRange(1)">TODAY</button><button class="pillbtn"
                data-range="7" onclick="setRange(7)">7 DAYS</button><button
                class="pillbtn on !bg-white !text-black !border-white" data-range="28" onclick="setRange(28)">28
                DAYS</button>
            </div>
          </div>'''

if old_home_head in content:
    content = content.replace(old_home_head, new_home_head, 1)
    print("3. Home greeting header replaced")
else:
    print("WARNING: Home greeting header target not found")

# 4. Update Home Stat Cards
old_home_stats = '''          <div class="grid sm:grid-cols-3 gap-4 mt-4">
            <div class="statcard bg-gradient-to-br from-[#2a1608] to-[#120b06]">
              <p class="text-[10px] font-mono tracking-widest text-orange-300/70">⚡ VPS CHATS <span
                  class="float-right text-slate-600">LIVE</span></p>
              <p id="statVps" class="text-4xl font-extrabold text-orange-300 mt-1">…</p>
              <p class="text-[11px] text-slate-500">answered via SSH · live</p>
              <svg id="spark1" viewBox="0 0 200 36" class="absolute bottom-2 left-0 w-full h-9 opacity-80"></svg>
            </div>
            <div class="statcard bg-gradient-to-br from-[#0a241c] to-[#07110d]">
              <p class="text-[10px] font-mono tracking-widest text-emerald-300/70">✓ RUNS DONE <span
                  class="float-right text-slate-600">LIVE</span></p>
              <p id="statDoneH" class="text-4xl font-extrabold text-emerald-300 mt-1">…</p>
              <p class="text-[11px] text-slate-500">successful runs · runs.log</p>
              <svg id="spark2" viewBox="0 0 200 36" class="absolute bottom-2 left-0 w-full h-9 opacity-80"></svg>
            </div>
            <div class="statcard bg-gradient-to-br from-[#1a1530] to-[#0c0a18]">
              <p class="text-[10px] font-mono tracking-widest text-violet-300/70">↗ ACTIVITY</p>
              <p id="statAct" class="text-4xl font-extrabold text-violet-200 mt-1">…</p>
              <p class="text-[11px] text-slate-500">log lines · runs.log</p>
              <svg id="spark3" viewBox="0 0 200 36" class="absolute bottom-2 left-0 w-full h-9 opacity-80"></svg>
            </div>
          </div>'''

new_home_stats = '''          <div class="grid sm:grid-cols-3 gap-4 mt-4">
            <div class="statcard relative overflow-hidden group">
              <div class="flex items-center justify-between">
                <span class="text-xs font-medium text-amber-200/80">VPS sessions</span>
                <span class="text-[10px] font-mono text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-full flex items-center gap-1.5"><span class="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>LIVE</span>
              </div>
              <p id="statVps" class="text-3xl sm:text-4xl font-extrabold text-white font-mono mt-2 tracking-tight">…</p>
              <p class="text-xs text-slate-400 mt-1">Answered via SSH</p>
              <svg id="spark1" viewBox="0 0 200 36" class="absolute bottom-2 left-0 w-full h-9 opacity-80 pointer-events-none"></svg>
            </div>
            <div class="statcard relative overflow-hidden group">
              <div class="flex items-center justify-between">
                <span class="text-xs font-medium text-emerald-300/80">Completed runs</span>
                <span class="text-[10px] font-mono text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-full flex items-center gap-1.5"><span class="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>LIVE</span>
              </div>
              <p id="statDoneH" class="text-3xl sm:text-4xl font-extrabold text-emerald-300 font-mono mt-2 tracking-tight">…</p>
              <p class="text-xs text-slate-400 mt-1">Successful pipeline runs</p>
              <svg id="spark2" viewBox="0 0 200 36" class="absolute bottom-2 left-0 w-full h-9 opacity-80 pointer-events-none"></svg>
            </div>
            <div class="statcard relative overflow-hidden group">
              <div class="flex items-center justify-between">
                <span class="text-xs font-medium text-violet-300/80">Activity log</span>
                <span class="text-[10px] font-mono text-slate-400">runs.log</span>
              </div>
              <p id="statAct" class="text-3xl sm:text-4xl font-extrabold text-violet-200 font-mono mt-2 tracking-tight">…</p>
              <p class="text-xs text-slate-400 mt-1">Executed log events</p>
              <svg id="spark3" viewBox="0 0 200 36" class="absolute bottom-2 left-0 w-full h-9 opacity-80 pointer-events-none"></svg>
            </div>
          </div>'''

if old_home_stats in content:
    content = content.replace(old_home_stats, new_home_stats, 1)
    print("4. Home stat cards replaced")
else:
    print("WARNING: Home stat cards target not found")

# 5. Update Workflows Top Metrics
old_wf_stats = '''          <div class="grid grid-cols-2 gap-4 mt-4">
            <div class="statcard bg-gradient-to-br from-[#0a241c] to-[#07110d]">
              <p class="text-[10px] font-mono tracking-widest text-emerald-300/70">Active</p>
              <p id="wfActive" class="text-3xl font-extrabold text-emerald-300 mt-1">0</p>
              <p class="text-[11px] text-slate-500">active workflows</p>
            </div>
            <div class="statcard bg-gradient-to-br from-[#1a1530] to-[#0c0a18]">
              <p class="text-[10px] font-mono tracking-widest text-gold/70">Inactive</p>
              <p id="wfInactive" class="text-3xl font-extrabold text-gold mt-1">0</p>
              <p class="text-[11px] text-slate-500">inactive workflows</p>
            </div>
          </div>
          <div class="grid grid-cols-2 gap-3 sm:gap-4 mt-3 sm:mt-4">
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

new_wf_stats = '''          <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-4">
            <div class="statcard p-4">
              <p class="text-xs font-medium text-emerald-300/90">Active workflows</p>
              <p id="wfActive" class="text-3xl font-extrabold text-emerald-300 font-mono mt-1.5">0</p>
              <p class="text-[11px] text-slate-500 mt-0.5">Automated pipelines</p>
            </div>
            <div class="statcard p-4">
              <p class="text-xs font-medium text-amber-300/90">Inactive workflows</p>
              <p id="wfInactive" class="text-3xl font-extrabold text-amber-300 font-mono mt-1.5">0</p>
              <p class="text-[11px] text-slate-500 mt-0.5">Paused or standby</p>
            </div>
            <div class="statcard p-4">
              <p class="text-xs font-medium text-slate-300">Total workflows</p>
              <p id="wfTotal" class="text-3xl font-extrabold text-white font-mono mt-1.5">0</p>
              <p class="text-[11px] text-slate-500 mt-0.5">In n8n instance</p>
            </div>
            <div class="statcard p-4">
              <p class="text-xs font-medium text-rose-300/90">Execution error rate</p>
              <p id="wfErrorRate" class="text-3xl font-extrabold text-rose-300 font-mono mt-1.5">0%</p>
              <p class="text-[11px] text-slate-500 mt-0.5">Recent executions</p>
            </div>
          </div>'''

if old_wf_stats in content:
    content = content.replace(old_wf_stats, new_wf_stats, 1)
    print("5. Workflows stat cards replaced")
else:
    print("WARNING: Workflows stat cards target not found")

with open('public/index.html', 'w', encoding='utf-8', newline='') as f:
    f.write(content)
print("Finished applying aesthetic refinements!")

