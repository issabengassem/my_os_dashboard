with open('public/polish.css', 'r', encoding='utf-8') as f:
    text = f.read()

# Add whitespace: nowrap to .pillbtn
text = text.replace(
    "display: inline-flex !important;\n  align-items: center !important;\n  justify-content: center !important;\n  gap: 0.4rem !important;",
    "display: inline-flex !important;\n  align-items: center !important;\n  justify-content: center !important;\n  gap: 0.4rem !important;\n  white-space: nowrap !important;"
)

# Add #chatInput reset rule right before Chat Interface section
chat_reset = """/* Prevent double border on chatInput */
#chatInput,
#chatInput:focus {
  background: transparent !important;
  border: none !important;
  box-shadow: none !important;
  outline: none !important;
}
"""

if "/* --------------------------------------------------------------------------\n   CHAT INTERFACE" in text:
    text = text.replace(
        "/* --------------------------------------------------------------------------\n   CHAT INTERFACE",
        chat_reset + "\n/* --------------------------------------------------------------------------\n   CHAT INTERFACE"
    )

with open('public/polish.css', 'w', encoding='utf-8') as f:
    f.write(text)

print("Updated polish.css with chatInput reset and nowrap!")

