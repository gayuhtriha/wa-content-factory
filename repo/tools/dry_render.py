#!/usr/bin/env python3
"""
Dry-run renderer WA Content Factory v2 — fokus KEASLIAN VISUAL.

STATUS JALUR (B-01/C-01): ini HARNESS DRY-RUN LOKAL Fase 1, BUKAN jalur
produksi. Jalur render kanonis: TheFake (utama, otomasi browser) dan
microservice Node renderer/ (renderer internal v2, cadangan offline).
Harness ini wajib mengikuti kontrak field yang sama persis
(duration_seconds, date_label) agar output ujinya tetap sebanding.

Meniru screenshot WhatsApp Android dark mode asli:
  - MASTER hanya 1080x1920 (9:16, proporsi HP modern, TANPA stretch).
  - Output IG 1080x1350 dibuat dengan PILARBOX: master diskalakan uniform
    ke tinggi 1350 (lebar 759) lalu ditempel di tengah kanvas HITAM MURNI.
    Tidak ada penskalaan non-uniform di mana pun.
  - Palet WA asli: latar #0b141a + doodle garis samar, bubble masuk #202c33,
    bubble keluar #005c4b, teks #e9edef, sekunder #8696a0, quote #182229.
  - Semua ikon (centang, telepon, video, mic, smiley, paperclip, kamera,
    sinyal, wifi, baterai, panah) DIGAMBAR sebagai garis/polygon PIL —
    tidak ada glyph font untuk ikon (bug v1: mic jadi ikon musik).
  - Font: Noto Sans (pengganti Roboto) dari /usr/share/fonts/truetype/noto/.
  - Slide 1 cerita 'established' merender conversation_history di bagian
    atas: divider date_label riwayat (mis. "Kemarin"), bubble riwayat,
    lalu divider "Hari ini" sebelum pesan slide 1 — chat TIDAK terlihat
    seperti percakapan pertama kali. Bila penuh, riwayat ditampilkan
    sebagian (bubble terakhir) asal divider ganda tetap terlihat.

Usage:
  python3 tools/dry_render.py [--script samples/KAS-001/script.json]
                              [--out output]
"""
import argparse
import hashlib
import json
import math
import random
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

# ---------------------------------------------------------------- fonts
NOTO = Path("/usr/share/fonts/truetype/noto")
FONT_REG_PATH = NOTO / "NotoSans-Regular.ttf"
FONT_BOLD_PATH = NOTO / "NotoSans-Bold.ttf"
FONT_ITALIC_PATH = NOTO / "NotoSans-Italic.ttf"
for _p in (FONT_REG_PATH, FONT_BOLD_PATH):
    if not _p.exists():
        raise FileNotFoundError(f"font wajib tidak ditemukan: {_p}")


def font(size, bold=False, italic=False):
    if bold:
        return ImageFont.truetype(str(FONT_BOLD_PATH), size)
    if italic and FONT_ITALIC_PATH.exists():
        return ImageFont.truetype(str(FONT_ITALIC_PATH), size)
    return ImageFont.truetype(str(FONT_REG_PATH), size)


# ukuran font proporsional lebar 1080
F_MSG = 44        # teks bubble
F_HEADER = 50     # nama kontak (bold)
F_SUB = 34        # subjudul header / teks sekunder besar
F_TS = 28         # jam di bubble
F_STATUS = 30     # jam status bar
LINE_H = 57       # tinggi baris teks bubble

# ---------------------------------------------------------------- colors (WA dark asli)
BG = (11, 20, 26)              # #0b141a
HEADER_BG = (31, 44, 52)       # #1f2c34
BUBBLE_IN = (32, 44, 51)       # #202c33
BUBBLE_OUT = (0, 92, 75)       # #005c4b
QUOTE_BG = (24, 34, 41)        # #182229
DIVIDER_BG = (24, 34, 41)      # #182229
TEXT = (233, 237, 240)         # #e9edef
TEXT_DIM = (134, 150, 160)     # #8696a0
ACCENT = (0, 168, 132)         # #00a884
TICK_READ = (83, 189, 235)     # #53bdeb
TICK_SENT = (134, 150, 160)    # #8696a0
DANGER = (234, 0, 56)          # #ea0038
INPUT_BG = (32, 44, 51)        # #202c33
BANNER_BG = (255, 213, 79)
BANNER_TEXT = (20, 20, 20)
AVATAR_BG = (96, 125, 139)
QUOTE_NAME_COLORS = [(0, 168, 132), (83, 189, 235), (255, 138, 101),
                     (186, 104, 200), (255, 213, 79), (240, 98, 146)]

W, H = 1080, 1920              # master 9:16
IG_W, IG_H = 1080, 1350        # output IG 4:5 (pillarbox)
STATUS_H = 64
HEADER_H = 132
CHAT_TOP = STATUS_H + HEADER_H
INPUT_H = 132                  # zona bar input di bawah
MAX_BUBBLE_W = int(W * 0.78)   # 842
PAD_X, PAD_Y = 20, 14


