#!/usr/bin/env python3
"""Poller & pemroses callback Human Gate Telegram — Standalone v16.2 (bebas Muse).

Perbaikan produksi WP-3B-0 yang diterapkan permanen di sini:
  1. Bebas 100% dari konektor surrogate platform lama (memakai tools/env_loader.py).
  2. answerCallbackQuery dipanggil SEGERA (< 200 ms) tepat saat callback_query
     diterima SEBELUM menerbitkan JWT atau memanggil RPC Supabase, sehingga
     tombol Telegram tidak pernah lagi gagal HTTP 400 (query expired).
  3. Mendukung baik mode uji satu cerita (--story-code TEST-3A --cleanup-test)
     maupun mode produksi sapu cepat (--once) untuk cron/GitHub Actions.
"""
from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path

TOOLS_DIR = Path(__file__).resolve().parent
if str(TOOLS_DIR) not in sys.path:
    sys.path.insert(0, str(TOOLS_DIR))

from env_loader import (  # noqa: E402
    DEFAULT_TELEGRAM_CHAT_ID,
    get_env,
    supabase_request,
    telegram_request,
)
from get_admin_jwt import mint_admin_jwt_in_memory  # noqa: E402

TARGET = {"approve": "scheduled", "reject": "failed_dlq"}
DECISION_TEXT = {"approve": "approved", "reject": "rejected"}


def answer_callback_immediately(cb_id: str, text: str, env_path: str | None = None) -> bool:
    """Jawab callback Telegram SEGERA sebelum operasi DB agar tidak kedaluwarsa."""
    if not cb_id:
        return False
    st, body = telegram_request(
        "answerCallbackQuery",
        {"callback_query_id": cb_id, "text": text[:190]},
        env_path=env_path,
    )
    return st == 200 and bool(body.get("ok"))


def send_telegram_message(text: str, chat_id: str | int | None = None, env_path: str | None = None) -> tuple[int, dict]:
    cid = str(chat_id or get_env("TELEGRAM_CHAT_ID", DEFAULT_TELEGRAM_CHAT_ID, env_path=env_path))
    return telegram_request("sendMessage", {"chat_id": cid, "text": text}, env_path=env_path)


def _get_story(story_code: str, env_path: str | None = None) -> dict | None:
    st, rows = supabase_request(
        "GET",
        f"/rest/v1/stories?select=id,story_code,status&story_code=eq.{story_code}&order=part_number.desc&limit=1",
        role="service_role",
        env_path=env_path,
    )
    if st != 200:
        raise RuntimeError(f"baca stories gagal: HTTP {st}: {rows}")
    return rows[0] if isinstance(rows, list) and rows else None


def _count_messages(story_code: str, env_path: str | None = None) -> int:
    st, rows = supabase_request(
        "GET",
        f"/rest/v1/agent_messages?select=id&ref_id=eq.{story_code}",
        role="service_role",
        env_path=env_path,
    )
    if st != 200:
        raise RuntimeError(f"hitung agent_messages gagal: HTTP {st}")
    return len(rows) if isinstance(rows, list) else 0


def process_decision(
    story_code: str,
    decision: str,
    cb_id: str | None,
    log: dict,
    *,
    admin_email: str | None = None,
    env_path: str | None = None,
    answer_cb: bool = True,
) -> dict:
    """Proses satu klik tombol Human Gate secara idempoten.

    Bila answer_cb=True dan cb_id diberikan, answerCallbackQuery ditembak
    LEBIH DULU sebelum mint_admin_jwt_in_memory & RPC agar bebas timeout!
    """
    target = TARGET[decision]
    if answer_cb and cb_id:
        answer_callback_immediately(
            cb_id,
            f"Memproses keputusan ({'Setujui' if decision == 'approve' else 'Tolak'}) untuk {story_code}...",
            env_path=env_path,
        )

    story = _get_story(story_code, env_path=env_path)
    if story is None:
        if log.get("processed"):
            log["duplicate_after_cleanup"] = log.get("duplicate_after_cleanup", 0) + 1
            return {"action": "skip_after_cleanup", "rpc_calls": 0, "story_code": story_code}
        return {"action": "story_missing", "rpc_calls": 0, "story_code": story_code}

    if story["status"] == target:
        log["idempotent_skips"] = log.get("idempotent_skips", 0) + 1
        return {"action": "skip_already_decided", "rpc_calls": 0, "story_code": story_code}

    if story["status"] != "pending_human":
        log["final_state_blocks"] = log.get("final_state_blocks", 0) + 1
        return {
            "action": "skip_final_state",
            "rpc_calls": 0,
            "story_code": story_code,
            "current_status": story["status"],
        }

    email = admin_email or get_env("SUPABASE_ADMIN_EMAIL", "gayuh3@gmail.com", env_path=env_path)
    jwt = mint_admin_jwt_in_memory(email, env_path=env_path)
    st, body = supabase_request(
        "POST",
        "/rest/v1/rpc/rpc_human_gate_decision",
        role="anon",
        jwt=jwt,
        body={
            "p_story_id": story["id"],
            "p_decision": DECISION_TEXT[decision],
            "p_note": f"{story_code} diputuskan via Telegram Human Gate",
        },
        env_path=env_path,
    )
    if st != 200:
        raise RuntimeError(f"RPC rpc_human_gate_decision gagal: HTTP {st}: {body}")

    after = _get_story(story_code, env_path=env_path)
    if not after or after["status"] != target:
        raise RuntimeError(f"status sesudah RPC bukan {target}: {after}")

    log["processed"] = {
        "story_code": story_code,
        "decision": decision,
        "new_status": target,
        "story_id": story["id"],
    }
    return {"action": "rpc_applied", "rpc_calls": 1, "story_code": story_code, "new_status": target}


