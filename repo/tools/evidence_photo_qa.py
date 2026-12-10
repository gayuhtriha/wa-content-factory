#!/usr/bin/env python3
"""Gerbang QA Forensik Khusus Foto Bukti & Avatar Anti-AI (`tools/evidence_photo_qa.py`).

Menahan foto bukti chat maupun foto profil kontak agar TIDAK LOLOS apabila terlalu
terlihat buatan AI, melalui 2 lapis pemeriksaan:
  - Lapis 1 (Deterministik Sinyal & Optik Piksel, 0 token, < 0.2 dtk):
      1. Validasi eksposur & rentang dinamis (tolak gambar kosong/putih/hitam mati).
      2. Deteksi saturasi neon/sinematik CGI berlebih (`p95_saturation` & `mean_saturation`).
      3. Deteksi permukaan plastik/lilin khas render AI (`midtone_microtexture_energy` terlalu rata
         dibanding tepi tajam kartun).
      4. Deteksi bokeh dangkal DSLR palsu (`center_vs_border_focus_ratio` ekstrem pada lensa HP 24mm).
  - Lapis 2 (Rubrik Vision Adversarial Anti-AI di `gemini_client.py` / `dag_runner.py`, ambang keras >= 85):
      8 Veto Merah Otomatis (1 saja terdeteksi -> REJECT & regenerasi paksa dengan bedah prompt):
        1. GIBBERISH_AI_TEXT (huruf keriting/bahasa alien pada struk, layar, papan, kemasan close-up)
        2. ANATOMY_OR_OBJECT_MUTATION (jari cacat/meleleh, benda menyatu tidak logis)
        3. PLASTIC_SKIN_OR_CGI_SURFACE (kulit lilin, tembok/kayu mulus 3D render tanpa pori/lecet nyata)
        4. FAKE_STUDIO_OR_CINEMATIC_LIGHTING (bokeh DSLR palsu, teal-orange film, kabut dramatis)
        5. EXPLICIT_MONSTER_OR_CARTOON_GHOST (hantu eksplisit ala poster film)
        6. NON_INDONESIAN_ARCHITECTURE_MISMATCH (interior/jalanan Barat yang bertabrakan konteks Indonesia)
        7. HISTORICAL_ART_OR_WATERMARK (lukisan, cetakan arsip tua, kolase, watermark generator)
        8. CONTEXT_MISMATCH (isi foto tidak nyambung dengan dialog slide)

Pemakaian CLI mandiri:
  python3 tools/evidence_photo_qa.py --image path/ke/foto.jpg [--grade clear_handheld]
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any

import numpy as np
from PIL import Image

AI_VETO_FLAGS = (
    "GIBBERISH_AI_TEXT",
    "ANATOMY_OR_OBJECT_MUTATION",
    "PLASTIC_SKIN_OR_CGI_SURFACE",
    "FAKE_STUDIO_OR_CINEMATIC_LIGHTING",
    "EXPLICIT_MONSTER_OR_CARTOON_GHOST",
    "NON_INDONESIAN_ARCHITECTURE_MISMATCH",
    "HISTORICAL_ART_OR_WATERMARK",
    "CONTEXT_MISMATCH",
)


def _rgb_to_saturation(arr_rgb: np.ndarray) -> np.ndarray:
    """Hitung kanal saturasi HSV [0..1] secara vektorisasi."""
    norm = arr_rgb / 255.0
    cmax = norm.max(axis=2)
    cmin = norm.min(axis=2)
    delta = cmax - cmin
    sat = np.zeros_like(cmax, dtype=np.float32)
    mask = cmax > 1e-5
    sat[mask] = delta[mask] / cmax[mask]
    return sat


def _laplacian_energy(gray: np.ndarray) -> float:
    """Energi frekuensi tinggi (ketajaman & mikro-tekstur lokal) via operator Laplacian diskrit."""
    if gray.shape[0] < 6 or gray.shape[1] < 6:
        return 0.0
    lap = (
        -4.0 * gray[1:-1, 1:-1]
        + gray[:-2, 1:-1]
        + gray[2:, 1:-1]
        + gray[1:-1, :-2]
        + gray[1:-1, 2:]
    )
    return float(np.mean(np.abs(lap)))


def run_signal_forensics_qa(
    image_path: str | Path,
    *,
    camera_grade: str = "clear_handheld",
) -> dict[str, Any]:
    """Lapis 1: Pemeriksaan sinyal optik deterministik untuk menolak gambar sintetik/CGI mencolok."""
    p = Path(image_path)
    if not p.is_file():
        return {
            "passed": False,
            "signal_score": 0,
            "flags": ["FILE_MISSING"],
            "metrics": {},
            "repair_hint": "Berkas gambar tidak ditemukan; bangkitkan ulang.",
        }

    try:
        with Image.open(p) as im:
            rgb = im.convert("RGB")
            w, h = rgb.size
            # Normalisasi ukuran analisis agar metrik frekuensi konsisten lintas resolusi
            sample = rgb.resize((512, max(384, int(round(512 * h / max(1, w))))), Image.Resampling.BILINEAR)
    except Exception as exc:
        return {
            "passed": False,
            "signal_score": 0,
            "flags": [f"CORRUPT_IMAGE:{exc}"],
            "metrics": {},
            "repair_hint": "Berkas gambar rusak; bangkitkan ulang.",
        }

    arr = np.asarray(sample, dtype=np.float32)
    gray = 0.299 * arr[:, :, 0] + 0.587 * arr[:, :, 1] + 0.114 * arr[:, :, 2]
    sat = _rgb_to_saturation(arr)

    mean_luma = float(gray.mean())
    std_luma = float(gray.std())
    mean_sat = float(sat.mean())
    p95_sat = float(np.percentile(sat, 95))

    sh, sw = gray.shape
    center_patch = gray[sh // 4 : (3 * sh) // 4, sw // 4 : (3 * sw) // 4]
    top_band = gray[: sh // 5, :]
    bot_band = gray[(4 * sh) // 5 :, :]
    left_band = gray[:, : sw // 5]
    right_band = gray[:, (4 * sw) // 5 :]

    center_energy = _laplacian_energy(center_patch)
    border_energies = [
        _laplacian_energy(b)
        for b in (top_band, bot_band, left_band, right_band)
        if float(b.std()) > 8.0  # Hanya nilai tepi yang tidak gelap gulita murni
    ]
    border_energy = float(np.mean(border_energies)) if border_energies else center_energy
    focus_ratio = round(center_energy / max(0.35, border_energy), 2)

    # Mikro-tekstur pada area non-tepi (midtone permukaan tembok/lantai/kulit):
    # Render CGI/kartun sering memiliki gradien sangat licin (residual < 0.85) namun tepi garis sangat tajam.
    gx = np.abs(gray[:, 1:] - gray[:, :-1])
    flat_mask = gx < 12.0
    micro_texture = float(gx[flat_mask].mean()) if flat_mask.any() else 0.0

    flags: list[str] = []
    repairs: list[str] = []
    penalties = 0

    if w < 240 or h < 240:
        flags.append("LOW_RESOLUTION")
        penalties += 40
    if mean_luma > 236.0 or mean_luma < 6.0 or std_luma < 12.0:
        flags.append("INVALID_EXPOSURE_OR_BLANK")
        penalties += 45
        repairs.append("Use balanced realistic indoor or street ambient exposure with visible midtone detail.")

    # Cek warna neon / oversaturasi khas gambar AI sinematik
    if mean_sat > 0.62 and p95_sat > 0.90:
        flags.append("NEON_CGI_OVERSATURATION")
        penalties += 30
        repairs.append("Desaturate to natural neutral Indonesian smartphone white balance; remove neon/cinematic color cast.")

    # Cek permukaan plastik/lilin terlalu mulus (kecuali mode dim_lowlight_zoom yang memang lembut)
    min_micro = 0.52 if camera_grade == "dim_lowlight_zoom" else 0.72
    if micro_texture < min_micro and center_energy < 2.2:
        flags.append("PLASTIC_CGI_SMOOTHNESS")
        penalties += 28
        repairs.append("Add real-world surface micro-imperfections (dust, wall scuffs, tile grout, natural fabric/skin pores) instead of smooth 3D surfaces.")

    # Cek bokeh DSLR palsu ekstrem pada lensa HP 24mm
    if border_energies and focus_ratio > 9.5 and camera_grade != "hurried_motion":
        flags.append("FAKE_DSLR_SHALLOW_BOKEH")
        penalties += 30
        repairs.append("Enforce 24mm smartphone deep depth of field (f/8 equivalent): keep background walls, floor tiles, and objects in sharp realistic focus with ZERO blurred background bokeh.")

    signal_score = max(0, 100 - penalties)
    return {
        "passed": len(flags) == 0 and signal_score >= 85,
        "signal_score": signal_score,
        "flags": flags,
        "metrics": {
            "width": w,
            "height": h,
            "mean_luma": round(mean_luma, 2),
            "std_luma": round(std_luma, 2),
            "mean_saturation": round(mean_sat, 3),
            "p95_saturation": round(p95_sat, 3),
            "center_energy": round(center_energy, 3),
            "border_energy": round(border_energy, 3),
            "center_border_focus_ratio": focus_ratio,
            "surface_micro_texture": round(micro_texture, 3),
        },
        "repair_hint": " ".join(repairs).strip(),
    }


def build_anti_ai_repair_directive(flags: list[str], auditor_repair_note: str = "") -> str:
    """Susun instruksi bedah prompt spesifik berdasarkan jenis cacat AI yang terdeteksi."""
    directives: list[str] = []
    flag_set = {str(f).upper() for f in (flags or [])}

    if "GIBBERISH_AI_TEXT" in flag_set:
        directives.append(
            "CRITICAL FIX FOR TEXT: Pull camera back to 95-120cm wide environmental 24mm view! "
            "NEVER show close-up printed paper, receipts, screens, or signs with visible text lines. "
            "If a paper slip/receipt is part of the scene, show it tiny, crumpled, or folded face-down blank white "
            "inside a half-open drawer or tucked under keys/mug so ZERO letters or numbers exist in the image."
        )
    if "FAKE_STUDIO_OR_CINEMATIC_LIGHTING" in flag_set or "FAKE_DSLR_SHALLOW_BOKEH" in flag_set:
        directives.append(
            "CRITICAL FIX FOR OPTICS & WHITE BALANCE: Keep entire room from foreground floor tiles to far back wall completely "
            "sharp at f/11 on a 24mm smartphone camera! Illuminate evenly with an ordinary neutral warm-white home ceiling LED "
            "bulb and natural true-to-life smartphone auto white balance with warm cream plaster walls and plain ceramic tiles."
        )
    if "PLASTIC_SKIN_OR_CGI_SURFACE" in flag_set or "PLASTIC_CGI_SMOOTHNESS" in flag_set:
        directives.append(
            "CRITICAL FIX FOR TEXTURE: Avoid close-up faces/hands if skin looked waxy; show lived-in Indonesian room "
            "surfaces with real dust, cement grout lines between 40x40cm ceramic tiles, wall scuffs, and ordinary clutter."
        )
    if "ANATOMY_OR_OBJECT_MUTATION" in flag_set:
        directives.append(
            "CRITICAL FIX FOR ANATOMY: Remove hands/fingers holding the object! Place the object naturally flat on a "
            "wooden/HPL desk, chair, or ceramic floor instead of being held by a hand."
        )
    if "EXPLICIT_MONSTER_OR_CARTOON_GHOST" in flag_set:
        directives.append(
            "CRITICAL FIX FOR SUBTLETY: Remove any visible figure/face/monster! Show an empty ordinary dark Indonesian "
            "space with at most a tiny ambiguous shadow edge or ajar door."
        )
    if "NON_INDONESIAN_ARCHITECTURE_MISMATCH" in flag_set:
        directives.append(
            "CRITICAL FIX FOR INDONESIA SETTING: Replace western room elements with authentic Indonesian ceramic tile "
            "floors, painted cement walls, local plastic switch, tropical wooden door, or Indonesian street elements."
        )
    if "CONTEXT_MISMATCH" in flag_set:
        directives.append(
            "CRITICAL FIX FOR SUBJECT VISIBILITY: Start `english_camera_scene` immediately with the exact primary physical "
            "clue object(s) mentioned in the WhatsApp chat dialogue, placing them prominently in plain sight in the center-foreground "
            "at 100cm distance inside an ordinary Indonesian room!"
        )
    if auditor_repair_note:
        # Cegah paradoks apabila auditor meminta huruf terbaca tajam pada generator difusi
        low_note = auditor_repair_note.lower()
        if "GIBBERISH_AI_TEXT" not in flag_set and not any(
            bad_w in low_note for bad_w in ("legible", "readable", "close-up", "macro", "sharply focused text")
        ):
            clean_note = auditor_repair_note.strip()
            for bad_tok in ("bokeh", "BOKEH", "Bokeh", "DSLR", "dslr", "cinematic", "Cinematic", "CGI", "cgi", "studio lighting"):
                clean_note = clean_note.replace(bad_tok, "sharp 24mm phone view")
            directives.append(f"Auditor fix: {clean_note}")
    return " ".join(directives).strip()


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="QA Sinyal Forensik Anti-AI untuk Foto Bukti")
    ap.add_argument("--image", required=True, help="Path ke berkas foto bukti")
    ap.add_argument("--grade", default="clear_handheld", help="clear_handheld | hurried_motion | dim_lowlight_zoom")
    args = ap.parse_args(argv)
    res = run_signal_forensics_qa(args.image, camera_grade=args.grade)
    print(json.dumps(res, ensure_ascii=False, indent=2))
    return 0 if res["passed"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
