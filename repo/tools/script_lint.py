#!/usr/bin/env python3
"""
Lint pra-render deterministik untuk Script JSON WA Content Factory.

Gabungan temuan B-03 + C-02 audit Fase 1 dan Ide 1 (IDE_BANK): semua cek
yang bisa dihitung kode dijalankan MURAH dan DINI — sebelum Quality Gate
LLM, sebelum pembuatan gambar, sebelum render. Quality Gate LLM tetap
menilai yang memang butuh penilaian (bau AI, retensi, kewajaran cerita);
lint ini hanya memutuskan fakta biner yang seharusnya tidak pernah
diperdebatkan model.

Dua lapis:
  1. Validasi kontrak terhadap contracts/script-schema.json
     (memakai pustaka `jsonschema` bila tersedia; tanpa pustaka itu,
     lapis ini dilewati dengan PERINGATAN keras dan lapis 2 tetap jalan).
  2. Cek mekanis deterministik:
     - jumlah slide inti (bukan ig_extension) pada rentang riset
       2026-12-02: TikTok 8-12 (default 9-10, plafon 13; finale 14-15);
       total IG (semua slide) plafon 14 untuk part biasa; fixture lama
       bertanda story_meta.legacy_fixture diturunkan ke PERINGATAN
     - slide terakhir part wajib contains_reveal=true dan bukan
       ig_extension (titik potong di turn/reveal, anti arbitrary cut)
     - peringatan heuristik: penanda "?" pada slide terakhir > 2
       (pertanyaan menggantung melebihi batas riset)
     - bubble per slide 4-7 (date_divider tak dihitung)
     - bubble image <= budget gambar per cerita (default 2)
     - timestamp pesan monoton per slide & antar-slide, dengan bungkus
       tengah malam (23:5x -> 00:0x) yang sah HANYA bila ada date_divider
       di titik penyeberangan
     - status_bar.time == bubble terakhir +0..2 menit; status bar tidak
       mundur antar-slide
     - battery_percent tidak pernah naik antar-slide; peringatan pola
       mekanis (turun tepat sama besar setiap slide)
     - hukum centang monoton: pesan `me` sebelum balasan `them` terakhir
       wajib read_status=read; read_status hanya pada sender `me`
     - kuota typo: tepat 1-2 koreksi `*` per episode (di luar riwayat),
       tiap koreksi di bubble tepat sesudah bubble pengirim yang sama
     - reply_to: 1-2x per episode, target_id wajib ada
     - hook overlay slide 1 <= 12 kata
     - conversation_history wajib & 3-5 bubble untuk established
     - image_brief_id bebas rangkaian kata kunci wajib Visual Evidence
       (konvensi D-03: brief = deskripsi adegan saja)
     - frasa daftar hitam sinetron harfiah & tanda seru berlebihan
     - kelayakan waktu mengetik (PERINGATAN): kepadatan karakter per
       menit dalam satu slide yang mustahil diketik manusia

Usage:
  python3 tools/script_lint.py [--script samples/KAS-001/script.json]
                               [--max-images 2]
Exit code: 0 = LULUS (boleh ada PERINGATAN), 1 = GAGAL (ada ERROR).
"""
import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SCHEMA_PATH = ROOT / "contracts" / "script-schema.json"

BLACKLIST_LITERAL = [
    "apakah kamu serius?", "tidak mungkin!", "sungguh mengerikan",
    "aku sangat ketakutan", "ternyata selama ini", "tunggu dulu, biar kujelaskan",
    "!!", "!?!",
]
KEYWORD_BLOCK_MARKERS = [
    "raw unedited smartphone snapshot", "whatsapp compression look",
    "heavy high-iso digital noise", "slight hand-shake motion blur",
]


def to_minutes(hhmm):
    h, m = str(hhmm).split(":")
    return int(h) * 60 + int(m)


def fmt_duration(seconds):
    return f"{seconds // 60}:{seconds % 60:02d}"


class Report:
    def __init__(self):
        self.errors = []
        self.warnings = []

    def err(self, where, msg):
        self.errors.append(f"[{where}] {msg}")

    def warn(self, where, msg):
        self.warnings.append(f"[{where}] {msg}")


def check_schema(script, rep):
    try:
        from jsonschema import Draft202012Validator
    except ImportError:
        rep.warn("schema", "pustaka jsonschema tidak tersedia — validasi "
                           "kontrak DILEWATI (pasang jsonschema untuk "
                           "penegakan penuh); cek mekanis tetap berjalan")
        return
    schema = json.loads(SCHEMA_PATH.read_text(encoding="utf-8"))
    validator = Draft202012Validator(schema)
    for e in sorted(validator.iter_errors(script), key=lambda x: list(x.path)):
        where = "/".join(str(p) for p in e.path) or "(akar)"
        rep.err(f"schema:{where}", e.message[:160])


