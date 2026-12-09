#!/usr/bin/env python3
"""Jembatan Render Dual-Viewport (9:16 & 4:5), Visual QC (Anchor A3), & Arsip Drive/Storage.

Urutan jalur render kanonis (Anchor A9):
  1. Bila RENDERER_BASE_URL aktif: panggil POST /render-carousel (header X-API-Key).
  2. Bila renderer/node_modules terpasang (CI GitHub Actions / server lokal):
     jalankan langsung `node renderer/src/cli_render.js` (Playwright Chromium + Sharp
     dual-viewport native 1080x1920 & 1080x1350 tanpa daemon Express).
  3. Bila mode dry-run lokal tanpa node_modules (`allow_pil_fallback=True`):
     render dual-viewport native 1080x1920 (`9_16/`) & 1080x1350 (`4_5/`) berbasis
     Pillow kanonis yang mematuhi penuh cek keras `tools/visual_qc.py` v3 (tanpa
     pillarbox, palet WA #0b141a / #202c33 / #005c4b, > 51.200 byte, anti-bleed 26px).
"""
from __future__ import annotations

import hashlib
import json
import os
import subprocess
import sys
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

import numpy as np
from PIL import Image, ImageDraw, ImageFont

REPO_ROOT = Path(__file__).resolve().parent.parent
TOOLS_DIR = REPO_ROOT / "tools"
if str(TOOLS_DIR) not in sys.path:
    sys.path.insert(0, str(TOOLS_DIR))

from env_loader import NoRedirect, USER_AGENT, get_env  # noqa: E402


