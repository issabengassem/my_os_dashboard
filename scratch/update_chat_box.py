with open('public/index.html', 'r', encoding='utf-8') as f:
    text = f.read()

crlf = '\r\n' in text
nl = '\r\n' if crlf else '\n'

old_box = """                  <div class="flex items-center gap-2 bg-[#0b1211ee] border border-edge rounded-xl px-3 py-2.5">
                    <input id="chatInput" placeholder="Message Hermes… (type /sync to update brain)"
                      class="flex-1 bg-transparent outline-none text-sm placeholder:text-slate-600" />
                    <button id="sendBtn" onclick="sendChat()"
                      class="w-8 h-8 rounded-full bg-gold text-black font-bold hover:brightness-110 disabled:opacity-40"
                      title="Send">↑</button>
                  </div>"""

new_box = """                  <div class="flex items-center gap-2.5 bg-[#0f1418]/90 backdrop-blur-md border border-white/10 rounded-2xl px-4 py-2.5 shadow-[0_8px_32px_rgba(0,0,0,0.6)] focus-within:border-amber-400/50 focus-within:ring-2 focus-within:ring-amber-400/10 transition">
                    <input id="chatInput" placeholder="Message Hermes… (type /sync to update brain)"
                      class="flex-1 bg-transparent outline-none text-sm placeholder:text-slate-500 text-white" />
                    <button id="sendBtn" onclick="sendChat()"
                      class="w-8 h-8 rounded-xl bg-gradient-to-b from-amber-400 to-amber-500 text-black font-extrabold flex items-center justify-center hover:brightness-110 active:scale-95 disabled:opacity-30 shadow-md transition"
                      title="Send">↑</button>
                  </div>"""

target = old_box.replace('\n', nl)
replacement = new_box.replace('\n', nl)

if target in text:
    text = text.replace(target, replacement, 1)
    with open('public/index.html', 'w', encoding='utf-8') as f:
        f.write(text)
    print("SUCCESS: Chat composer updated!")
else:
    print("FAILED: Chat composer target not found")

