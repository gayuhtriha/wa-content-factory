#!/usr/bin/env python3
"""Siapkan gambar uji odiff:
- mod_shift.png : TheFake slide_02, satu wilayah horizontal digeser 6px ke bawah
                  (mensimulasikan satu bubble bergeser tempat).
- mod_local.png : TheFake slide_02, satu petak 200x60 dikurangi kecerahannya 8%
                  (perubahan lokal halus).
- dry2_resaved.png : dry slide-2 disimpan ulang sebagai JPEG q80 lalu ke PNG
                  (lantai derau kompresi murni, tanpa perubahan isi).
- dry1_resized.png : dry slide-1 diskalakan ke 1215x2160 (ukuran TheFake)
                  agar bisa dibandingkan (odiff butuh ukuran sama).
"""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
OUT = Path(__file__).parent

tf2 = Image.open(ROOT / "output/thefake/KAS-001/slide_02.png").convert("RGB")
mod = tf2.copy()
region = mod.crop((0, 700, mod.width, 1000))
mod.paste(region, (0, 706))
mod.save(OUT / "mod_shift.png")

loc = tf2.copy()
px = loc.load()
for y in range(900, 960):
    for x in range(500, 700):
        r, g, b = px[x, y]
        px[x, y] = (int(r * 0.92), int(g * 0.92), int(b * 0.92))
loc.save(OUT / "mod_local.png")

dry2 = Image.open(ROOT / "output/KAS-001_Part1/tiktok/slide-2.jpg").convert("RGB")
dry2.save(OUT / "dry2_q80.jpg", quality=80)
Image.open(OUT / "dry2_q80.jpg").save(OUT / "dry2_resaved.png")
dry2.save(OUT / "dry2_orig.png")

dry1 = Image.open(ROOT / "output/KAS-001_Part1/tiktok/slide-1.jpg").convert("RGB")
dry1.resize((1215, 2160), Image.LANCZOS).save(OUT / "dry1_resized.png")
print("gambar uji siap di", OUT)
