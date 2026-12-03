# Membuat favicon unggas.net (v6) dari gambar merek brand/rooster.png (tinta hitam di atas latar putih).
# Latar putih dijadikan transparan, lalu tinta hitam diletakkan di atas ubin kertas #fafaf8 berbingkai
# tinta #111 supaya tetap terlihat di tab browser bertema gelap dan konsisten dengan tema situs.
# Pakai (dari root repo):  python scripts/make-favicon.py brand/rooster.png public
import os
import sys

from PIL import Image, ImageDraw

INK = (17, 17, 17)
PAPER = (250, 250, 248)


def ink_mask(path):
    gray = Image.open(path).convert("L")
    alpha = gray.point(lambda v: 255 - v)  # putih -> 0, hitam -> 255
    alpha = alpha.point(lambda v: 0 if v < 24 else v)  # buang noise latar
    return alpha.crop(alpha.getbbox())


def compose(mask, size, margin, rounded):
    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(canvas)
    if rounded:
        border = max(1, round(size * 0.03))
        radius = round(size * 0.20)
        draw.rounded_rectangle((0, 0, size - 1, size - 1), radius=radius, fill=INK)
        draw.rounded_rectangle((border, border, size - 1 - border, size - 1 - border), radius=radius - border, fill=PAPER)
    else:
        draw.rectangle((0, 0, size, size), fill=PAPER)
    inner = size * (1 - 2 * margin)
    scale = min(inner / mask.width, inner / mask.height)
    w, h = max(1, round(mask.width * scale)), max(1, round(mask.height * scale))
    # Mask asli besar (ribuan px) diskala langsung ke ukuran target dengan LANCZOS: tepi tetap halus.
    m = mask.resize((w, h), Image.LANCZOS)
    ink = Image.new("RGBA", (w, h), INK + (0,))
    ink.putalpha(m)
    canvas.alpha_composite(ink, ((size - w) // 2, (size - h) // 2))
    return canvas


def main():
    src, out = sys.argv[1], sys.argv[2]
    os.makedirs(out, exist_ok=True)
    mask = ink_mask(src)
    outputs = [
        ("favicon-v6-32.png", 32, 0.05, True),
        ("favicon-v6-192.png", 192, 0.09, True),
        ("favicon-v6-512.png", 512, 0.09, True),
        ("apple-touch-icon-v6.png", 180, 0.11, False),  # iOS: ubin penuh, sudut dibulatkan sistem
    ]
    for name, size, margin, rounded in outputs:
        compose(mask, size, margin, rounded).save(os.path.join(out, name), optimize=True)
        print("tulis", name)


main()