def seed_of(key):
    return int(hashlib.md5(str(key).encode()).hexdigest()[:8], 16)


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


def rr(draw, box, r, **kw):
    draw.rounded_rectangle(box, radius=r, **kw)


# ---------------------------------------------------------------- ikon vektor (digambar, bukan glyph)
def draw_ticks(draw, x, y, read_status):
    """Centang dua sebagai dua garis polyline. (x, y) = ujung kiri-atas."""
    col = TICK_READ if read_status == "read" else TICK_SENT
    for off in (0, 9):
        pts = [(x + off, y + 7), (x + off + 5, y + 12), (x + off + 14, y)]
        draw.line(pts, fill=col, width=3, joint="curve")


def draw_phone(draw, cx, cy, s, color):
    """Ikon gagang telepon: busur tebal + dua knob di ujung."""
    r = 17 * s
    draw.arc([cx - r, cy - r, cx + r, cy + r], start=192, end=348,
             fill=color, width=max(3, int(10 * s)))
    for ang in (192, 348):
        a = math.radians(ang)
        ex, ey = cx + r * math.cos(a), cy + r * math.sin(a)
        kr = 6.5 * s
        draw.ellipse([ex - kr, ey - kr, ex + kr, ey + kr], fill=color)


def draw_video(draw, x, y, color):
    rr(draw, [x, y, x + 36, y + 26], 7, fill=color)
    draw.polygon([(x + 40, y + 7), (x + 54, y + 0), (x + 54, y + 26),
                  (x + 40, y + 19)], fill=color)


def draw_mic(draw, cx, cy, color, s=1.0):
    """Mic: kapsul + busur U + tiang + alas."""
    w_ = 10 * s
    rr(draw, [cx - w_, cy - 24 * s, cx + w_, cy + 4 * s], int(10 * s), fill=color)
    draw.arc([cx - 19 * s, cy - 18 * s, cx + 19 * s, cy + 20 * s],
             start=0, end=180, fill=color, width=max(3, int(4.5 * s)))
    draw.line([cx, cy + 20 * s, cx, cy + 30 * s], fill=color, width=max(3, int(4.5 * s)))
    draw.line([cx - 12 * s, cy + 30 * s, cx + 12 * s, cy + 30 * s],
              fill=color, width=max(3, int(4.5 * s)))


def draw_smiley(draw, cx, cy, r, color):
    draw.ellipse([cx - r, cy - r, cx + r, cy + r], outline=color, width=4)
    for ex in (cx - r * 0.38, cx + r * 0.38):
        draw.ellipse([ex - 3, cy - r * 0.32, ex + 3, cy - r * 0.32 + 6], fill=color)
    draw.arc([cx - r * 0.55, cy - r * 0.45, cx + r * 0.55, cy + r * 0.62],
             start=25, end=155, fill=color, width=4)


def draw_paperclip(base_img, cx, cy, color):
    tile = Image.new("RGBA", (76, 76), (0, 0, 0, 0))
    td = ImageDraw.Draw(tile)
    td.rounded_rectangle([28, 8, 48, 68], radius=11, outline=color + (255,), width=6)
    td.rounded_rectangle([34, 24, 42, 60], radius=6, outline=color + (255,), width=5)
    tile = tile.rotate(-42, resample=Image.BICUBIC)
    base_img.paste(tile, (int(cx - 38), int(cy - 38)), tile)


def draw_camera(draw, cx, cy, color):
    draw.rounded_rectangle([cx - 25, cy - 15, cx + 25, cy + 17], radius=7,
                           outline=color, width=5)
    draw.rectangle([cx - 10, cy - 22, cx + 4, cy - 14], fill=color)
    draw.ellipse([cx - 9, cy - 8, cx + 9, cy + 10], outline=color, width=5)


def draw_back_arrow(draw, cx, cy, color):
    draw.line([cx + 14, cy - 15, cx - 12, cy], fill=color, width=5, joint="curve")
    draw.line([cx - 12, cy, cx + 14, cy + 15], fill=color, width=5, joint="curve")
    draw.line([cx - 12, cy, cx + 22, cy], fill=color, width=5)


def draw_ban(draw, cx, cy, r, color):
    draw.ellipse([cx - r, cy - r, cx + r, cy + r], outline=color, width=4)
    d = r * 0.68
    draw.line([cx - d, cy + d, cx + d, cy - d], fill=color, width=4)


# ---------------------------------------------------------------- wallpaper doodle
def _doodle_star(d, cx, cy, r, col):
    pts = []
    for i in range(10):
        ang = math.radians(-90 + i * 36)
        rad = r if i % 2 == 0 else r * 0.45
        pts.append((cx + rad * math.cos(ang), cy + rad * math.sin(ang)))
    d.line(pts + [pts[0]], fill=col, width=3, joint="curve")


