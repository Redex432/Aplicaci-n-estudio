"""Genera los iconos PNG píxel de Estudio Quest sin dependencias externas."""

import struct
import zlib

PALETTE = {
    '.': None,
    'O': (26, 28, 44, 255),
    'B': (41, 173, 255, 255),
    'D': (29, 105, 205, 255),
    'W': (244, 244, 244, 255),
    'Y': (255, 236, 39, 255),
    'G': (0, 228, 54, 255),
}

SPRITE = """
................
................
..OO........OO..
.OWWWO....OWWWO.
OWYYYYOOOYYYYWO.
OWYYYYYYYYYYYYO.
OWWWWWWWWWWWWWO.
OWWWWWWWWWWWWWO.
OWYYYYYYYYYYYYO.
OWYYYYYYYYYYYYO.
OWWWWWWWWWWWWWO.
OWWWWWWWWWWWWWO.
.OWWWWWWWWWWWO..
..OOOOOOOOOOOO..
................
................
""".strip('\n').split('\n')

BG = (26, 28, 44, 255)


def scale_grid(sprites, factor, maskable=False):
    size = 16 * factor
    margin = factor if maskable else 0
    canvas = [[BG for _ in range(size)] for _ in range(size)]
    for gy, row in enumerate(sprites):
        for gx, ch in enumerate(row):
            color = PALETTE[ch]
            if color is None:
                continue
            for dy in range(factor):
                for dx in range(factor):
                    x = margin + gx * factor + dx
                    y = margin + gy * factor + dy
                    if 0 <= x < size and 0 <= y < size:
                        canvas[y][x] = color
    return canvas


def write_png(path, canvas):
    height = len(canvas)
    width = len(canvas[0])
    raw = b''.join(
        b'\x00' + b''.join(struct.pack('4B', *px) for px in row)
        for row in canvas
    )

    def chunk(tag, data):
        payload = tag + data
        return struct.pack('>I', len(data)) + payload + struct.pack('>I', zlib.crc32(payload))

    png = b'\x89PNG\r\n\x1a\n'
    png += chunk(b'IHDR', struct.pack('>IIBBBBB', width, height, 8, 6, 0, 0, 0))
    png += chunk(b'IDAT', zlib.compress(raw, 9))
    png += chunk(b'IEND', b'')
    with open(path, 'wb') as fh:
        fh.write(png)


write_png('icons/icon-192.png', scale_grid(SPRITE, 12))
write_png('icons/icon-512.png', scale_grid(SPRITE, 32))
write_png('icons/icon-maskable-512.png', scale_grid(SPRITE, 24, maskable=True))
print('iconos generados')
