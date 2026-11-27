with open('scratch/apply_terminal_chips_fixes.py', 'r', encoding='utf-8') as f:
    text = f.read()

text = text.replace('print("3. Updated termChipsLocal (Hermes after Gemini CLI, ⌨️ Codex icon)")', 'print("3. Updated termChipsLocal (Hermes after Gemini CLI, Codex icon)")')

with open('scratch/apply_terminal_chips_fixes.py', 'w', encoding='utf-8') as f:
    f.write(text)