def all_messages(script):
    """(lokasi, msg) untuk riwayat + semua slide, berurutan."""
    out = []
    hist = script.get("conversation_history") or {}
    for m in hist.get("messages", []) or []:
        out.append(("riwayat", m))
    for slide in script.get("slides", []):
        for m in slide.get("messages", []):
            out.append((f"slide {slide.get('slide_number')}", m))
    return out


def check_mechanics(script, rep, max_images):
    meta = script.get("story_meta", {})
    slides = script.get("slides", []) or []

    # --- jumlah slide per platform (riset 2026-12-02, menggantikan
    #     aturan tetap 6-8 / D-06): slide inti = yang BUKAN ig_extension
    #     (potongan TikTok); total slide = potongan IG.
    core = [sl for sl in slides if not sl.get("ig_extension")]
    n_core, n_total = len(core), len(slides)
    legacy = bool(meta.get("legacy_fixture"))
    range_fn = rep.warn if legacy else rep.err
    if n_core < 8:
        range_fn("struktur",
                 f"slide inti {n_core} di bawah rentang TikTok 8-12 "
                 f"(riset 2026-12-02)"
                 + (" — diturunkan ke peringatan: fixture legacy"
                    if legacy else ""))
    elif n_core == 13:
        rep.warn("struktur", "slide inti 13 = plafon TikTok; hanya "
                             "untuk part klimaks")
    elif 14 <= n_core <= 15:
        rep.warn("struktur", f"slide inti {n_core} hanya sah untuk "
                             "finale (riset 2026-12-02)")
    elif n_core > 15:
        rep.err("struktur", f"slide inti {n_core} melebihi plafon "
                            "finale TikTok 15")
    if n_total > 14:
        rep.warn("struktur", f"total slide IG {n_total} di atas plafon "
                             "14 part biasa (15-20 hanya finale/fandom "
                             "mapan)")

    # --- titik potong part: slide terakhir wajib memuat reveal/turn
    #     dan tidak boleh slide ekstensi IG (anti arbitrary cut)
    if slides:
        last = slides[-1]
        if last.get("ig_extension"):
            rep.err("struktur", "slide terakhir adalah ig_extension — "
                                "titik potong part harus slide inti")
        if not last.get("contains_reveal"):
            rep.err("struktur", "slide terakhir part tanpa "
                                "contains_reveal=true — part wajib "
                                "berakhir di reveal/turn, bukan di kuota "
                                "(riset 2026-12-02)")

        # --- heuristik pertanyaan menggantung: penanda "?" di slide
        #     terakhir (bubble teks + overlay); riset membatasi <= 2
        q = sum(1 for m in last.get("messages", [])
                if m.get("type") == "text"
                and "?" in (m.get("content") or ""))
        ov = (last.get("overlay_text") or {}).get("text") or ""
        if "?" in ov:
            q += 1
        if q > 2:
            rep.warn("struktur", f"{q} penanda pertanyaan '?' di slide "
                                 "terakhir — pertanyaan menggantung "
                                 "melebihi batas 2 (heuristik, riset "
                                 "2026-12-02)")

    # --- riwayat untuk established (schema menegakkan keberadaan; lint
    #     menegakkan jumlah bubble 3-5 sesuai aturan Writer/QC)
    ctype = meta.get("conversation_type", "established")
    hist = script.get("conversation_history")
    if ctype == "established":
        if not hist or not hist.get("messages"):
            rep.err("riwayat", "conversation_type=established tanpa "
                               "conversation_history")
        elif not (3 <= len(hist["messages"]) <= 5):
            rep.warn("riwayat", f"bubble riwayat {len(hist['messages'])} "
                                "di luar anjuran 3-5")

    # --- kumpulkan pesan adegan utama (tanpa riwayat) secara berurutan
    scene = []
    for slide in slides:
        for m in slide.get("messages", []):
            scene.append((slide, m))
    ids = {m.get("id") for _, m in scene} | {
        m.get("id") for _, m in all_messages(script)}

    # --- per slide: jumlah bubble, timestamp monoton, status bar, baterai
    prev_slide_last = None      # menit absolut (dengan offset bungkus)
    prev_battery = None
    battery_drops = []
    day_offset = 0
    for slide in slides:
        sn = slide.get("slide_number")
        msgs = [m for m in slide.get("messages", [])
                if m.get("type") != "date_divider"]
        if not (4 <= len(msgs) <= 7):
            rep.err(f"slide {sn}", f"{len(msgs)} bubble di luar rentang 4-7")

        # monoton di dalam slide (izinkan bungkus bila ada divider di slide)
        has_divider = any(m.get("type") == "date_divider"
                          for m in slide.get("messages", []))
        last = None
        for m in slide.get("messages", []):
            if not m.get("timestamp"):
                continue
            t = to_minutes(m["timestamp"]) + day_offset
            if last is not None and t < last:
                if has_divider and to_minutes(m["timestamp"]) < 60:
                    day_offset += 24 * 60
                    t += 24 * 60
                else:
                    rep.err(f"slide {sn}",
                            f"timestamp {m.get('id')} ({m['timestamp']}) "
                            f"mundur di dalam slide")
            last = t
        slide_last = last

        sb = slide.get("status_bar", {})
        if sb.get("time") and slide_last is not None:
            sb_t = to_minutes(sb["time"]) + day_offset
            if sb_t < slide_last:
                sb_t += 24 * 60  # status bar tepat lewat tengah malam
            delta = sb_t - slide_last
            if delta < 0 or delta > 2:
                rep.err(f"slide {sn}",
                        f"status_bar.time {sb['time']} menyimpang {delta} "
                        f"menit dari bubble terakhir (wajib +0..2)")
        if prev_slide_last is not None and slide_last is not None \
                and slide_last < prev_slide_last:
            rep.err(f"slide {sn}", "timestamp mundur antar-slide")
        if slide_last is not None:
            prev_slide_last = slide_last

        batt = sb.get("battery_percent")
        if batt is not None and prev_battery is not None:
            if batt > prev_battery:
                rep.err(f"slide {sn}",
                        f"baterai naik {prev_battery}% -> {batt}% antar-slide")
            battery_drops.append(prev_battery - batt)
        if batt is not None:
            prev_battery = batt

        # kelayakan waktu mengetik (peringatan saja): total karakter slide
        # dibagi rentang menit slide; > 420 karakter/menit ≈ mustahil.
        timed = [m for m in msgs if m.get("timestamp")]
        if len(timed) >= 2:
            span = to_minutes(timed[-1]["timestamp"]) - \
                to_minutes(timed[0]["timestamp"])
            chars = sum(len(m.get("content", "") or "")
                        for _, m in [(slide, x) for x in msgs])
            if span >= 0 and chars / max(span, 1) > 420:
                rep.warn(f"slide {sn}",
                         f"kepadatan ketik {chars} karakter dalam "
                         f"{span} menit — periksa kewajaran jeda")

    # pola mekanis baterai: semua penurunan sama & > 0 pada >= 4 slide
    drops = [d for d in battery_drops if d is not None]
    if len(drops) >= 4 and len(set(drops)) == 1 and drops[0] > 0:
        rep.warn("baterai", f"baterai turun tepat {drops[0]}% di semua "
                            f"{len(drops)} transisi slide — pola mekanis "
                            "khas generator (A-03)")

    # --- hukum centang monoton + read_status hanya untuk `me`
    flat = [m for _, m in scene]
    last_them_idx = max((i for i, m in enumerate(flat)
                         if m.get("sender") == "them"), default=-1)
    tick_types = {"text", "image", "voice_note", "deleted"}
    for i, m in enumerate(flat):
        if m.get("read_status") and m.get("sender") != "me":
            rep.err(m.get("id", "?"),
                    "read_status pada pesan bukan `me`")
        if m.get("sender") == "me" and m.get("type") in tick_types \
                and i < last_them_idx:
            if m.get("read_status") != "read":
                rep.err(m.get("id", "?"),
                        "pesan `me` sebelum balasan `them` terakhir wajib "
                        "read_status=read (hukum centang monoton)")

    # --- kewajaran jeda waktu aksi fisik (v16.7: jalan mengecek lokasi / memotret bukti tidak instan 0 menit)
    move_words = ("cek ke ", "ngecek ke", "jalan ke", "naik ke", "turun ke", "ke lantai", "ke depan", "ke ruang", "ke kamar", "ke gudang", "fotoin")
    for idx_m in range(len(flat) - 1):
        cur_m, nxt_m = flat[idx_m], flat[idx_m + 1]
        ct_low = (cur_m.get("content") or "").lower()
        nxt_ct = (nxt_m.get("content") or "").strip()
        if any(mw in ct_low for mw in move_words) and not nxt_ct.startswith("*"):
            if cur_m.get("timestamp") and nxt_m.get("timestamp"):
                gap_m = to_minutes(nxt_m["timestamp"]) - to_minutes(cur_m["timestamp"])
                if 0 <= gap_m < 2 and nxt_m.get("sender") == cur_m.get("sender"):
                    rep.warn(nxt_m.get("id", "?"), f"aksi fisik ('{ct_low[:28]}...') dibalas pengirim yang sama dalam {gap_m} menit — wajib jeda realistis >= 2-5 menit")

    # --- kuota typo: koreksi `*` tepat 1-2, berurutan sesudah bubble
    #     pengirim yang sama (riwayat dikecualikan dari kuota)
    corrections = []
    for i, m in enumerate(flat):
        c = (m.get("content") or "").strip()
        if m.get("type") == "text" and c.startswith("*") and len(c) > 1:
            corrections.append((i, m))
    if not (1 <= len(corrections) <= 2):
        rep.err("typo", f"ditemukan {len(corrections)} koreksi typo `*` "
                        "per episode (wajib tepat 1-2)")
    for i, m in corrections:
        prev = flat[i - 1] if i > 0 else None
        if prev is None or prev.get("sender") != m.get("sender"):
            rep.err(m.get("id", "?"),
                    "koreksi `*` tidak tepat sesudah bubble pengirim yang sama")

    # --- reply_to: jumlah & target valid
    replies = [m for _, m in scene if m.get("reply_to")]
    if len(replies) == 0:
        rep.err("reply_to", "tidak ada reply_to dalam episode (wajib 1-2x)")
    elif len(replies) > 2:
        rep.warn("reply_to", f"reply_to {len(replies)}x (anjuran 1-2x)")
    for m in replies:
        target = (m.get("reply_to") or {}).get("target_id")
        if target not in ids:
            rep.err(m.get("id", "?"),
                    f"reply_to.target_id '{target}' tidak ditemukan")

    # --- bubble image <= budget
    n_img = sum(1 for _, m in scene if m.get("type") == "image")
    if n_img > max_images:
        rep.err("budget", f"{n_img} bubble image melebihi budget "
                          f"{max_images} gambar/cerita")

    # --- image_brief_id bebas kata kunci wajib (D-03)
    for _, m in scene:
        if m.get("type") == "image":
            brief = (m.get("image_brief_id") or "").lower()
            for marker in KEYWORD_BLOCK_MARKERS:
                if marker in brief:
                    rep.err(m.get("id", "?"),
                            "image_brief_id memuat rangkaian kata kunci "
                            "wajib Visual Evidence — brief harus deskripsi "
                            "adegan saja (D-03)")

    # --- hook slide 1 <= 12 kata
    if slides:
        ov = slides[0].get("overlay_text") or {}
        text = ov.get("text") or ""
        if text and len(text.split()) > 12:
            rep.err("slide 1", f"hook overlay {len(text.split())} kata "
                               "(maks 12)")

    # --- daftar hitam harfiah pada semua teks bubble adegan utama
    for _, m in scene:
        c = (m.get("content") or "").lower()
        for phrase in BLACKLIST_LITERAL:
            if phrase in c:
                rep.err(m.get("id", "?"),
                        f"frasa daftar hitam harfiah: '{phrase}'")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--script", default=str(
        ROOT / "samples" / "KAS-001" / "script.json"))
    ap.add_argument("--max-images", type=int, default=2)
    args = ap.parse_args()

    try:
        script = json.loads(Path(args.script).read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as e:
        print(f"ERROR: tidak bisa membaca script {args.script}: {e}")
        return 1
    rep = Report()
    check_schema(script, rep)
    check_mechanics(script, rep, args.max_images)

    meta = script.get("story_meta", {})
    print(f"script_lint — {meta.get('story_id', '?')} "
          f"Part {meta.get('part_number', '?')} "
          f"({len(script.get('slides', []))} slide)")
    for w in rep.warnings:
        print(f"  PERINGATAN: {w}")
    for e in rep.errors:
        print(f"  ERROR: {e}")
    if rep.errors:
        print(f"HASIL: GAGAL — {len(rep.errors)} error, "
              f"{len(rep.warnings)} peringatan")
        return 1
    print(f"HASIL: LULUS — 0 error, {len(rep.warnings)} peringatan")
    return 0


if __name__ == "__main__":
    sys.exit(main())
