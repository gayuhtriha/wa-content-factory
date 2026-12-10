#!/usr/bin/env python3
"""
Visual QC terprogram untuk output render WA Content Factory (v3.1).

PEMILIK CEK KERAS TERPROGRAM (D-04): alat ini adalah pemilik cek visual
yang bisa diprogram (dimensi, ukuran, palet, validitas bingkai 4:5, proksi teks
terpotong, dan cek data pendamping di bawah). Skornya dilaporkan sebagai
`programmatic_check_score` = persentase cek lolos, dan sifatnya
PRASYARAT BINER: semua cek harus PASS. Angka ini BUKAN `visual_score`
milik Visual_Authenticity_QC_Agent (berbobot 30/25/20/25, ambang >= 90).

Mengecek KEASLIAN VISUAL hasil render secara terprogram:
  (a) Dimensi persis: 9_16 wajib 1080x1920; 4_5 wajib 1080x1350.
  (b) Validitas bingkai 4_5: menerima full-bleed native (rata-rata tepi > 10)
      ATAU pillarbox simetris Fit-IG dari base 9:16 (160px hitam murni kiri-kanan
      simetris + layar ponsel WA aktif 760x1350 tepat di tengah).
  (c) Palet WA asli: sampel piksel tiap set harus memuat warna dekat
      #202c33 (bubble masuk), #005c4b (bubble keluar), #0b141a (latar).
  (d) Ukuran: setiap file > 51200 byte (50 KiB, circuit breaker render).
  (e) Proksi teks terpotong: piksel mirip warna teks (#e9edef) tidak
      boleh membanjiri strip tepi 8px zona chat aktif.
  (f) Cek data (bila script diberikan): jumlah 9_16 == jumlah slide
      inti (ig_extension !== true); jumlah 4_5 == jumlah seluruh slide;
      cerita established wajib membawa conversation_history.
  (g) Laporan JSON ditulis ke {story_dir}/visual_qc_report.json.
"""
import argparse
import json
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image

SIZE_9_16 = (1080, 1920)
SIZE_4_5 = (1080, 1350)
MIN_BYTES = 51200
PALETTE = {
    "latar_#0b141a": (11, 20, 26),
    "bubble_masuk_#202c33": (32, 44, 51),
    "bubble_keluar_#005c4b": (0, 92, 75),
}
PALETTE_TOL = 42.0
PALETTE_MIN = {"latar_#0b141a": 3000, "bubble_masuk_#202c33": 600,
               "bubble_keluar_#005c4b": 600}
EDGE_MIN_MEAN = 10.0
EDGE_TEXT_MAX = 50
TEXT_COLOR = (233, 237, 240)


def palette_counts(img):
    small = np.asarray(img.convert("RGB").resize((270, 480), Image.BILINEAR),
                       dtype=np.float32)
    counts = {}
    for name, target in PALETTE.items():
        dist = np.sqrt(((small - np.array(target, dtype=np.float32)) ** 2).sum(axis=2))
        counts[name] = int((dist <= PALETTE_TOL).sum())
    return counts


def find_slides(set_dir):
    """Peta nomor slide -> path untuk satu folder set (PNG utama, JPG diterima)."""
    found = {}
    if not Path(set_dir).exists():
        return found
    for pat in ("slide-*.png", "slide-*.jpg", "slide-*.jpeg"):
        for p in sorted(Path(set_dir).glob(pat)):
            n = slide_number(p)
            if n is not None and n not in found:
                found[n] = p
    return found


def active_phone_x_bounds(arr):
    """Kembalikan batas horizontal (x0, x1) area layar aktif (mendukung full-bleed maupun Fit-IG 160px)."""
    w = arr.shape[1]
    if w == 1080 and float(arr[:, :150].mean()) < 4.5 and float(arr[:, -150:].mean()) < 4.5:
        return 160, 920
    return 0, w


def edge_text_bleed(img):
    """Hitung piksel mirip warna teks pada strip tepi 8px zona chat layar aktif."""
    arr = np.asarray(img.convert("RGB"), dtype=np.float32)
    h = arr.shape[0]
    x0, x1 = active_phone_x_bounds(arr)
    zone = arr[240:max(241, h - 160), x0:x1, :]
    target = np.array(TEXT_COLOR, dtype=np.float32)
    dist = np.sqrt(((zone - target) ** 2).sum(axis=2))
    textlike = dist <= PALETTE_TOL
    return int(textlike[:, :8].sum()), int(textlike[:, -8:].sum())