def _doodle_heart(d, cx, cy, r, col):
    pts = []
    for i in range(41):
        t = 2 * math.pi * i / 40
        x = 16 * math.sin(t) ** 3
        y = 13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)
        pts.append((cx + x * r / 17, cy - y * r / 17))
    d.line(pts, fill=col, width=3, joint="curve")


def _doodle_smiley(d, cx, cy, r, col):
    d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=col, width=3)
    for ex in (cx - r * 0.36, cx + r * 0.36):
        d.ellipse([ex - 2.5, cy - r * 0.3, ex + 2.5, cy - r * 0.3 + 5], fill=col)
    d.arc([cx - r * 0.52, cy - r * 0.4, cx + r * 0.52, cy + r * 0.6],
          start=25, end=155, fill=col, width=3)


def _doodle_spiral(d, cx, cy, r, col):
    pts = []
    for i in range(60):
        t = i / 59 * 4.2 * math.pi
        rad = r * i / 59
        pts.append((cx + rad * math.cos(t), cy + rad * math.sin(t)))
    d.line(pts, fill=col, width=3, joint="curve")


def _doodle_cloud(d, cx, cy, r, col):
    d.arc([cx - r, cy - r * 0.55, cx - r * 0.15, cy + r * 0.55], 90, 300, fill=col, width=3)
    d.arc([cx - r * 0.45, cy - r * 0.95, cx + r * 0.5, cy + r * 0.4], 110, 330, fill=col, width=3)
    d.arc([cx + r * 0.2, cy - r * 0.55, cx + r * 1.05, cy + r * 0.55], 200, 90, fill=col, width=3)
    d.line([cx - r * 0.55, cy + r * 0.52, cx + r * 0.62, cy + r * 0.52], fill=col, width=3)


def _doodle_bolt(d, cx, cy, r, col):
    pts = [(cx + r * 0.25, cy - r), (cx - r * 0.55, cy + r * 0.25),
           (cx - r * 0.02, cy + r * 0.25), (cx - r * 0.25, cy + r),
           (cx + r * 0.55, cy - r * 0.25), (cx + r * 0.02, cy - r * 0.25)]
    d.line(pts + [pts[0]], fill=col, width=3, joint="curve")


def _doodle_note(d, cx, cy, r, col):
    d.ellipse([cx - r * 0.85, cy + r * 0.25, cx - r * 0.05, cy + r * 0.85], outline=col, width=3)
    d.line([cx - r * 0.05, cy + r * 0.5, cx - r * 0.05, cy - r * 0.8], fill=col, width=3)
    d.line([cx - r * 0.05, cy - r * 0.8, cx + r * 0.6, cy - r * 0.45], fill=col, width=3)


def _doodle_ball(d, cx, cy, r, col):
    d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=col, width=3)
    pts = [(cx + r * 0.42 * math.cos(math.radians(-90 + i * 72)),
            cy + r * 0.42 * math.sin(math.radians(-90 + i * 72))) for i in range(5)]
    d.line(pts + [pts[0]], fill=col, width=3, joint="curve")
    for px, py in pts:
        ang = math.atan2(py - cy, px - cx)
        d.line([px, py, cx + r * math.cos(ang), cy + r * math.sin(ang)], fill=col, width=3)


def _doodle_squiggle(d, cx, cy, r, col):
    pts = [(cx - r + 2 * r * i / 30, cy + r * 0.45 * math.sin(i / 30 * 2.4 * math.pi))
           for i in range(31)]
    d.line(pts, fill=col, width=3, joint="curve")


DOODLES = [_doodle_star, _doodle_heart, _doodle_smiley, _doodle_spiral,
           _doodle_cloud, _doodle_bolt, _doodle_note, _doodle_ball,
           _doodle_squiggle]


def make_doodle_tile(size=560, seed=99, alpha=15):
    """Satu tile pola doodle garis putih sangat samar untuk diulang."""
    tile = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    td = ImageDraw.Draw(tile)
    col = (255, 255, 255, alpha)
    rng = random.Random(seed)
    cells = 3
    step = size // cells
    for gy in range(cells):
        for gx in range(cells):
            fn = DOODLES[(gx + gy * cells + seed) % len(DOODLES)]
            cx = gx * step + step // 2 + rng.randint(-22, 22)
            cy = gy * step + step // 2 + rng.randint(-22, 22)
            r = rng.randint(30, 46)
            piece = Image.new("RGBA", (140, 140), (0, 0, 0, 0))
            pd = ImageDraw.Draw(piece)
            fn(pd, 70, 70, r, col)
            piece = piece.rotate(rng.choice([0, 0, 90, 180, 270, 35, -30]),
                                 resample=Image.BICUBIC)
            tile.paste(piece, (int(cx - 70), int(cy - 70)), piece)
    # titik & plus kecil pengisi
    for _ in range(26):
        x, y = rng.randint(0, size - 8), rng.randint(0, size - 8)
        if rng.random() < 0.5:
            td.ellipse([x, y, x + 4, y + 4], fill=col)
        else:
            td.line([x, y + 5, x + 10, y + 5], fill=col, width=3)
            td.line([x + 5, y, x + 5, y + 10], fill=col, width=3)
    return tile


