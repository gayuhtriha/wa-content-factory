#!/usr/bin/env python3
"""Gerbang Persetujuan Manusia (Human Gate) Telegram — Album Carousel Lengkap (8-12 Slide) + Kartu 1-Klik."""
from __future__ import annotations

import time

import sys
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parent.parent
TOOLS_DIR = REPO_ROOT / "tools"
if str(TOOLS_DIR) not in sys.path:
    sys.path.insert(0, str(TOOLS_DIR))

from env_loader import DEFAULT_TELEGRAM_CHAT_ID, get_env, telegram_request  # noqa: E402
from telegram_hg_poller import process_decision  # noqa: E402


def _split_media_group_batches(urls: list[str]) -> list[list[str]]:
    """Pecah daftar URL slide agar setiap batch sendMediaGroup berisi 2..10 gambar (bebas galat 1-item batch)."""
    bust = int(time.time())
    clean = [
        (f"{str(u).strip()}&cb={bust}" if "?" in str(u) else f"{str(u).strip()}?v={bust}")
        for u in urls if str(u or "").strip()
    ]
    n = len(clean)
    if n == 0:
        return []
    if n <= 10:
        return [clean]
    if n <= 20:
        mid = (n + 1) // 2
        return [clean[:mid], clean[mid:]]
    batches: list[list[str]] = []
    idx = 0
    while idx < n:
        rem = n - idx
        if rem > 10 and rem - 10 == 1:
            batches.append(clean[idx : idx + 6])
            idx += 6
        else:
            batches.append(clean[idx : idx + 10])
            idx += 10
    return batches