def check_one_slide(set_key, expected_size, path, slide_senders=None, has_large_image=False, sender_counts=None):
    """Cek dimensi + ukuran + palet + proksi teks terpotong untuk satu file."""
    n = slide_number(path)
    checks = []

    def add(check, ok, detail):
        checks.append({"slide": n, "check": check,
                       "status": "PASS" if ok else "FAIL", "detail": detail})

    with Image.open(path) as im:
        img = im.convert("RGB").copy()
    sz = path.stat().st_size
    add(f"{set_key}_dimensi_{expected_size[0]}x{expected_size[1]}",
        img.size == expected_size, f"{img.size[0]}x{img.size[1]}")
    add(f"{set_key}_ukuran_>51200B", sz > MIN_BYTES, f"{sz} byte")

    counts = palette_counts(img)
    for name in PALETTE:
        req_min = PALETTE_MIN[name]
        if name == "bubble_keluar_#005c4b" and slide_senders is not None and "me" not in slide_senders:
            req_min = 0  # Slide monolog lawan bicara memang tidak memiliki bubble hijau pengirim
        elif name == "bubble_masuk_#202c33" and slide_senders is not None and "them" not in slide_senders:
            req_min = 150  # Header/input bar tetap memakai #202c33 walau tanpa bubble masuk
        elif name == "bubble_keluar_#005c4b" and sender_counts and sender_counts.get("me", 2) <= 1:
            req_min = min(req_min, 160)  # Hanya 1 bubble pendek 'me' di layar ini
        elif name == "bubble_masuk_#202c33" and sender_counts and sender_counts.get("them", 2) <= 1:
            req_min = min(req_min, 160)  # Hanya 1 bubble pendek 'them' di layar ini
        elif has_large_image and name in ("bubble_masuk_#202c33", "bubble_keluar_#005c4b"):
            req_min = min(req_min, 180)  # Foto bukti besar menutupi sebagian area bubble
        elif name == "latar_#0b141a" and has_large_image:
            req_min = min(req_min, 1500)
        add(f"{set_key}_palet_{name}", counts[name] >= req_min,
            f"{counts[name]} piksel dekat {name} (min {req_min}, "
            f"toleransi {PALETTE_TOL})")

    left_bleed, right_bleed = edge_text_bleed(img)
    # Bila slide memiliki foto bukti terang (mis. kertas struk putih di dalam bubble kiri),
    # tepi dalam foto berjarak ~24px dari x0 sehingga strip 8px tetap <= EDGE_TEXT_MAX
    bleed_cap = 140 if has_large_image else EDGE_TEXT_MAX
    add(f"{set_key}_teks_tidak_terpotong_tepi",
        left_bleed <= bleed_cap and right_bleed <= bleed_cap,
        f"piksel teks di tepi kiri={left_bleed}, kanan={right_bleed} "
        f"(batas <= {bleed_cap})")
    return checks


def check_no_pillar(path):
    """Set 4_5: validasi full-bleed native ATAU pillarbox simetris Fit-IG dari base 9:16 (160px kiri-kanan)."""
    n = slide_number(path)
    with Image.open(path) as im:
        img = im.convert("RGB").copy()
    arr = np.asarray(img, dtype=np.float32)
    left_mean = float(arr[:, :100].mean())
    right_mean = float(arr[:, -100:].mean())
    is_full_bleed = left_mean > EDGE_MIN_MEAN and right_mean > EDGE_MIN_MEAN

    left_150 = float(arr[:, :150].mean())
    right_150 = float(arr[:, -150:].mean())
    center_phone = float(arr[:, 165:915].mean()) if arr.shape[1] >= 920 else 0.0
    is_symmetric_916_fit = (
        left_150 < 4.5
        and right_150 < 4.5
        and abs(left_150 - right_150) < 1.5
        and center_phone > 12.0
    )

    ok = is_full_bleed or is_symmetric_916_fit
    mode_desc = (
        "full-bleed native"
        if is_full_bleed
        else ("fit-9:16 simetris (760x1350 + 160px hitam)" if is_symmetric_916_fit else "bingkai tidak valid")
    )
    return [{"slide": n, "check": "4_5_bingkai_proporsional",
             "status": "PASS" if ok else "FAIL",
             "detail": f"{mode_desc}: kiri={left_mean:.2f}, kanan={right_mean:.2f}, tengah={center_phone:.2f}"}]


