#!/usr/bin/env python3
"""Analisis akhir uji Satori: gabungkan layout PIL + pita JPG + Satori.

Prediksi Satori (skala 1080) = tinggi bubble Satori (tanpa jam)
  + 34 bila jam turun baris (aturan dry_render, dihitung via PIL).
Acuan: (1) rumus kode dry_render (formula_bh), (2) piksel JPG (band_h).
"""
import json
import statistics as st
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from measure_bands import bands as measure_bands

HERE = Path(__file__).parent
ROOT = Path(__file__).resolve().parents[2]
rows = json.loads((HERE / "analysis_input.json").read_text())
sat = json.loads((HERE / "satori_results.json").read_text())

for r in rows:
    if r["id"] in sat:
        r["satori_h"] = sat[r["id"]]["h1080"]
        r["pred"] = r["satori_h"] + (0 if r.get("ts_inline") else 34)

txt = [r for r in rows if "pred" in r and "band_h" in r]
print(f"pesan teks terbanding: {len(txt)}")

# --- kesepakatan jumlah baris ---
def satori_lines(r):
    base = r["satori_h"] - (104 + 8 if r["has_quote"] else 0)  # kurangi quote ala dry
    return round((base - 28) / 57)

agree = sum(1 for r in txt if satori_lines(r) == r["lines"])
print(f"kesepakatan jumlah baris Satori vs PIL: {agree}/{len(txt)} "
      f"({agree/len(txt)*100:.0f}%)")
for r in txt:
    if satori_lines(r) != r["lines"]:
        print(f"  BEDA BARIS {r['id']}: PIL={r['lines']} Satori={satori_lines(r)} "
              f"chars={r['chars']} quote={r['has_quote']}")

def stats(name, data):
    dev_f = [(r["pred"] - r["bh"]) / r["bh"] * 100 for r in data]
    dev_b = [(r["pred"] - r["band_h"]) / r["band_h"] * 100 for r in data]
    print(f"\n[{name}] n={len(data)}")
    print(f"  dev vs rumus kode : rata2 {st.mean(dev_f):+.1f}%  "
          f"sd {st.pstdev(dev_f):.1f}%  rentang {min(dev_f):+.1f}..{max(dev_f):+.1f}%")
    print(f"  dev vs piksel JPG : rata2 {st.mean(dev_b):+.1f}%  "
          f"sd {st.pstdev(dev_b):.1f}%  rentang {min(dev_b):+.1f}..{max(dev_b):+.1f}%")
    return dev_b

cats = {
    "1 baris": [r for r in txt if r["lines"] == 1 and not r["has_quote"]],
    "2 baris": [r for r in txt if r["lines"] == 2 and not r["has_quote"]],
    "dengan quote": [r for r in txt if r["has_quote"]],
}
for name, data in cats.items():
    if data:
        stats(name, data)
stats("SEMUA", txt)

# --- kalibrasi: faktor median pred->band, residu sesudahnya ---
ratio = [r["band_h"] / r["pred"] for r in txt]
f = st.median(ratio)
resid = [(r["pred"] * f - r["band_h"]) / r["band_h"] * 100 for r in txt]
print(f"\nfaktor kalibrasi median (piksel/prediksi): {f:.3f}")
print(f"residu sesudah kalibrasi: rata2 {st.mean(resid):+.1f}%  "
      f"sd {st.pstdev(resid):.1f}%  maks |dev| {max(abs(x) for x in resid):.1f}%")

# --- tumpukan per slide (slides 2-10) ---
print("\ntumpukan per slide (rentang piksel terukur vs prediksi):")
script = json.loads((ROOT / "samples/KAS-001/script.json").read_text())
by_id = {r["id"]: r for r in rows}
for sl in script["slides"]:
    n = sl["slide_number"]
    if n == 1:
        continue
    bnds = measure_bands(str(ROOT / f"output/KAS-001_Part1/tiktok/slide-{n}.jpg"))
    span = bnds[-1][1] - bnds[0][0] + 1
    pred_sum = 0.0
    for m in sl["messages"]:
        r = by_id[m["id"]]
        pred_sum += r["pred"] if "pred" in r else r["band_h"]  # media: konstanta terukur
    pred_span = pred_sum + (len(bnds) - 1) * 6  # celah antar bubble ala kode
    print(f"  slide {n:2d}: terukur {span:5d}  prediksi {pred_span:7.1f}  "
          f"dev {(pred_span-span)/span*100:+.1f}%")

# --- TheFake: coba deteksi pita pada slide_10 & slide_02 ---
print("\ndeteksi pita TheFake (metode kolom tepi yang sama):")
for s in (2, 10):
    p = ROOT / f"output/thefake/KAS-001/slide_{s:02d}.png"
    b = measure_bands(str(p))
    print(f"  slide_{s:02d}: {len(b)} pita -> {[(x[2], x[3]) for x in b]}")