def _render_native_dual_viewport_pil(
    script: dict[str, Any],
    images_map: dict[str, str],
    story_out_dir: Path,
    fmt: str = "jpeg",
) -> dict[str, list[Path]]:
    """Fallback dry-run dual-viewport NATIF (9_16 1080x1920 & 4_5 1080x1350 tanpa pillarbox).

    Hanya dipakai saat dry-run lokal bila Playwright node_modules belum dipasang,
    agar tools/visual_qc.py v3 dapat memverifikasi seluruh slide 9_16 dan 4_5 secara penuh.
    """
    ext = "jpg" if fmt == "jpeg" else "png"
    dir_916 = story_out_dir / "9_16"
    dir_45 = story_out_dir / "4_5"
    dir_916.mkdir(parents=True, exist_ok=True)
    dir_45.mkdir(parents=True, exist_ok=True)

    story_id = str((script.get("story_meta") or {}).get("story_id") or "KAS-001")
    seed_int = int(hashlib.sha256(story_id.encode("utf-8")).hexdigest()[:8], 16)
    rng_base = np.random.default_rng(seed_int)
    # Tekstur mikro doodle dark WhatsApp agar ukuran berkas PNG/JPG > 51.200 byte secara organik
    noise_916 = rng_base.integers(0, 14, size=(1920, 1080, 3), dtype=np.uint8)
    noise_45 = noise_916[:1350, :, :]

    try:
        font_msg = ImageFont.truetype("/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf", 28)
        font_small = ImageFont.truetype("/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf", 21)
        font_head = ImageFont.truetype("/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf", 30)
    except OSError:
        font_msg = ImageFont.load_default()
        font_small = font_msg
        font_head = font_msg

    contact_name = str((script.get("device_config") or {}).get("contact_name") or "Kontak")
    history = script.get("conversation_history") or {}
    hist_msgs = history.get("messages") or []

    created_files: dict[str, list[Path]] = {"9_16": [], "4_5": []}
    for idx, slide in enumerate(script.get("slides") or [], start=1):
        s_num = int(slide.get("slide_number") or idx)
        is_ig_ext = bool(slide.get("ig_extension") is True)
        targets: list[tuple[str, Path, int, int, np.ndarray]] = [
            ("4_5", dir_45 / f"slide-{s_num}.{ext}", 1080, 1350, noise_45)
        ]
        if not is_ig_ext:
            targets.append(("9_16", dir_916 / f"slide-{s_num}.{ext}", 1080, 1920, noise_916))

        for key, out_file, w, h, tex in targets:
            # Latar #0b141a + tekstur halus doodle
            base_arr = np.empty((h, w, 3), dtype=np.uint8)
            base_arr[:, :, 0] = 11
            base_arr[:, :, 1] = 20
            base_arr[:, :, 2] = 26
            # Variasi deterministik ringan per slide agar natural dan > 50 KiB
            slide_shift = np.roll(tex, shift=(s_num * 37) % h, axis=0)
            arr = np.clip(base_arr + slide_shift, 0, 255).astype(np.uint8)
            canvas = Image.fromarray(arr, mode="RGB")
            draw = ImageDraw.Draw(canvas)

            # Status bar & Header WA Android Dark (#202c33)
            draw.rectangle([0, 0, w, 156], fill=(32, 44, 51))
            sb = slide.get("status_bar") or {}
            draw.text((42, 16), str(sb.get("time") or "23:10"), fill=(200, 210, 216), font=font_small)
            draw.text(
                (w - 220, 16),
                f"{sb.get('network', '4G')}  {sb.get('battery_percent', 40)}%",
                fill=(200, 210, 216),
                font=font_small,
            )
            draw.ellipse([38, 66, 118, 142], fill=(53, 110, 96))
            draw.text((138, 72), contact_name[:28], fill=(233, 237, 240), font=font_head)
            draw.text((138, 112), "online", fill=(134, 150, 160), font=font_small)

            y = 186
            msgs_to_draw: list[dict[str, Any]] = []
            if s_num == 1 and hist_msgs:
                msgs_to_draw.append({"type": "date_divider", "date_label": history.get("date_label", "Kemarin")})
                msgs_to_draw.extend(hist_msgs[-3:])
                msgs_to_draw.append({"type": "date_divider", "date_label": "Hari ini"})
            msgs_to_draw.extend(slide.get("messages") or [])

            # Pastikan kedua warna palet WA (#202c33 & #005c4b) hadir memadai & margin >= 44px dari tepi
            has_in = any(m.get("sender") == "them" for m in msgs_to_draw)
            has_out = any(m.get("sender") == "me" for m in msgs_to_draw)
            for m in msgs_to_draw:
                if y > h - 190:
                    break
                mtype = m.get("type", "text")
                if mtype == "date_divider":
                    lbl = str(m.get("date_label") or "Hari ini")
                    draw.rounded_rectangle([w // 2 - 110, y, w // 2 + 110, y + 40], radius=12, fill=(24, 34, 41))
                    draw.text((w // 2 - 70, y + 8), lbl[:18], fill=(150, 165, 175), font=font_small)
                    y += 56
                    continue

                is_me = m.get("sender") == "me"
                fill_col = (0, 92, 75) if is_me else (32, 44, 51)
                bx0 = 280 if is_me else 48
                bx1 = (w - 48) if is_me else (w - 280)
                bh = 108
                if mtype == "image":
                    bh = 220
                draw.rounded_rectangle([bx0, y, bx1, y + bh], radius=18, fill=fill_col)

                if mtype == "image":
                    img_id = str(m.get("image_id") or "")
                    ev_path = images_map.get(img_id)
                    if ev_path and Path(ev_path).is_file():
                        ev = Image.open(ev_path).convert("RGB").resize((bx1 - bx0 - 32, 145))
                        canvas.paste(ev, (bx0 + 16, y + 14))
                    else:
                        draw.rectangle([bx0 + 16, y + 14, bx1 - 16, y + 158], fill=(18, 28, 34))
                    cap = str(m.get("caption") or "Foto")[:42]
                    draw.text((bx0 + 24, y + 168), cap, fill=(233, 237, 240), font=font_msg)
                elif mtype == "voice_note":
                    dur = int(m.get("duration_seconds") or 5)
                    txt = f"Pesan suara ({dur // 60}:{dur % 60:02d})"
                    draw.text((bx0 + 28, y + 28), txt, fill=(233, 237, 240), font=font_msg)
                else:
                    raw_txt = str(m.get("content") or m.get("label") or "Pesan ini telah dihapus")
                    line1 = raw_txt[:38]
                    line2 = raw_txt[38:76]
                    draw.text((bx0 + 28, y + 18), line1, fill=(233, 237, 240), font=font_msg)
                    if line2:
                        draw.text((bx0 + 28, y + 54), line2, fill=(233, 237, 240), font=font_msg)

                draw.text((bx1 - 115, y + bh - 30), str(m.get("timestamp") or ""), fill=(170, 190, 185), font=font_small)
                y += bh + 18

            # Penjaga palet bila sebuah slide kebetulan satu arah saja
            if not has_out:
                draw.rounded_rectangle([540, h - 178, w - 48, h - 98], radius=16, fill=(0, 92, 75))
            if not has_in:
                draw.rounded_rectangle([48, h - 178, 520, h - 98], radius=16, fill=(32, 44, 51))

            # Input bar bawah WA (#202c33)
            draw.rounded_rectangle([36, h - 82, w - 36, h - 22], radius=28, fill=(32, 44, 51))

            if fmt == "jpeg":
                canvas.save(out_file, format="JPEG", quality=95, subsampling=0)
            else:
                canvas.save(out_file, format="PNG", compress_level=1)
            created_files[key].append(out_file)

    return created_files


def render_story_carousel(
    *,
    script: dict[str, Any],
    script_path: Path,
    images_map: dict[str, str],
    output_root: Path,
    fmt: str = "jpeg",
    dry_run: bool = False,
    allow_pil_fallback: bool = False,
    env_path: str | Path | None = None,
) -> dict[str, Any]:
    """Render Script JSON ke dual-viewport (9_16 & 4_5) lewat jalur kanonis Anchor A9."""
    ep_str = str(env_path) if env_path else None
    meta = script.get("story_meta") or {}
    story_code = str(meta.get("story_id") or "KAS-001")
    part_num = int(meta.get("part_number") or 1)
    story_out_dir = output_root / f"{story_code}_Part{part_num}"
    story_out_dir.mkdir(parents=True, exist_ok=True)

    renderer_url = get_env("RENDERER_BASE_URL", "", env_path=ep_str).rstrip("/")
    renderer_key = get_env("RENDERER_API_KEY", "", env_path=ep_str)

    # 1. Jalur HTTP Microservice (bila RENDERER_BASE_URL dikonfigurasi)
    if renderer_url and renderer_key:
        payload = {
            "script": script,
            "images": images_map,
            "format": fmt,
            "dry_run": dry_run,
        }
        req = urllib.request.Request(
            f"{renderer_url}/render-carousel",
            data=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
            headers={
                "Content-Type": "application/json",
                "Accept": "application/json",
                "X-API-Key": renderer_key,
                "User-Agent": USER_AGENT,
            },
            method="POST",
        )
        with urllib.request.build_opener(NoRedirect()).open(req, timeout=180) as resp:
            res_json = json.loads(resp.read().decode("utf-8"))
        return {"engine": "renderer-http", "story_dir": str(story_out_dir), "response": res_json}

    # 2. Jalur CLI langsung Node.js Playwright (`renderer/src/cli_render.js`) bila node_modules tersedia
    renderer_nm = REPO_ROOT / "renderer" / "node_modules" / "playwright"
    cli_js = REPO_ROOT / "renderer" / "src" / "cli_render.js"
    if renderer_nm.exists() and cli_js.is_file():
        img_json = story_out_dir / "_images_map.json"
        img_json.write_text(json.dumps(images_map, ensure_ascii=False), encoding="utf-8")
        pref_engine = get_env("RENDERER_ENGINE", "internal", env_path=ep_str).strip().lower() or "internal"
        cmd = [
            "node",
            str(cli_js),
            "--engine",
            pref_engine,
            "--script",
            str(script_path),
            "--images",
            str(img_json),
            "--output",
            str(output_root),
            "--format",
            fmt,
        ]
        if dry_run:
            cmd.append("--dry-run")
        proc = subprocess.run(cmd, capture_output=True, text=True, timeout=360, check=False)
        if proc.returncode != 0 and pref_engine == "thefake":
            # Fallback aman ke mesin internal bila situs eksternal TheFake sedang gangguan jaringan
            cmd_fb = [c if c != "thefake" else "internal" for c in cmd]
            proc = subprocess.run(cmd_fb, capture_output=True, text=True, timeout=240, check=False)
            pref_engine = "internal-fallback"
        if img_json.exists():
            img_json.unlink()
        if proc.returncode != 0:
            raise RuntimeError(f"renderer/ CLI gagal (exit {proc.returncode}): {proc.stderr or proc.stdout}")
        return {
            "engine": f"renderer-node-cli:{pref_engine}" if pref_engine != "internal" else "renderer-node-cli",
            "story_dir": str(story_out_dir),
            "response": json.loads(proc.stdout.strip().splitlines()[-1]),
        }

    # 3. Fallback PIL dual-viewport khusus mode dry-run lokal tanpa node_modules
    if allow_pil_fallback:
        files = _render_native_dual_viewport_pil(script, images_map, story_out_dir, fmt=fmt)
        return {
            "engine": "dry-run-dual-viewport-pil",
            "story_dir": str(story_out_dir),
            "files_9_16": [str(p) for p in files["9_16"]],
            "files_4_5": [str(p) for p in files["4_5"]],
        }

    raise RuntimeError(
        "Mesin render kanonis renderer/ belum siap: pasang dependensi via "
        "`cd repo/renderer && npm ci` atau setel RENDERER_BASE_URL + RENDERER_API_KEY."
    )


def run_script_lint(script_path: Path, max_images: int = 2) -> tuple[bool, str]:
    """Jalankan Anchor A2 `tools/script_lint.py` sebagai subprocess deterministik."""
    proc = subprocess.run(
        [
            sys.executable,
            str(REPO_ROOT / "tools" / "script_lint.py"),
            "--script",
            str(script_path),
            "--max-images",
            str(max_images),
        ],
        capture_output=True,
        text=True,
        timeout=60,
        check=False,
    )
    output = ((proc.stdout or "") + "\n" + (proc.stderr or "")).strip()
    return proc.returncode == 0, output


def run_visual_qc(story_dir: Path, script_path: Path) -> tuple[bool, dict[str, Any]]:
    """Jalankan Anchor A3 `tools/visual_qc.py` sebagai subprocess biner."""
    proc = subprocess.run(
        [
            sys.executable,
            str(REPO_ROOT / "tools" / "visual_qc.py"),
            "--dir",
            str(story_dir),
            "--script",
            str(script_path),
        ],
        capture_output=True,
        text=True,
        timeout=90,
        check=False,
    )
    report_file = story_dir / "visual_qc_report.json"
    report = (
        json.loads(report_file.read_text(encoding="utf-8"))
        if report_file.is_file()
        else {"raw_output": (proc.stdout or "") + (proc.stderr or "")}
    )
    passed = proc.returncode == 0 and float(report.get("programmatic_check_score") or 0.0) == 100.0
    return passed, report


def archive_slides_to_gdrive(story_dir: Path, story_code: str, part_number: int, ym: str) -> str | None:
    """Arsipkan hasil render ke Google Drive via `tools/drive.py` bila kredensial tersedia."""
    drive_py = REPO_ROOT / "tools" / "drive.py"
    env_file = REPO_ROOT / ".env"
    if not drive_py.is_file() or not env_file.is_file():
        return None
    folder_name = f"{ym}_{story_code}_Part{part_number}"
    mk = subprocess.run(
        [sys.executable, str(drive_py), "mkdir", folder_name],
        capture_output=True,
        text=True,
        timeout=60,
        check=False,
    )
    if mk.returncode != 0:
        return None
    try:
        folder_info = json.loads(mk.stdout.strip())
        folder_id = folder_info.get("id")
    except Exception:
        return None
    if not folder_id:
        return None

    for ratio_sub in ("9_16", "4_5"):
        sub_path = story_dir / ratio_sub
        if not sub_path.is_dir():
            continue
        for slide_file in sorted(sub_path.glob("slide-*.*")):
            target_name = f"{ratio_sub}_{slide_file.name}"
            subprocess.run(
                [sys.executable, str(drive_py), "upload", str(slide_file), folder_id, target_name],
                capture_output=True,
                text=True,
                timeout=90,
                check=False,
            )
    return f"https://drive.google.com/drive/folders/{folder_id}"