def paint_wallpaper(img, seed=99):
    tile = make_doodle_tile(seed=seed)
    ts = tile.size[0]
    for yy in range(CHAT_TOP, H - INPUT_H, ts):
        for xx in range(0, W, ts):
            img.paste(tile, (xx, yy), tile)


# ---------------------------------------------------------------- foto bukti (placeholder realistis)
def evidence_placeholder(w, h, seed_key):
    """Foto pantry malam yang realistis: gelap kehijauan, siluet pintu/meja,
    blur kuat, noise DESATURASI rendah (bukan noise pelangi), ujung sepatu
    samar di pojok kiri bawah (detail detektif)."""
    rng = np.random.default_rng(seed_of(seed_key))
    # gradasi vertikal gelap kehijauan
    top = np.array([42, 52, 48], dtype=np.float32)
    bot = np.array([13, 17, 15], dtype=np.float32)
    grad = np.linspace(0, 1, h, dtype=np.float32)[:, None, None]
    arr = (top[None, None, :] * (1 - grad) + bot[None, None, :] * grad)
    arr = np.repeat(arr, w, axis=1)
    img = Image.fromarray(arr.astype(np.uint8), "RGB")
    d = ImageDraw.Draw(img, "RGBA")
    # glow lampu neon di langit-langit
    d.rectangle([w * 0.18, h * 0.03, w * 0.72, h * 0.10], fill=(150, 165, 155, 90))
    d.rectangle([w * 0.24, h * 0.045, w * 0.66, h * 0.085], fill=(185, 198, 188, 110))
    # kusen + kaca pintu pantry di kanan
    d.rectangle([w * 0.60, h * 0.10, w * 0.96, h * 0.92], fill=(52, 60, 56, 170))
    d.rectangle([w * 0.645, h * 0.15, w * 0.915, h * 0.86], fill=(30, 38, 35, 190))
    d.line([w * 0.645, h * 0.50, w * 0.915, h * 0.50], fill=(70, 80, 74, 160), width=5)
    d.ellipse([w * 0.885, h * 0.47, w * 0.905, h * 0.51], fill=(120, 128, 120, 200))
    # meja HPL + kursi plastik kiri
    d.rectangle([w * 0.05, h * 0.52, w * 0.50, h * 0.60], fill=(72, 66, 54, 170))
    d.rectangle([w * 0.08, h * 0.60, w * 0.13, h * 0.80], fill=(40, 40, 38, 150))
    d.rectangle([w * 0.42, h * 0.60, w * 0.47, h * 0.80], fill=(40, 40, 38, 150))
    d.rectangle([w * 0.30, h * 0.66, w * 0.44, h * 0.78], fill=(48, 56, 60, 140))
    # lantai keramik: garis horizontal perspektif sederhana
    for i, fy in enumerate((0.82, 0.88, 0.94)):
        d.line([0, h * fy, w, h * fy], fill=(90, 100, 92, 60 + i * 15), width=3)
    # detail detektif: ujung sepatu hitam + bayangan separuh badan di pantulan
    # kaca pintu (pojok kiri bawah frame pintu) — sangat samar
    d.ellipse([w * 0.615, h * 0.80, w * 0.72, h * 0.885], fill=(6, 6, 6, 190))
    d.rectangle([w * 0.66, h * 0.55, w * 0.715, h * 0.82], fill=(10, 11, 10, 110))
    img = img.filter(ImageFilter.GaussianBlur(7))
    # noise monokrom (desaturasi) khas high-ISO
    noise = rng.normal(0, 9, size=(h, w, 1))
    out = np.clip(np.asarray(img).astype(np.float32) + noise, 0, 255).astype(np.uint8)
    return Image.fromarray(out, "RGB")


# ---------------------------------------------------------------- layout bubble
def quote_accent(sender_name):
    return QUOTE_NAME_COLORS[seed_of(sender_name) % len(QUOTE_NAME_COLORS)]


