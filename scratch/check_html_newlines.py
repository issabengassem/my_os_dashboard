with open('public/index.html', 'r', encoding='utf-8') as f:
    text = f.read()

# Check if text has double newlines everywhere
lines = text.split('\n')
print(f"Original line count: {len(lines)}")

# Let's see if alternating lines are empty
empty_count = sum(1 for l in lines if l.strip() == '')
print(f"Empty line count: {empty_count}")

# If we remove the spurious alternating empty lines introduced by text-mode CRLF:
# In python on Windows, if a string with '\r\n' is written in 'w' mode, '\r\n' becomes '\r\r\n'.
# When read back with open(..., 'r'), '\r\r\n' becomes two newlines: '\r' -> '\n', and '\n' -> '\n'!
# Let's check raw bytes:
with open('public/index.html', 'rb') as f:
    raw = f.read()

print("Raw has b'\\r\\r\\n':", b'\r\r\n' in raw)
print("Sample raw snippet:", raw[1000:1100])

