#!/usr/bin/env python3
"""Gerbang Persetujuan Manusia (Human Gate) Telegram — Kartu 1-Klik & Notifikasi Ops."""
from __future__ import annotations

import sys
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parent.parent
TOOLS_DIR = REPO_ROOT / "tools"
if str(TOOLS_DIR) not in sys.path:
    sys.path.insert(0, str(TOOLS_DIR))

from env_loader import DEFAULT_TELEGRAM_CHAT_ID, get_env, telegram_request  # noqa: E402
from telegram_hg_poller import process_decision  # noqa: E402


def send_human_gate_card(
    *,
    story_row: dict[str, Any],
    qc_score: int,
    hook_score: int,
    visual_score: int,
    estimated_cost_idr: float,
    preview_url: str | None = None,
    dry_run: bool = False,
    env_path: str | Path | None = None,
) -> dict[str, Any]:
    """Kirim kartu persetujuan 1-Klik ke Telegram (@wacontent_bot)."""
    ep_str = str(env_path) if env_path else None
    story_code = str(story_row.get("story_code") or "KAS-001")
    part_num = int(story_row.get("part_number") or 1)
    niche = str(story_row.get("niche") or "mistis_pov")
    summary = str(story_row.get("topic_summary") or "")
    profile = str(story_row.get("model_profile") or "SIMULASI")

    lines = [
        f"HUMAN GATE — {story_code} Part {part_num} ({niche})",
        f"Profil Model: {profile} | Estimasi Biaya: Rp {estimated_cost_idr:,.2f}".replace(",", "."),
        f"Skor QC Teks: {qc_score}/100 | Hook: {hook_score}/20 | Visual: {visual_score}/100",
        "",
        f"Ringkasan: {summary[:320]}",
    ]
    if preview_url:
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
            "callback_buttons": [f"hg:{story_code}:approve", f"hg:{story_code}:reject"],
        }

    chat_id = get_env("TELEGRAM_CHAT_ID", DEFAULT_TELEGRAM_CHAT_ID, env_path=ep_str)
    st, body = telegram_request(
        "sendMessage",
        {"chat_id": chat_id, "text": "\n".join(lines), "reply_markup": reply_markup},
        env_path=ep_str,
    )
    return {"sent": st == 200 and bool(body.get("ok")), "http_status": st, "story_code": story_code}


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
