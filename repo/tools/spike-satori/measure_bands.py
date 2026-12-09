#!/usr/bin/env python3
"""Ukur tinggi bubble dari render proyek via kolom tepi.

Metode: pindai kolom x=28 (tepi kiri, bubble masuk) dan x=W-28 (tepi kanan,
bubble keluar) pada skala 1080. Baris dihitung 'bubble' bila piksel kolom
cukup dekat (jarak RGB < 14) ke warna bubble sisi itu. Wallpaper doodle
mengganggu deteksi warna area-penuh, tetapi di kolom tepi sinyalnya bersih.
Pita = baris bersebelahan (celah <=6 digabung); pita < 50px (skala 1920)
dibuang. Zona chat: y 196..1788 pada 1080x1920, diskalakan proporsional.
"""
import json
import math
import sys
from PIL import Image

BUBBLE_IN = (32, 44, 51)
BUBBLE_OUT = (0, 92, 75)
TOL = 14.0


def bands(path):
    im = Image.open(path).convert("RGB")
    w, h = im.size
    sx = w / 1080.0
    sy = h / 1920.0
    xl = int(28 * sx)
    xr = w - 1 - int(28 * sx)
    y0 = int(196 * sy)
    y1 = int(1788 * sy)
    hits = []  # (y, side)
    for y in range(y0, y1):
        l = math.dist(im.getpixel((xl, y))[:3], BUBBLE_IN) < TOL
        r = math.dist(im.getpixel((xr, y))[:3], BUBBLE_OUT) < TOL
        if l or r:
            hits.append((y, "L" if l else "R"))
    out = []
    for y, side in hits:
        if out and y - out[-1][1] <= 6:
            out[-1][1] = y
            out[-1][2].append(side)
        else:
            out.append([y, y, [side]])
    min_h = 50 * sy
    res = []
    for a, b, sides in out:
        if b - a + 1 >= min_h:
            side = "in" if sides.count("L") >= sides.count("R") else "out"
            res.append((a, b, b - a + 1, side))
    return res


if __name__ == "__main__":
    allres = {}
    for path in sys.argv[1:]:
        b = bands(path)
        allres[path] = b
        print(path)
        for a, bb, hh, side in b:
            print(f"  y {a:5d}..{bb:5d}  h={hh:4d}  {side}")
        print(f"  total pita: {len(b)}")
    print("JSON:" + json.dumps(allres))
