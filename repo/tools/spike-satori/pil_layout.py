#!/usr/bin/env python3
"""Replikasi persis logika layout dry_render.py (PIL) untuk pesan teks,
lalu pasangkan dengan tinggi pita terukur dari JPG hasil render.

Keluaran: analysis_input.json berisi per pesan:
  lines_pil, ts_inline, formula_bh (rumus kode saat ini), band_h (piksel JPG),
  side_ok (sisi pita vs pengirim), plus pita mentah per slide.
"""
import json
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, str(Path(__file__).parent))
from measure_bands import bands as measure_bands

ROOT = Path(__file__).resolve().parents[2]
NOTO = Path("/usr/share/fonts/truetype/noto")
F_MSG, F_TS, LINE_H = 44, 28, 57
MAX_BUBBLE_W = int(1080 * 0.78)  # 842
PAD_X, PAD_Y = 20, 14

_cache = {}


def font(size, bold=False, italic=False):
    key = (size, bold, italic)
    if key not in _cache:
        p = NOTO / ("NotoSans-Bold.ttf" if bold else
                    "NotoSans-Italic.ttf" if italic else "NotoSans-Regular.ttf")
        _cache[key] = ImageFont.truetype(str(p), size)
    return _cache[key]


def wrap(draw, text, fnt, max_w):
    lines, cur = [], ""
    for word in str(text).split():
        trial = f"{cur} {word}".strip()
        if draw.textlength(trial, font=fnt) <= max_w or not cur:
            cur = trial
        else:
            lines.append(cur)
            cur = word
    if cur:
        lines.append(cur)
    return lines or [""]


def layout(draw, msg):
    """Salinan setia bubble_layout() dry_render.py untuk text/deleted."""
    t = msg.get("type", "text")
    me = msg.get("sender") == "me"
    ts = msg.get("timestamp", "")
    ts_w = draw.textlength(ts, font=font(F_TS)) + (34 if me else 0)
    quote_h = 104 if msg.get("reply_to") else 0
    fnt = font(F_MSG, italic=(t == "deleted"))
    xoff = 48 if t == "deleted" else 0
    inner_max = MAX_BUBBLE_W - PAD_X * 2 - xoff
    lines = wrap(draw, msg.get("content", ""), fnt, inner_max)
    widths = [draw.textlength(l, font=fnt) for l in lines]
    content_w = max(widths) if widths else 120
    if msg.get("reply_to"):
        rt = msg["reply_to"]
        q_w = max(draw.textlength(rt.get("preview_sender", ""), font=font(33, bold=True)),
                  draw.textlength(rt.get("preview_text", ""), font=font(35))) + 28
        content_w = max(content_w, q_w)
    bw = int(min(MAX_BUBBLE_W, content_w + xoff + PAD_X * 2))
    last_w = widths[-1] if widths else 0
    need_inline = int(last_w + xoff + 22 + ts_w + PAD_X * 2)
    if need_inline > bw and need_inline <= MAX_BUBBLE_W:
        bw = need_inline
    inline = last_w + 22 + ts_w <= bw - PAD_X * 2 - xoff
    bh = PAD_Y + quote_h + len(lines) * LINE_H + (0 if inline else 34) + PAD_Y
    return {"lines": len(lines), "bw": bw, "bh": int(bh), "ts_inline": inline,
            "quote_h": quote_h}


def main():
    script = json.loads((ROOT / "samples/KAS-001/script.json").read_text())
    dummy = ImageDraw.Draw(Image.new("RGB", (10, 10)))
    rows = []
    for sl in script["slides"]:
        n = sl["slide_number"]
        jpg = ROOT / f"output/KAS-001_Part1/tiktok/slide-{n}.jpg"
        bnds = measure_bands(str(jpg))
        msgs = sl["messages"]
        paired = len(bnds) == len(msgs)
        for i, m in enumerate(msgs):
            row = {"slide": n, "id": m["id"], "type": m.get("type", "text"),
                   "sender": m["sender"], "chars": len(m.get("content") or ""),
                   "has_quote": bool(m.get("reply_to")),
                   "content": m.get("content") or ""}
            if paired:
                a, b, h, side = bnds[i]
                row["band_h"] = h
                row["band_side"] = side
                row["side_ok"] = (side == "in") == (m["sender"] == "them")
            if m.get("type", "text") in ("text", "deleted"):
                row.update(layout(dummy, m))
            rows.append(row)
        print(f"slide {n}: {len(msgs)} pesan, {len(bnds)} pita, "
              f"{'PAS' if paired else 'TIDAK PAS'}")
    out = Path(__file__).parent / "analysis_input.json"
    out.write_text(json.dumps(rows, ensure_ascii=False, indent=1))
    print("ditulis:", out)


if __name__ == "__main__":
    main()