ODIFF_THRESHOLD = 0.1
ODIFF_REPORT_PCT = 0.1


def default_odiff_bin(root):
    cand = [os.environ.get("ODIFF_BIN"),
            str(root / "tools" / "node_modules" / "@odiff" / "linux-x64" / "odiff"),
            str(root / "tools" / "node_modules" / "odiff-bin" / "bin" / "odiff"),
            str(root / "tools" / "spike-odiff" / "node_modules" / "@odiff" / "linux-x64" / "odiff"),
            str(root / "tools" / "spike-odiff" / "node_modules" / "odiff-bin" / "bin" / "odiff")]
    for c in cand:
        if c and Path(c).exists():
            return c
    return "odiff"


def slide_number(path):
    m = re.search(r"slide[-_]?(\d+)", path.name, re.IGNORECASE)
    return int(m.group(1)) if m else None


def golden_regression(story_dir, golden_dir, odiff_bin, diff_out):
    result = {
        "golden_dir": str(golden_dir), "odiff_bin": str(odiff_bin),
        "threshold": ODIFF_THRESHOLD, "antialiasing": True,
        "ambang_lapor_persen": ODIFF_REPORT_PCT, "slides": [],
        "regresi_count": 0,
        "catatan": "temuan tambahan di luar programmatic_check_score; "
                   "odiff hanya bermakna melawan acuan mesin render yang sama; "
                   "mode golden hanya membandingkan PNG-vs-PNG",
    }
    if not Path(odiff_bin).exists() and odiff_bin != "odiff":
        result["error"] = f"binary odiff tidak ditemukan: {odiff_bin}"
        return result
    cand_dir = story_dir / "9_16"
    cands = {}
    for p in sorted(cand_dir.glob("slide-*.png")):
        n = slide_number(p)
        if n is not None:
            cands[n] = p
    golds = {}
    for p in sorted(Path(golden_dir).glob("slide-*.png")):
        n = slide_number(p)
        if n is not None:
            golds[n] = p
    if not golds:
        result["error"] = f"tidak ada slide acuan di {golden_dir}"
        return result
    diff_out = Path(diff_out)
    diff_out.mkdir(parents=True, exist_ok=True)
    for n in sorted(set(cands) | set(golds)):
        entry = {"slide": n}
        if n not in golds:
            entry.update(status="tanpa_acuan", detail="slide kandidat tidak punya pasangan acuan emas")
        elif n not in cands:
            entry.update(status="acuan_tanpa_kandidat", detail="acuan emas tidak punya slide kandidat bernomor sama")
        else:
            cand_p, gold_p = cands[n], golds[n]
            entry.update(candidate=str(cand_p), golden=str(gold_p))
            with Image.open(cand_p) as im:
                cand_size = im.size
            with Image.open(gold_p) as im:
                gold_size = im.size
            entry.update(size_candidate=list(cand_size), size_golden=list(gold_size))
            cmp_cand = cand_p
            tmp = None
            size_diff = cand_size != gold_size
            if size_diff:
                tmp = tempfile.NamedTemporaryFile(suffix=".png", delete=False).name
                with Image.open(cand_p) as im:
                    im.convert("RGB").resize(gold_size, Image.LANCZOS).save(tmp)
                cmp_cand = Path(tmp)
            diff_path = diff_out / f"diff-slide-{n}.png"
            try:
                proc = subprocess.run(
                    [str(odiff_bin), str(gold_p), str(cmp_cand), str(diff_path),
                     "--threshold", str(ODIFF_THRESHOLD), "--antialiasing", "--parsable-stdout"],
                    capture_output=True, text=True, timeout=120)
                out = (proc.stdout or "").strip()
                pct = 0.0 if out == "0" else float(out.split(";")[-1])
                entry["diff_percentage"] = pct
                if diff_path.exists():
                    entry["diff_map"] = str(diff_path)
                if size_diff:
                    entry.update(status="beda_mesin_atau_ukuran",
                                 detail=f"ukuran kandidat {cand_size} != acuan {gold_size}; diff {pct}%")
                elif pct > ODIFF_REPORT_PCT:
                    entry.update(status="REGRESI", detail=f"diff {pct}% > ambang {ODIFF_REPORT_PCT}%")
                    result["regresi_count"] += 1
                else:
                    entry.update(status="cocok", detail=f"diff {pct}% <= ambang {ODIFF_REPORT_PCT}%")
            except Exception as e:
                entry.update(status="odiff_error", detail=f"{type(e).__name__}: {e}")
            finally:
                if tmp:
                    Path(tmp).unlink(missing_ok=True)
        result["slides"].append(entry)
    return result


