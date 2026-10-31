from pathlib import Path

path = Path("public/index.html")
content = path.read_text(encoding="utf-8")

fixes = [
    (
        '<div class="card !bg-[#0a1110] p-5 w-full max-w-md shadow-2xl rounded-xl border border-edge">',
        '<div class="card !bg-[#0a1110] p-4 sm:p-5 w-full max-w-[calc(100vw-32px)] sm:max-w-md shadow-2xl rounded-xl border border-edge">'
    ),
    (
        '<div class="card !bg-[#0a1110] p-5 w-full max-w-2xl">',
        '<div class="card !bg-[#0a1110] p-4 sm:p-5 w-full max-w-[calc(100vw-32px)] sm:max-w-2xl">'
    ),
    (
        '<div class="w-full max-w-sm rounded-xl p-5"',
        '<div class="w-full max-w-[calc(100vw-32px)] sm:max-w-sm rounded-xl p-4 sm:p-5"'
    ),
    (
        '<div class="card !bg-[#0c1212] border border-edge p-6 w-full max-w-3xl max-h-[85vh] flex flex-col shadow-2xl">',
        '<div class="card !bg-[#0c1212] border border-edge p-4 sm:p-6 w-full max-w-[calc(100vw-32px)] sm:max-w-3xl max-h-[85vh] flex flex-col shadow-2xl">'
    ),
    (
        '<span id="skillDocsPath" class="text-[10px] font-mono text-slate-500 truncate max-w-md"></span>',
        '<span id="skillDocsPath" class="text-[10px] font-mono text-slate-500 truncate max-w-[180px] sm:max-w-md"></span>'
    ),
    (
        '<div class="card !bg-[#0a1110] border border-edge p-6 w-full max-w-2xl shadow-2xl rounded-xl">',
        '<div class="card !bg-[#0a1110] border border-edge p-4 sm:p-6 w-full max-w-[calc(100vw-32px)] sm:max-w-2xl shadow-2xl rounded-xl">'
    ),
    (
        '<div class="card !bg-[#0c1312] border border-gold/40 p-6 w-full max-w-lg shadow-2xl rounded-xl">',
        '<div class="card !bg-[#0c1312] border border-gold/40 p-4 sm:p-6 w-full max-w-[calc(100vw-32px)] sm:max-w-lg shadow-2xl rounded-xl">'
    ),
    (
        '<div class="card w-full max-w-lg p-5 border-edge space-y-4 bg-[#0d1214]">',
        '<div class="card w-full max-w-[calc(100vw-32px)] sm:max-w-lg p-4 sm:p-5 border-edge space-y-4 bg-[#0d1214]">'
    ),
    (
        '<div class="card w-full max-w-md p-5 border-edge space-y-4 bg-[#0d1214]">',
        '<div class="card w-full max-w-[calc(100vw-32px)] sm:max-w-md p-4 sm:p-5 border-edge space-y-4 bg-[#0d1214]">'
    )
]

applied = 0
for target, repl in fixes:
    if target in content:
        content = content.replace(target, repl, 1)
        applied += 1
    else:
        # try newline normalization
        t_norm = target.replace('\r\n', '\n')
        c_norm = content.replace('\r\n', '\n')
        if t_norm in c_norm:
            content = c_norm.replace(t_norm, repl.replace('\r\n', '\n'), 1).replace('\n', '\r\n')
            applied += 1
        else:
            print("Could not find:", target[:40])

print(f"Applied {applied} of {len(fixes)} modal width fixes.")
path.write_text(content, encoding="utf-8")