def bubble_layout(draw, msg):
    """Hitung (bw, bh, info) untuk satu pesan pada canvas master 1080x1920."""
    t = msg.get("type", "text")
    me = msg.get("sender") == "me"
    info = {"lines": [], "quote": None, "ts_inline": False}
    ts = msg.get("timestamp", "")
    ts_w = draw.textlength(ts, font=font(F_TS)) + (34 if me else 0)

    quote_h = 0
    if msg.get("reply_to"):
        rt = msg["reply_to"]
        info["quote"] = (rt.get("preview_sender", ""), rt.get("preview_text", ""))
        quote_h = 96 + 8

    if t == "date_divider":
        # Kontrak D-02: label divider dibaca dari date_label, bukan content.
        tw = draw.textlength(msg.get("date_label", ""), font=font(30))
        return int(tw) + 56, 58, info

    if t == "text" or t == "deleted":
        fnt = font(F_MSG, italic=(t == "deleted"))
        xoff = 48 if t == "deleted" else 0
        inner_max = MAX_BUBBLE_W - PAD_X * 2 - xoff
        lines = wrap(draw, msg.get("content", ""), fnt, inner_max)
        info["lines"] = lines
        widths = [draw.textlength(l, font=fnt) for l in lines]
        content_w = max(widths) if widths else 120
        if info["quote"]:
            q_w = max(draw.textlength(info["quote"][0], font=font(33, bold=True)),
                      draw.textlength(info["quote"][1], font=font(35))) + 28
            content_w = max(content_w, q_w)
        bw = int(min(MAX_BUBBLE_W, content_w + xoff + PAD_X * 2))
        last_w = widths[-1] if widths else 0
        # khas WA: bila jam tidak muat sebaris, bubble DILEBARKAN agar jam
        # tetap sebaris dengan baris terakhir (bukan turun baris), selama
        # masih di bawah lebar maksimum.
        need_inline = int(last_w + xoff + 22 + ts_w + PAD_X * 2)
        if need_inline > bw and need_inline <= MAX_BUBBLE_W:
            bw = need_inline
        inline = last_w + 22 + ts_w <= bw - PAD_X * 2 - xoff
        info["ts_inline"] = inline
        bh = PAD_Y + quote_h + len(lines) * LINE_H + (0 if inline else 34) + PAD_Y
        return bw, int(bh), info

    if t == "image":
        bw = 712
        cap = msg.get("caption", "")
        lines = wrap(draw, cap, font(F_MSG), bw - PAD_X * 2) if cap else []
        info["lines"] = lines
        bh = 10 + quote_h + 470 + 8 + len(lines) * LINE_H + 34 + 10
        return bw, int(bh), info

    if t == "voice_note":
        return 580, PAD_Y + 66 + 32 + PAD_Y, info

    if t == "missed_call":
        label = msg.get("label", "Panggilan suara tak terjawab")
        lines = wrap(draw, label, font(40), 470)
        info["lines"] = lines
        # label + baris sublabel (40) + baris jam sendiri (32) agar jam
        # tidak bertabrakan dengan teks "ketuk untuk menelepon kembali"
        bh = PAD_Y + max(58, len(lines) * 50) + 40 + 32 + PAD_Y
        return 660, int(bh), info

    return 420, 110, info


def draw_quote(draw, x, y, bw, quote):
    sender, preview = quote
    accent = quote_accent(sender)
    qx0, qx1 = x + 12, x + bw - 12
    rr(draw, [qx0, y, qx1, y + 96], 10, fill=QUOTE_BG)
    # garis aksen vertikal 4px di tepi kiri (sudut mengikuti radius blok)
    draw.rectangle([qx0, y + 3, qx0 + 4, y + 93], fill=accent)
    draw.text((qx0 + 20, y + 8), sender, font=font(33, bold=True), fill=accent)
    draw.text((qx0 + 20, y + 50), preview, font=font(35), fill=TEXT_DIM)
    return y + 96 + 8


def draw_timestamp(draw, msg, x, y, bw, bh, info, last_line_y=None):
    ts = msg.get("timestamp", "")
    me = msg.get("sender") == "me"
    fnt = font(F_TS)
    ts_w = draw.textlength(ts, font=fnt)
    ticks_w = 34 if me else 0
    if info.get("ts_inline") and last_line_y is not None:
        tx = x + bw - PAD_X - ts_w - ticks_w
        ty = last_line_y + LINE_H - 34
    else:
        tx = x + bw - PAD_X - ts_w - ticks_w
        ty = y + bh - PAD_Y - 30
    draw.text((tx, ty), ts, font=fnt, fill=TEXT_DIM)
    if me:
        draw_ticks(draw, tx + ts_w + 7, ty + 8, msg.get("read_status", "delivered"))