def send_human_gate_card(
    *,
    story_row: dict[str, Any],
    qc_score: int,
    hook_score: int,
    visual_score: int,
    estimated_cost_idr: float,
    preview_url: str | None = None,
    slide_urls: list[str] | None = None,
    dry_run: bool = False,
    env_path: str | Path | None = None,
) -> dict[str, Any]:
    """Kirim ALBUM LENGKAP seluruh slide (8-12 slide via sendMediaGroup) + kartu persetujuan 1-Klik ke Telegram."""
    ep_str = str(env_path) if env_path else None
    story_code = str(story_row.get("story_code") or "KAS-001")
    part_num = int(story_row.get("part_number") or 1)
    niche = str(story_row.get("niche") or "mistis_pov")
    summary = str(story_row.get("topic_summary") or "")
    profile = str(story_row.get("model_profile") or "SIMULASI")

    script_obj = story_row.get("script_json") or {}
    contact_name = str(((script_obj.get("device_config") or {}).get("contact_name")) or "-")
    brief_obj = story_row.get("brief_json") or {}
    series_code = str(brief_obj.get("series_code") or f"SER-{story_code}")

    resolved_urls: list[str] = []
    if slide_urls:
        resolved_urls = [str(u) for u in slide_urls if u]
    else:
        sa = story_row.get("slide_assets") or {}
        if isinstance(sa, dict) and sa.get("9_16"):
            resolved_urls = [str(u) for u in sa["9_16"] if u]
        elif story_row.get("public_image_urls"):
            resolved_urls = [str(u) for u in (story_row.get("public_image_urls") or []) if u]
        elif preview_url:
            resolved_urls = [preview_url]

    total_slides = len(resolved_urls)
    lines = [
        f"HUMAN GATE — {story_code} Part {part_num} ({niche})",
        f"Seri: {series_code} | Kontak WA: {contact_name} | Total: {total_slides or 1} Slide",
        f"Profil Model: {profile} | Estimasi Biaya: Rp {estimated_cost_idr:,.2f}".replace(",", "."),
        f"Skor QC Teks: {qc_score}/100 | Hook: {hook_score}/20 | Visual: {visual_score}/100",
        "",
        f"Ringkasan: {summary[:320]}",
    ]
    if total_slides > 1:
        lines.extend(["", f"Seluruh {total_slides} slide lengkap sudah dikirim pada album di atas (geser untuk cek Slide 1 s.d. Slide {total_slides})."])
    elif preview_url:
        lines.extend(["", f"Pratinjau Slide 1: {preview_url}"])
    if story_row.get("gdrive_folder_url"):
        lines.append(f"Arsip Drive: {story_row['gdrive_folder_url']}")

    reply_markup = {
        "inline_keyboard": [
            [
                {"text": "Setujui -> Jadwalkan", "callback_data": f"hg:{story_code}:approve"},
                {"text": "Tolak -> DLQ", "callback_data": f"hg:{story_code}:reject"},
            ]
        ]
    }
    if dry_run or not get_env("TELEGRAM_BOT_TOKEN", "", env_path=ep_str):
        return {
            "sent": False,
            "mode": "dry-run-or-no-token",
            "story_code": story_code,
            "slides_count": total_slides,
            "callback_buttons": [f"hg:{story_code}:approve", f"hg:{story_code}:reject"],
        }

    chat_id = get_env("TELEGRAM_CHAT_ID", DEFAULT_TELEGRAM_CHAT_ID, env_path=ep_str)
    album_batches = _split_media_group_batches(resolved_urls)
    albums_sent = 0
    for b_idx, batch in enumerate(album_batches):
        if len(batch) == 1:
            p_st, p_body = telegram_request(
                "sendPhoto",
                {
                    "chat_id": chat_id,
                    "photo": batch[0],
                    "caption": f"{story_code} Part {part_num} ({niche}) — Slide 1/1",
                },
                timeout=45,
                env_path=ep_str,
            )
            if p_st == 200 and p_body.get("ok"):
                albums_sent += 1
        else:
            offset_base = sum(len(x) for x in album_batches[:b_idx])
            media_items = []
            for i_pos, img_u in enumerate(batch):
                item: dict[str, Any] = {"type": "photo", "media": img_u}
                if i_pos == 0:
                    s_start = offset_base + 1
                    s_end = offset_base + len(batch)
                    item["caption"] = (
                        f"{story_code} Part {part_num} ({niche}) — Kontak: {contact_name} "
                        f"[Slide {s_start}-{s_end} dari {total_slides}]"
                    )
                media_items.append(item)
            m_st, m_body = telegram_request(
                "sendMediaGroup",
                {"chat_id": chat_id, "media": media_items},
                timeout=60,
                env_path=ep_str,
            )
            if m_st == 200 and m_body.get("ok"):
                albums_sent += 1

    st, body = telegram_request(
        "sendMessage",
        {
            "chat_id": chat_id,
            "text": "\n".join(lines),
            "reply_markup": reply_markup,
            "disable_web_page_preview": total_slides > 1,
        },
        env_path=ep_str,
    )
    return {
        "sent": st == 200 and bool(body.get("ok")),
        "albums_sent": albums_sent,
        "slides_delivered": total_slides,
        "http_status": st,
        "story_code": story_code,
    }


def handle_telegram_webhook_payload(
    update: dict[str, Any], *, env_path: str | Path | None = None
) -> dict[str, Any]:
    """Proses payload Webhook Telegram dengan answerCallbackQuery instan (< 200 ms)."""
    cb = update.get("callback_query")
    if not cb:
        return {"handled": False, "reason": "not_callback_query"}
    data = str(cb.get("data") or "")
    parts = data.split(":")
    if len(parts) != 3 or parts[0] != "hg" or parts[2] not in ("approve", "reject"):
        return {"handled": False, "reason": "unrecognized_callback_data"}
    _, story_code, decision = parts
    log: dict[str, Any] = {}
    ep_str = str(env_path) if env_path else None
    res = process_decision(
        story_code,
        decision,
        cb.get("id"),
        log,
        env_path=ep_str,
        answer_cb=True,
    )
    return {"handled": True, "result": res}
