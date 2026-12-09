#!/usr/bin/env python3
"""Benchmark & Perbandingan Head-to-Head CI: Penggerak Playwright Web TheFake vs Renderer Internal.

Dijalankan pada GitHub Actions (`--mode compare-thefake`, 0 token Gemini, 0 tulis tabel stories,
0 pesan Telegram):
  1. Merender fixture lengkap `samples/KAS-001/script.json` (10 slide, mencakup conversation_history
     Kemarin->Hari ini, foto bukti + reply_to, typo *pantry + missed_call, voice_note 0:07 + deleted,
     dan reveal akhir) menggunakan KEDUA mesin:
       (a) `thefake` (`renderer/src/thefake_render.js` -> https://www.thefake.design headless Playwright)
       (b) `internal` (`renderer/src/render.js` -> `template.js` HTML/CSS internal)
  2. Menjalankan `tools/visual_qc.py` (Anchor A3) pada kedua hasil render untuk membandingkan skor
     terprogram, dimensi, palet warna, anti-bleed, dan ukuran berkas.
  3. Mengunggah slide kunci (Slide 1, 4, 6, 8, 10 untuk 4:5 serta Slide 1 untuk 9:16) dari kedua mesin
     ke bucket publik Supabase Storage `carousel-slides/compare-thefake/` agar dapat dibandingkan berdampingan.
"""
from __future__ import annotations

import json
from pathlib import Path
import subprocess
import sys
import tempfile
import time

REPO_ROOT = Path(__file__).resolve().parent.parent
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))
if str(REPO_ROOT / "tools") not in sys.path:
    sys.path.insert(0, str(REPO_ROOT / "tools"))

from engine.renderer_bridge import run_visual_qc
from engine.supabase_db import SupabaseRepository


def run_cli_engine(engine_name: str, script_path: Path, out_root: Path) -> tuple[float, dict]:
    cli_js = REPO_ROOT / "renderer" / "src" / "cli_render.js"
    t0 = time.time()
    proc = subprocess.run(
        [
            "node",
            str(cli_js),
            "--engine",
            engine_name,
            "--script",
            str(script_path),
            "--output",
            str(out_root),
            "--format",
            "jpeg",
            "--dry-run",
        ],
        capture_output=True,
        text=True,
        timeout=360,
        check=False,
    )
    elapsed = round(time.time() - t0, 2)
    if proc.returncode != 0:
        raise RuntimeError(f"Engine {engine_name} gagal (exit {proc.returncode}): {proc.stderr or proc.stdout}")
    last_line = proc.stdout.strip().splitlines()[-1]
    return elapsed, json.loads(last_line)


def main() -> int:
    script_path = REPO_ROOT / "samples" / "KAS-001" / "script.json"
    repo = SupabaseRepository()

    with tempfile.TemporaryDirectory(prefix="wacf_compare_") as tmp:
        tmp_root = Path(tmp)
        tf_root = tmp_root / "thefake"
        in_root = tmp_root / "internal"

        tf_sec, tf_res = run_cli_engine("thefake", script_path, tf_root)
        in_sec, in_res = run_cli_engine("internal", script_path, in_root)

        tf_dir = tf_root / "KAS-001_Part1"
        in_dir = in_root / "KAS-001_Part1"

        tf_vqc_ok, tf_vqc = run_visual_qc(tf_dir, script_path)
        in_vqc_ok, in_vqc = run_visual_qc(in_dir, script_path)

        uploaded: dict[str, dict[str, str]] = {"thefake": {}, "internal": {}}
        sample_targets = [
            ("4_5", "slide-1.jpg"),
            ("4_5", "slide-4.jpg"),
            ("4_5", "slide-6.jpg"),
            ("4_5", "slide-8.jpg"),
            ("4_5", "slide-10.jpg"),
            ("9_16", "slide-1.jpg"),
            ("9_16", "slide-8.jpg"),
        ]
        for eng_label, base_dir in [("thefake", tf_dir), ("internal", in_dir)]:
            for ratio_k, fname in sample_targets:
                fpath = base_dir / ratio_k / fname
                if fpath.is_file():
                    obj_key = f"compare-thefake/{eng_label}/{ratio_k}/{fname}"
                    pub_url = repo.upload_slide_asset(fpath, obj_key)
                    uploaded[eng_label][f"{ratio_k}/{fname}"] = pub_url

        summary = {
            "status": "COMPARE_OK",
            "thefake": {
                "elapsed_sec": tf_sec,
                "telemetry_sample": (tf_res.get("telemetry") or [])[:6],
                "visual_qc_passed": tf_vqc_ok,
                "visual_qc_score": tf_vqc.get("programmatic_check_score"),
                "visual_qc_failures": tf_vqc.get("failed_checks") or tf_vqc.get("errors") or [],
                "urls": uploaded["thefake"],
            },
            "internal": {
                "elapsed_sec": in_sec,
                "visual_qc_passed": in_vqc_ok,
                "visual_qc_score": in_vqc.get("programmatic_check_score"),
                "visual_qc_failures": in_vqc.get("failed_checks") or in_vqc.get("errors") or [],
                "urls": uploaded["internal"],
            },
        }
        print("COMPARE_RESULT_JSON:" + json.dumps(summary, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