def draw_bubble(img, draw, msg, x, y, bw, bh, info, tail=True):
    t = msg.get("type", "text")
    me = msg.get("sender") == "me"

    if t == "date_divider":
        rr(draw, [x, y, x + bw, y + bh], 14, fill=DIVIDER_BG)
        txt = msg.get("date_label", "")
        tw = draw.textlength(txt, font=font(30))
        draw.text((x + (bw - tw) / 2, y + 13), txt, font=font(30), fill=TEXT_DIM)
        return

    color = BUBBLE_OUT if me else BUBBLE_IN
    rr(draw, [x, y, x + bw, y + bh], 18, fill=color)
    if tail:  # ekor kecil di sudut atas sisi pengirim
        if me:
            draw.polygon([(x + bw - 4, y + 1), (x + bw + 13, y + 1),
                          (x + bw - 4, y + 22)], fill=color)
        else:
            draw.polygon([(x + 4, y + 1), (x - 13, y + 1),
                          (x + 4, y + 22)], fill=color)

    cy = y + PAD_Y
    if info.get("quote"):
        cy = draw_quote(draw, x, cy, bw, info["quote"])

    last_line_y = None
    if t == "text":
        for ln in info["lines"]:
            last_line_y = cy
            draw.text((x + PAD_X, cy), ln, font=font(F_MSG), fill=TEXT)
            cy += LINE_H
    elif t == "deleted":
        cx = x + PAD_X + 17
        draw_ban(draw, cx, cy + 26, 17, TEXT_DIM)
        for ln in info["lines"]:
            last_line_y = cy
            draw.text((x + PAD_X + 48, cy), ln,
                      font=font(F_MSG, italic=True), fill=TEXT_DIM)
            cy += LINE_H
    elif t == "image":
        iw, ih = bw - 20, 470
        ph = evidence_placeholder(iw, ih, msg.get("image_id", "IMG"))
        mask = Image.new("L", (iw, ih), 0)
        ImageDraw.Draw(mask).rounded_rectangle([0, 0, iw, ih], radius=12, fill=255)
        img.paste(ph, (x + 10, cy), mask)
        cy += ih + 8
        for ln in info["lines"]:
            draw.text((x + PAD_X, cy), ln, font=font(F_MSG), fill=TEXT)
            cy += LINE_H
    elif t == "voice_note":
        cx, cyy = x + PAD_X + 33, cy + 33
        draw.ellipse([cx - 33, cyy - 33, cx + 33, cyy + 33], fill=(84, 100, 110))
        draw.polygon([(cx - 9, cyy - 15), (cx - 9, cyy + 15), (cx + 16, cyy)],
                     fill=(255, 255, 255))
        rnd = random.Random(seed_of(msg.get("id", "vn")))
        bx = x + PAD_X + 92
        for i in range(30):
            bh_ = rnd.randint(9, 38)
            col = TEXT if i < 10 else TEXT_DIM
            draw.line([bx + i * 11, cyy - bh_ / 2, bx + i * 11, cyy + bh_ / 2],
                      fill=col, width=5)
        # Kontrak D-01: durasi VN diturunkan dari duration_seconds (integer);
        # tanpa field itu script tidak sah — gagal keras, jangan mengarang.
        secs = msg.get("duration_seconds")
        if not isinstance(secs, int) or secs < 1:
            raise ValueError(
                f"voice_note {msg.get('id', '?')} tanpa duration_seconds "
                "yang sah (kontrak D-01)")
        dur = f"{secs // 60}:{secs % 60:02d}"
        draw.text((bx, cy + 52), dur, font=font(28), fill=TEXT_DIM)
        # ikon mic kecil hijau di pojok avatar (khas VN WhatsApp)
        draw.ellipse([cx + 12, cyy + 12, cx + 38, cyy + 38], fill=BUBBLE_IN if not me else BUBBLE_OUT)
        draw_mic(draw, cx + 25, cyy + 26, ACCENT, s=0.34)
        cy += 66
    elif t == "missed_call":
        draw_phone(draw, x + PAD_X + 30, cy + 28, 1.15, DANGER)
        for ln in info["lines"]:
            draw.text((x + PAD_X + 76, cy), ln, font=font(40), fill=TEXT)
            cy += 50
        draw.text((x + PAD_X + 76, cy + 2), "ketuk untuk menelepon kembali",
                  font=font(29), fill=TEXT_DIM)
        cy += 40

    draw_timestamp(draw, msg, x, y, bw, bh, info, last_line_y)


# ---------------------------------------------------------------- chrome: status bar, header, input
def draw_status_bar(draw, sb):
    draw.rectangle([0, 0, W, STATUS_H], fill=HEADER_BG)
    draw.text((38, 15), sb.get("time", ""), font=font(F_STATUS, bold=True), fill=TEXT)
    cy = 32
    # urutan ikon kanan khas Android: sinyal | wifi | persen + baterai
    bars = sb.get("signal_bars", 4)
    bx = W - 330
    for i in range(4):
        bh_ = 9 + i * 5
        col = TEXT if i < bars else (95, 108, 116)
        draw.rectangle([bx + i * 13, cy + 12 - bh_, bx + i * 13 + 8, cy + 12], fill=col)
    # wifi: 3 busur + titik
    wx = W - 232
    for r_ in (11, 19, 27):
        draw.arc([wx - r_, cy - r_ + 10, wx + r_, cy + r_ + 10],
                 start=225, end=315, fill=TEXT, width=4)
    draw.ellipse([wx - 3, cy + 7, wx + 3, cy + 13], fill=TEXT)
    # baterai: persen + outline + isi
    pct = int(sb.get("battery_percent", 0))
    pct_txt = f"{pct}%"
    pw = draw.textlength(pct_txt, font=font(27))
    draw.text((W - 94 - pw, 17), pct_txt, font=font(27), fill=TEXT)
    bx, by = W - 84, 20
    draw.rounded_rectangle([bx, by, bx + 52, by + 24], radius=5, outline=TEXT, width=2)
    draw.rectangle([bx + 54, by + 7, bx + 58, by + 17], fill=TEXT)
    fw = int(46 * pct / 100)
    if fw > 2:
        draw.rectangle([bx + 3, by + 3, bx + 3 + fw, by + 21], fill=TEXT)


