import struct
import zlib

# Create a 16x16 RGBA PNG in pure python
def create_png_rgba(width, height, get_pixel):
    raw_bytes = bytearray()
    for y in range(height):
        raw_bytes.append(0)  # filter type 0
        for x in range(width):
            raw_bytes.extend(get_pixel(x, y))
    
    def chunk(tag, data):
        c = tag.encode('ascii') + data
        return struct.pack('>I', len(data)) + c + struct.pack('>I', zlib.crc32(c) & 0xffffffff)

    header = b'\x89PNG\r\n\x1a\n'
    ihdr = chunk('IHDR', struct.pack('>IIBBBBB', width, height, 8, 6, 0, 0, 0))
    idat = chunk('IDAT', zlib.compress(bytes(raw_bytes)))
    iend = chunk('IEND', b'')
    return header + ihdr + idat + iend

# Gold icon on dark background
def pixel(x, y):
    # circular or square with rounded corner
    if (x == 0 or x == 15) and (y == 0 or y == 15):
        return (0, 0, 0, 0)
    # lightning shape
    if (x >= 7 and x <= 9 and y >= 2 and y <= 6) or (x >= 5 and x <= 11 and y >= 7 and y <= 9) or (x >= 6 and x <= 8 and y >= 10 and y <= 13):
        return (255, 204, 0, 255)  # gold
    return (13, 17, 23, 255)  # dark slate

png_data = create_png_rgba(16, 16, pixel)

# Wrap into ICO format
# ICONDIR (6 bytes): reserved=0, type=1 (icon), count=1
icondir = struct.pack('<HHH', 0, 1, 1)
# ICONDIRENTRY (16 bytes):
# width(1), height(1), colorCount(1), reserved(1), planes(2), bitCount(2), bytesInRes(4), imageOffset(4)
entry = struct.pack('<BBBBHHII', 16, 16, 0, 0, 1, 32, len(png_data), 6 + 16)

with open('public/favicon.ico', 'wb') as f:
    f.write(icondir + entry + png_data)

print(f"Generated public/favicon.ico ({len(png_data) + 22} bytes)")

