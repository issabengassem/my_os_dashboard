with open('public/index.html', 'rb') as f:
    content = f.read()

# 1. Add id="homeBrainSyncBtn"
t1 = b'<button onclick="event.stopPropagation(); rebuildSecondBrainAction(this)"'
r1 = b'<button id="homeBrainSyncBtn" onclick="event.stopPropagation(); rebuildSecondBrainAction(this)"'
if t1 in content:
    content = content.replace(t1, r1, 1)
    print("Replaced homeBrainSyncBtn")
else:
    print("t1 not found")

# 2. Add wSlopCountText
t2 = b'''                    <!-- Linter & Humanity Score Cards -->
                    <div class="grid grid-cols-2 gap-2">
                      <div class="p-2.5 rounded-lg bg-black/50 border border-amber-500/20">
                        <span class="text-[9px] font-mono text-slate-500 uppercase tracking-wider block">Official Linter
                          Score</span>'''

r2 = b'''                    <!-- Linter & Humanity Score Cards -->
                    <div class="grid grid-cols-2 gap-2">
                      <div class="p-2.5 rounded-lg bg-black/50 border border-amber-500/20">
                        <div class="flex items-center justify-between">
                          <span class="text-[9px] font-mono text-slate-500 uppercase tracking-wider block">Official Linter Score</span>
                          <span id="wSlopCountText" class="text-[10px] font-mono text-amber-400 font-semibold px-1.5 py-0.5 rounded bg-amber-500/10 border border-amber-500/20">0 detected</span>
                        </div>'''

# normalize CRLF
content_str = content.decode('utf-8')
t2_str = '''                    <!-- Linter & Humanity Score Cards -->
                    <div class="grid grid-cols-2 gap-2">
                      <div class="p-2.5 rounded-lg bg-black/50 border border-amber-500/20">
                        <span class="text-[9px] font-mono text-slate-500 uppercase tracking-wider block">Official Linter
                          Score</span>'''

r2_str = '''                    <!-- Linter & Humanity Score Cards -->
                    <div class="grid grid-cols-2 gap-2">
                      <div class="p-2.5 rounded-lg bg-black/50 border border-amber-500/20">
                        <div class="flex items-center justify-between">
                          <span class="text-[9px] font-mono text-slate-500 uppercase tracking-wider block">Official Linter Score</span>
                          <span id="wSlopCountText" class="text-[10px] font-mono text-amber-400 font-semibold px-1.5 py-0.5 rounded bg-amber-500/10 border border-amber-500/20">0 detected</span>
                        </div>'''

# replace using normalized line endings
crlf = '\r\n' in content_str
nl = '\r\n' if crlf else '\n'

t2_norm = nl.join(t2_str.splitlines())
r2_norm = nl.join(r2_str.splitlines())

if t2_norm in content_str:
    content_str = content_str.replace(t2_norm, r2_norm, 1)
    print("Replaced wSlopCountText")
else:
    print("t2 not found")

with open('public/index.html', 'w', encoding='utf-8') as f:
    f.write(content_str)

print("Saved public/index.html")