def draw_header(draw, device):
    draw.rectangle([0, STATUS_H, W, CHAT_TOP], fill=HEADER_BG)
    cy = STATUS_H + HEADER_H // 2
    draw_back_arrow(draw, 52, cy, TEXT)
    name = device.get("contact_name", "?")
    ax, ar = 138, 45
    draw.ellipse([ax - ar, cy - ar, ax + ar, cy + ar], fill=AVATAR_BG)
    ini = name[0].upper() if name else "?"
    iw = draw.textlength(ini, font=font(44, bold=True))
    draw.text((ax - iw / 2, cy - 27), ini, font=font(44, bold=True), fill=(255, 255, 255))
    draw.text((204, cy - 52), name, font=font(F_HEADER, bold=True), fill=TEXT)
    draw.text((204, cy + 12), device.get("contact_status", ""), font=font(F_SUB), fill=TEXT_DIM)
    draw_video(draw, W - 270, cy - 13, TEXT)
    draw_phone(draw, W - 172, cy, 1.1, TEXT)
    for i, dy in enumerate((-16, 0, 16)):
        draw.ellipse([W - 52, cy + dy - 5, W - 42, cy + dy + 5], fill=TEXT)


def draw_input_bar(img, draw):
    y0 = H - INPUT_H
    draw.rectangle([0, y0, W, H], fill=BG)
    py = y0 + 22
    rr(draw, [16, py, W - 148, py + 88], 44, fill=INPUT_BG)
    draw_smiley(draw, 66, py + 44, 21, TEXT_DIM)
    draw.text((104, py + 24), "Ketik pesan", font=font(36), fill=TEXT_DIM)
    draw_paperclip(img, W - 262, py + 44, TEXT_DIM)
    draw_camera(draw, W - 196, py + 44, TEXT_DIM)
    mx, my = W - 74, py + 44
    draw.ellipse([mx - 44, my - 44, mx + 44, my + 44], fill=ACCENT)
    draw_mic(draw, mx, my - 4, (255, 255, 255), s=1.05)


def draw_banner(draw, overlay, y, at_bottom=False):
    text = overlay.get("text", "")
    f = font(36, bold=True)
    lines = wrap(draw, text, f, W - 120)
    bh = len(lines) * 50 + 28
    if at_bottom:
        y = H - INPUT_H - bh - 12
    draw.rectangle([0, y, W, y + bh], fill=BANNER_BG)
    cy = y + 13
    for ln in lines:
        tw = draw.textlength(ln, font=f)
        draw.text(((W - tw) / 2, cy), ln, font=f, fill=BANNER_TEXT)
        cy += 50
    return y + bh


def add_grain(img, sigma=6, seed=7):
    rng = np.random.default_rng(seed)
    noise = rng.normal(0, sigma, size=(img.height, img.width, 1))
    arr = np.clip(np.asarray(img).astype(np.float32) + noise, 0, 255).astype(np.uint8)
    return Image.fromarray(arr, "RGB")


# ---------------------------------------------------------------- render
def _measure(draw, items, start_y):
    """Simulasi tinggi konten persis seperti loop gambar (tanpa menggambar),
    untuk memutuskan berapa bubble riwayat yang muat di slide 1."""
    y = start_y
    prev_sender = None
    for msg in items:
        bw, bh, info = bubble_layout(draw, msg)
        if msg.get("type") == "date_divider":
            y += bh + 16
            prev_sender = None
            continue
        sender = msg.get("sender")
        if prev_sender is not None and sender != prev_sender:
            y += 8
        y += bh + 6
        prev_sender = sender
    return y