def cleanup_test_story(story_code: str, log: dict, env_path: str | None = None) -> None:
    for table, col in [
        ("agent_run_logs", "story_code"),
        ("agent_messages", "ref_id"),
        ("stories", "story_code"),
    ]:
        st, _ = supabase_request(
            "DELETE",
            f"/rest/v1/{table}?{col}=eq.{story_code}",
            role="service_role",
            env_path=env_path,
        )
        if st not in (200, 204):
            raise RuntimeError(f"hapus {table} gagal: HTTP {st}")
    if _get_story(story_code, env_path=env_path) is not None:
        raise RuntimeError(f"baris {story_code} masih ada sesudah hapus")
    log["cleanup"] = "ok"


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Pemroses Human Gate Telegram Standalone")
    ap.add_argument("--baseline-update-id", type=int, default=0)
    ap.add_argument("--story-code", default=None, help="Filter opsional story_code (mis. TEST-3A)")
    ap.add_argument("--cleanup-test", action="store_true", help="Bersihkan baris uji sesudah sukses")
    ap.add_argument("--once", action="store_true", help="Sapu antrean update satu kali saja (untuk cron)")
    ap.add_argument("--timeout-min", type=int, default=60)
    ap.add_argument("--result", default=None, help="Berkas JSON hasil opsional")
    ap.add_argument("--env-file", default=None, help="Path opsional ke berkas .env")
    args = ap.parse_args(argv)

    chat_id = get_env("TELEGRAM_CHAT_ID", DEFAULT_TELEGRAM_CHAT_ID, env_path=args.env_file)
    result: dict = {
        "filter_story_code": args.story_code,
        "chat_id": chat_id,
        "outcome": "TIMEOUT" if not args.once else "IDLE",
        "events": [],
        "started_at": time.time(),
    }
    log: dict = {}
    offset = (args.baseline_update_id + 1) if args.baseline_update_id > 0 else 0
    deadline = time.time() + args.timeout_min * 60

    try:
        while time.time() < deadline:
            poll_timeout = 0 if args.once else 20
            params = {"timeout": poll_timeout}
            if offset > 0:
                params["offset"] = offset
            st, batch = telegram_request(
                "getUpdates", params, timeout=poll_timeout + 15, env_path=args.env_file
            )
            if st != 200:
                if args.once:
                    raise RuntimeError(f"getUpdates gagal: HTTP {st}")
                time.sleep(5)
                continue

            updates = batch.get("result", []) if isinstance(batch, dict) else []
            for upd in updates:
                offset = max(offset, int(upd.get("update_id", 0)) + 1)
                cb = upd.get("callback_query")
                if not cb:
                    continue
                data = str(cb.get("data", ""))
                parts = data.split(":")
                if len(parts) != 3 or parts[0] != "hg":
                    continue
                _, scode, decision = parts
                if args.story_code and scode != args.story_code:
                    continue
                if decision not in TARGET:
                    continue

                res = process_decision(
                    scode,
                    decision,
                    cb.get("id"),
                    log,
                    env_path=args.env_file,
                    answer_cb=True,
                )
                result["events"].append(res)
                if res["action"] == "rpc_applied":
                    if args.cleanup_test:
                        before = _count_messages(scode, env_path=args.env_file)
                        res2 = process_decision(
                            scode,
                            decision,
                            None,
                            log,
                            env_path=args.env_file,
                            answer_cb=False,
                        )
                        after = _count_messages(scode, env_path=args.env_file)
                        guard_ok = (
                            res2["action"] in ("skip_already_decided", "skip_after_cleanup")
                            and res2["rpc_calls"] == 0
                            and before == after
                        )
                        if not guard_ok:
                            raise RuntimeError("uji penjaga idempotensi GAGAL")
                        cleanup_test_story(scode, log, env_path=args.env_file)
                    send_telegram_message(
                        f"Keputusan Human Gate untuk {scode} tercatat: "
                        f"{'DISETUJUI -> scheduled' if decision == 'approve' else 'DITOLAK -> failed_dlq'}.",
                        chat_id=chat_id,
                        env_path=args.env_file,
                    )
                    result["outcome"] = "DONE"
                    if not args.once:
                        break

            if args.once:
                if offset > 0:
                    telegram_request("getUpdates", {"offset": offset, "timeout": 0}, env_path=args.env_file)
                if result["events"] and result["outcome"] == "IDLE":
                    result["outcome"] = "PROCESSED"
                break
            if result["outcome"] == "DONE":
                break
    except Exception as exc:
        result["outcome"] = "ERROR"
        result["error"] = str(exc)[:500]

    result["finished_at"] = time.time()
    result["log"] = log
    if args.result:
        Path(args.result).write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(result, ensure_ascii=False), flush=True)
    if result["outcome"] == "ERROR":
        return 1
    if not args.once and result["outcome"] != "DONE":
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
