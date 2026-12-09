#!/usr/bin/env python3
"""Siapkan baris uji TEST-3A untuk loop persetujuan Human Gate Telegram (Standalone)."""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

TOOLS_DIR = Path(__file__).resolve().parent
if str(TOOLS_DIR) not in sys.path:
    sys.path.insert(0, str(TOOLS_DIR))

from env_loader import supabase_request  # noqa: E402


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Siapkan baris uji TEST-3A")
    ap.add_argument("--check", action="store_true", help="Tampilkan baris TEST-3A saja")
    ap.add_argument("--env-file", default=None, help="Path opsional ke berkas .env")
    args = ap.parse_args(argv)

    st, rows = supabase_request(
        "GET",
        "/rest/v1/stories?select=id,story_code,status&story_code=eq.TEST-3A",
        role="service_role",
        env_path=args.env_file,
    )
    if st != 200:
        print(f"cek TEST-3A gagal: HTTP {st}: {rows}")
        return 1
    if args.check:
        print(json.dumps(rows, ensure_ascii=False))
        return 0
    if rows:
        print(f"TEST-3A sudah ada: {rows}")
        return 2

    story = {
        "story_code": "TEST-3A",
        "part_number": 1,
        "niche": "mistis_pov",
        "category": "explore",
        "topic_summary": (
            "Uji loop persetujuan Human Gate via Telegram (TEST-3A): satpam lantai 3 "
            "mendengar langkah di koridor yang seharusnya kosong."
        ),
        "status": "pending_human",
        "model_profile": "SIMULASI",
        "brief_json": {
            "uji": "TEST-3A",
            "tujuan": "Verifikasi kartu Human Gate Telegram secara idempoten (standalone).",
        },
    }
    st, created = supabase_request(
        "POST",
        "/rest/v1/stories",
        role="service_role",
        body=story,
        prefer="return=representation",
        env_path=args.env_file,
    )
    if st not in (200, 201) or not created:
        print(f"sisipkan stories gagal: HTTP {st}: {created}")
        return 1
    story_id = created[0]["id"]
    print(f"stories TEST-3A dibuat: id={story_id} status=pending_human")

    run = {
        "story_uuid": story_id,
        "story_code": "TEST-3A",
        "agent_name": "story-architect",
        "step_status": "completed",
        "attempt_number": 1,
        "input_summary": "Estimasi uji TEST-3A (bukan run sungguhan)",
        "output_summary": "Perkiraan biaya cerita uji",
        "model_id": "hydrogen",
        "input_tokens": 6000,
        "output_tokens": 2500,
        "cost_estimate_idr": 1500.00,
    }
    st, logged = supabase_request(
        "POST",
        "/rest/v1/agent_run_logs",
        role="service_role",
        body=run,
        prefer="return=representation",
        env_path=args.env_file,
    )
    if st not in (200, 201):
        print(f"sisipkan agent_run_logs gagal: HTTP {st}: {logged}")
        return 1
    print(json.dumps({"story_id": story_id}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