def render_slide(script, slide):
    """Render satu slide pada canvas MASTER 1080x1920."""
    img = Image.new("RGB", (W, H), BG)
    # A-10: pola wallpaper dikunci PER CERITA (dari story_id), bukan per
    # slide — wallpaper WA asli tidak berubah antar-screenshot satu chat.
    paint_wallpaper(img, seed=seed_of(
        script.get("story_meta", {}).get("story_id", "story")))
    draw = ImageDraw.Draw(img)
    draw_status_bar(draw, slide.get("status_bar", {}))
    draw_header(draw, script.get("device_config", {}))

    y = CHAT_TOP + 22
    overlay = slide.get("overlay_text")
    bottom_banner = None
    if overlay:
        if overlay.get("position") == "bottom_banner":
            bottom_banner = overlay
        else:
            y = draw_banner(draw, overlay, y) + 16

    prev_sender = None
    limit = H - INPUT_H - 14

    # Slide 1 cerita established: dahului pesan adegan dengan ekor riwayat
    # (divider label riwayat + bubble riwayat + divider "Hari ini") agar
    # jelas ini lanjutan percakapan, bukan chat pertama kali.
    items = list(slide.get("messages", []))
    hist = script.get("conversation_history") if slide.get("slide_number") == 1 else None
    if hist and hist.get("messages"):
        div_hist = {"id": "hist_div", "type": "date_divider",
                    "date_label": hist.get("date_label", "Kemarin")}
        div_today = {"id": "today_div", "type": "date_divider",
                     "date_label": "Hari ini"}
        hist_msgs = list(hist["messages"])
        # jaga overflow: coba riwayat penuh, lalu 2 bubble terakhir, lalu 1;
        # divider ganda selalu dipertahankan.
        for keep in dict.fromkeys((len(hist_msgs), 2, 1)):
            trial = [div_hist] + hist_msgs[len(hist_msgs) - keep:] + [div_today] + items
            if _measure(draw, trial, y) <= limit:
                items = trial
                break
        else:
            items = [div_hist] + hist_msgs[-1:] + [div_today] + items

    for msg in items:
        bw, bh, info = bubble_layout(draw, msg)
        if msg.get("type") == "date_divider":
            draw_bubble(img, draw, msg, (W - bw) // 2, y, bw, bh, info, tail=False)
            y += bh + 16
            prev_sender = None
            continue
        sender = msg.get("sender")
        if prev_sender is not None and sender != prev_sender:
            y += 8  # jarak antar arah (total 14 dgn basis 6)
        x = W - 26 - bw if sender == "me" else 26
        draw_bubble(img, draw, msg, x, y, bw, bh, info, tail=(sender != prev_sender))
        y += bh + 6
        prev_sender = sender

    if y > limit:
        raise ValueError(
            f"overflow slide {slide['slide_number']}: konten s/d y={y} > batas {limit}")
    if bottom_banner:
        draw_banner(draw, bottom_banner, 0, at_bottom=True)
    draw_input_bar(img, draw)
    return add_grain(img, seed=slide["slide_number"] * 13 + 1)


def make_ig(master):
    """PILARBOX: skala uniform master ke tinggi 1350 (lebar 759), tempel di
    tengah kanvas hitam murni 1080x1350. Tanpa grain tambahan agar pilar
    tetap hitam murni."""
    scaled_w = round(IG_H * master.width / master.height)  # 759
    scaled = master.resize((scaled_w, IG_H), Image.LANCZOS)
    canvas = Image.new("RGB", (IG_W, IG_H), (0, 0, 0))
    canvas.paste(scaled, ((IG_W - scaled_w) // 2, 0))
    return canvas


def main():
    ap = argparse.ArgumentParser()
    root = Path(__file__).resolve().parent.parent
    ap.add_argument("--script", default=str(root / "samples" / "KAS-001" / "script.json"))
    ap.add_argument("--out", default=str(root / "output"))
    args = ap.parse_args()

    script = json.loads(Path(args.script).read_text(encoding="utf-8"))
    meta = script["story_meta"]
    folder = f"{meta['story_id']}_Part{meta['part_number']}"
    out_root = Path(args.out) / folder
    (out_root / "tiktok").mkdir(parents=True, exist_ok=True)
    (out_root / "ig").mkdir(parents=True, exist_ok=True)

    results = []
    for slide in script["slides"]:
        master = render_slide(script, slide)
        p_master = out_root / "tiktok" / f"slide-{slide['slide_number']}.jpg"
        master.save(p_master, "JPEG", quality=92, subsampling=0)
        results.append(p_master)
        p_ig = out_root / "ig" / f"slide-{slide['slide_number']}.jpg"
        make_ig(master).save(p_ig, "JPEG", quality=92, subsampling=0)
        results.append(p_ig)

    ok = True
    print(f"{'file':58s} {'bytes':>9s}  dimensi")
    for p in results:
        with Image.open(p) as im:
            im.verify()
        with Image.open(p) as im:
            dims = im.size
        sz = p.stat().st_size
        good = sz > 50_000
        ok = ok and good
        print(f"{str(p):58s} {sz:9d}  {dims[0]}x{dims[1]}  {'OK' if good else 'FAIL <=50KB'}")
    print(f"total {len(results)} file — {'SEMUA LOLOS' if ok else 'ADA FAIL'}")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
