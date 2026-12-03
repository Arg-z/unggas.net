# Membuat favicon unggas.net (v7) dari gambar merek brand/rooster.png (tinta hitam di atas latar putih).
# Latar putih dijadikan transparan sehingga hanya tinta ayam yang tampil, tanpa ubin/bingkai.
# Ikon iOS (apple-touch-icon) diberi latar polos warna kertas karena iOS menggambar transparansi sebagai hitam.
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


def compose(mask, size, margin, background=None):
    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    if background:
        ImageDraw.Draw(canvas).rectangle((0, 0, size, size), fill=background)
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
        ("favicon-v7-32.png", 32, 0.04, None),
        ("favicon-v7-192.png", 192, 0.06, None),
        ("favicon-v7-512.png", 512, 0.06, None),
        ("apple-touch-icon-v7.png", 180, 0.10, PAPER),  # iOS: latar kertas penuh, tanpa bingkai
    ]
    for name, size, margin, background in outputs:
        compose(mask, size, margin, background).save(os.path.join(out, name), optimize=True)
        print("tulis", name)


main()
