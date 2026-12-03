# Membuat favicon unggas.net (v8) dari gambar merek brand/rooster.png (tinta hitam di atas latar putih).
# Latar putih dijadikan transparan sehingga hanya tinta ayam yang tampil, tanpa ubin/bingkai.
# - Ukuran 16/32 px: garis dipertebal (mask di-dilasi) agar bentuk ayam tetap terbaca di ukuran tab browser.
# - Ukuran >= 48 px, .ico, dan apple-touch-icon: bentuk asli.
# - Varian "dark": tinta warna kertas untuk tab bertema gelap (media="(prefers-color-scheme: dark)").
# - Ikon iOS diberi latar polos warna kertas karena iOS menggambar transparansi sebagai hitam.
# Pakai (dari root repo):  python scripts/make-favicon.py brand/rooster.png public
import os
import sys

from PIL import Image, ImageDraw, ImageFilter

INK = (17, 17, 17)
PAPER = (250, 250, 248)


def ink_mask(path):
    gray = Image.open(path).convert("L")
    alpha = gray.point(lambda v: 255 - v)  # putih -> 0, hitam -> 255
    alpha = alpha.point(lambda v: 0 if v < 24 else v)  # buang noise latar
    return alpha.crop(alpha.getbbox())


def bold_mask(mask, kernel, height=256):
    """Mask dengan tinta diperbesar (dilasi) di resolusi menengah, untuk ikon kecil."""
    small = mask.resize((round(mask.width * height / mask.height), height), Image.LANCZOS)
    # MaxFilter pada alpha = dilasi: area tinta (alpha 255) membesar, garis tipis menjadi tebal.
    return small.filter(ImageFilter.MaxFilter(kernel)) if kernel > 1 else small


def compose(mask, size, margin, ink=INK, background=None):
    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    if background:
        ImageDraw.Draw(canvas).rectangle((0, 0, size, size), fill=background)
    inner = size * (1 - 2 * margin)
    scale = min(inner / mask.width, inner / mask.height)
    w, h = max(1, round(mask.width * scale)), max(1, round(mask.height * scale))
    m = mask.resize((w, h), Image.LANCZOS)
    ink_layer = Image.new("RGBA", (w, h), ink + (0,))
    ink_layer.putalpha(m)
    canvas.alpha_composite(ink_layer, ((size - w) // 2, (size - h) // 2))
    return canvas


def save_ico(path, frames):
    """ICO dengan bingkai berbeda per ukuran (Pillow 12 tidak mendukung append_images untuk ICO):
    container ICO standar yang berisi PNG per ukuran — diterima semua browser modern."""
    import io
    import struct

    blobs = []
    for size, im in frames:
        buf = io.BytesIO()
        im.save(buf, format="PNG", optimize=True)
        blobs.append((size, buf.getvalue()))
    with open(path, "wb") as f:
        f.write(struct.pack("<HHH", 0, 1, len(blobs)))
        offset = 6 + 16 * len(blobs)
        for size, data in blobs:
            b = size % 256  # 0 berarti 256 dalam format ICO
            f.write(struct.pack("<BBBBHHII", b, b, 0, 0, 1, 32, len(data), offset))
            offset += len(data)
        for _, data in blobs:
            f.write(data)


def main():
    src, out = sys.argv[1], sys.argv[2]
    os.makedirs(out, exist_ok=True)
    mask = ink_mask(src)
    W, H = mask.size
    # 16 px memakai siluet kepala saja (jengger + kepala + paruh): bentuk penuh tak mungkin terbaca di 16 px.
    head = mask.crop((int(W * 0.38), 0, W, int(H * 0.60)))
    bold32 = bold_mask(mask, 7)
    bold16 = bold_mask(head, 7)
    # (nama, ukuran, margin, mask, warna tinta, latar)
    outputs = [
        ("favicon-v8-16.png", 16, 0.03, bold16, INK, None),
        ("favicon-v8-32.png", 32, 0.04, bold32, INK, None),
        ("favicon-v8-48.png", 48, 0.05, mask, INK, None),
        ("favicon-v8-192.png", 192, 0.06, mask, INK, None),
        ("favicon-v8-512.png", 512, 0.06, mask, INK, None),
        ("favicon-v8-dark-32.png", 32, 0.04, bold32, PAPER, None),
        ("favicon-v8-dark-192.png", 192, 0.06, mask, PAPER, None),
        ("favicon-v8.ico", 256, 0.06, mask, INK, None),  # bingkai per ukuran, lihat save_ico
        ("apple-touch-icon-v8.png", 180, 0.10, mask, INK, PAPER),  # iOS: latar kertas penuh
    ]
    for name, size, margin, m, ink, background in outputs:
        image = compose(m, size, margin, ink, background)
        if name.endswith(".ico"):
            # 16 px = siluet kepala, 32 px = bentuk tebal, 48/64 px = bentuk asli; 128/256 = bentuk asli
            save_ico(
                os.path.join(out, name),
                [
                    (16, compose(bold16, 16, 0.03, ink, None)),
                    (32, compose(bold32, 32, 0.04, ink, None)),
                    (48, compose(mask, 48, 0.05, ink, None)),
                    (64, compose(mask, 64, 0.05, ink, None)),
                ],
            )
        else:
            image.save(os.path.join(out, name), optimize=True)
        print("tulis", name)


main()