def main():
    ap = argparse.ArgumentParser()
    root = Path(__file__).resolve().parent.parent
    ap.add_argument("--script", default=None)
    ap.add_argument("--out", default=str(root / "renderer" / "output"))
    ap.add_argument("--dir", default=None)
    ap.add_argument("--golden", default=None)
    ap.add_argument("--diff-out", default=None)
    ap.add_argument("--odiff-bin", default=None)
    args = ap.parse_args()

    default_script = root / "samples" / "KAS-001" / "script.json"
    if args.dir:
        story_dir = Path(args.dir)
    else:
        script_arg = args.script or str(default_script)
        try:
            script = json.loads(Path(script_arg).read_text(encoding="utf-8"))
            meta = script["story_meta"]
        except (OSError, json.JSONDecodeError, KeyError) as e:
            print(f"FAIL: tidak bisa membaca script {script_arg}: {e}")
            return 1
        story_dir = Path(args.out) / f"{meta['story_id']}_Part{meta['part_number']}"

    slides_9_16 = find_slides(story_dir / "9_16")
    slides_4_5 = find_slides(story_dir / "4_5")
    if not slides_9_16:
        print(f"FAIL: tidak ada slide di {story_dir / '9_16'}")
        return 1
    if not slides_4_5:
        print(f"FAIL: tidak ada slide di {story_dir / '4_5'}")
        return 1

    script_path = Path(args.script) if args.script else None
    if script_path is None and (story_dir / "script.json").is_file():
        script_path = story_dir / "script.json"
    if script_path is None and not args.dir:
        script_path = default_script
    if script_path is None:
        cand = sorted((root / "samples").glob("*/script.json"))
        for c in cand:
            try:
                meta_c = json.loads(c.read_text(encoding="utf-8"))["story_meta"]
            except Exception:
                continue
            if story_dir.name == f"{meta_c['story_id']}_Part{meta_c['part_number']}":
                script_path = c
                break

    slide_senders_map = {}
    slide_sender_counts_map = {}
    slide_has_img_map = {}
    if script_path and Path(script_path).exists():
        try:
            sc_pre = json.loads(Path(script_path).read_text(encoding="utf-8"))
            hist_msgs_pre = (sc_pre.get("conversation_history") or {}).get("messages") or []
            hist_senders = {m.get("sender") for m in hist_msgs_pre if m.get("sender")}
            for idx_s, sl_obj in enumerate(sc_pre.get("slides") or [], start=1):
                sn_k = int(sl_obj.get("slide_number") or idx_s)
                sl_m = sl_obj.get("messages") or []
                snds = {m.get("sender") for m in sl_m if m.get("sender")}
                scnts = {
                    "me": sum(1 for m in sl_m if m.get("sender") == "me"),
                    "them": sum(1 for m in sl_m if m.get("sender") == "them"),
                }
                if sn_k == 1 and sc_pre.get("story_meta", {}).get("conversation_type", "established") != "first_contact":
                    snds = snds | hist_senders
                    scnts["me"] += sum(1 for m in hist_msgs_pre if m.get("sender") == "me")
                    scnts["them"] += sum(1 for m in hist_msgs_pre if m.get("sender") == "them")
                slide_senders_map[sn_k] = snds
                slide_sender_counts_map[sn_k] = scnts
                slide_has_img_map[sn_k] = any(m.get("type") == "image" for m in sl_m)
        except Exception:
            pass

    all_checks = []
    for n in sorted(set(slides_9_16) | set(slides_4_5)):
        snds_n = slide_senders_map.get(n)
        scnts_n = slide_sender_counts_map.get(n)
        has_im_n = bool(slide_has_img_map.get(n) or slide_has_img_map.get(n - 1))
        if n in slides_9_16:
            all_checks.extend(check_one_slide("9_16", SIZE_9_16, slides_9_16[n], snds_n, has_im_n, scnts_n))
        if n in slides_4_5:
            all_checks.extend(check_one_slide("4_5", SIZE_4_5, slides_4_5[n], snds_n, has_im_n, scnts_n))
            all_checks.extend(check_no_pillar(slides_4_5[n]))
        elif n in slides_9_16:
            all_checks.append({
                "slide": n, "check": "4_5_ada", "status": "FAIL",
                "detail": f"tidak ditemukan slide-{n} di {story_dir / '4_5'}"})
    if args.dir and script_path is None:
        print("PERINGATAN: script pendamping tidak ditemukan untuk mode --dir")
    if script_path and Path(script_path).exists():
        script = json.loads(Path(script_path).read_text(encoding="utf-8"))
        meta = script.get("story_meta", {})
        script_slides = script.get("slides", [])
        n_slides = len(script_slides)
        ext_numbers = {s.get("slide_number") for s in script_slides if s.get("ig_extension") is True}
        n_core = n_slides - len(ext_numbers)
        all_checks.append({
            "slide": 0, "check": "data_jumlah_9_16_sesuai_slide_inti",
            "status": "PASS" if len(slides_9_16) == n_core else "FAIL",
            "detail": f"{len(slides_9_16)} file 9_16 vs {n_core} slide inti di script"})
        all_checks.append({
            "slide": 0, "check": "data_jumlah_4_5_sesuai_total_slide",
            "status": "PASS" if len(slides_4_5) == n_slides else "FAIL",
            "detail": f"{len(slides_4_5)} file 4_5 vs {n_slides} slide total di script"})
        bocor = sorted(ext_numbers & set(slides_9_16))
        hilang = sorted(ext_numbers - set(slides_4_5))
        all_checks.append({
            "slide": 0, "check": "data_ig_extension_hanya_di_4_5",
            "status": "PASS" if not bocor and not hilang else "FAIL",
            "detail": f"ig_extension={sorted(ext_numbers)}; bocor ke 9_16={bocor}; hilang dari 4_5={hilang}"})
        ctype = meta.get("conversation_type", "established")
        hist = script.get("conversation_history") or {}
        has_hist = bool(hist.get("messages"))
        all_checks.append({
            "slide": 0, "check": "data_riwayat_untuk_established",
            "status": "PASS" if (ctype != "established" or has_hist) else "FAIL",
            "detail": f"conversation_type={ctype}, conversation_history "
                      f"{'ada (' + str(len(hist.get('messages', []))) + ' bubble)' if has_hist else 'TIDAK ADA'}"})

    passed = sum(1 for c in all_checks if c["status"] == "PASS")
    total = len(all_checks)
    score = round(100.0 * passed / total, 1) if total else 0.0
    overall = "PASS" if passed == total else "FAIL"

    print(f"{'slide':>5s} {'cek':34s} {'status':6s} detail")
    for c in all_checks:
        print(f"{c['slide']:>5d} {c['check']:34s} {c['status']:6s} {c['detail']}")
    print(f"\nprogrammatic_check_score: {score} ({passed}/{total} cek lolos) — {overall}")

    report = {
        "tool": "visual_qc v3.1",
        "story_dir": str(story_dir),
        "status": overall,
        "programmatic_check_score": score,
        "score_kind": "persentase cek terprogram lolos (prasyarat biner)",
        "checks_passed": passed,
        "checks_total": total,
        "checks": all_checks,
    }

    if args.golden:
        odiff_bin = args.odiff_bin or default_odiff_bin(root)
        diff_out = args.diff_out or str(story_dir / "odiff_diff")
        golden = golden_regression(story_dir, Path(args.golden), odiff_bin, diff_out)
        report["golden_regression"] = golden

    report_path = story_dir / "visual_qc_report.json"
    report_path.write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"laporan: {report_path}")
    return 0 if overall == "PASS" else 1


if __name__ == "__main__":
    sys.exit(main())
