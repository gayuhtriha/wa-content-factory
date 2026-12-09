#!/usr/bin/env python3
"""Uji keamanan otomatis Supabase (8 tabel + 2 view + 5 RPC) — Standalone v16.2.

Mendukung dua mode:
  1. Mode LIVE (default): menguji proyek Supabase sungguhan memakai kredensial
     environment / repo/.env (8 tabel termasuk run_requests, 2 view, dan 5 RPC
     termasuk rpc_request_run + penjaga anti-klik-ganda antrean pending).
  2. Mode --offline-static-sql: memverifikasi struktur, RLS, GRANT, 5 RPC
     SECURITY DEFINER + penjaga auth.role(), dan publikasi Realtime 5 tabel
     secara deterministik langsung atas berkas supabase/schema.sql saat .env
     belum dipasang.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

TOOLS_DIR = Path(__file__).resolve().parent
REPO_ROOT = TOOLS_DIR.parent
if str(TOOLS_DIR) not in sys.path:
    sys.path.insert(0, str(TOOLS_DIR))

from env_loader import supabase_request  # noqa: E402

TABLES = [
    "system_config",
    "growth_memory",
    "series",
    "stories",
    "publish_logs",
    "agent_run_logs",
    "agent_messages",
    "run_requests",
]
VIEWS = ["v_error_registry", "v_token_cost_summary_idr"]
RPCS = [
    "rpc_human_gate_decision",
    "rpc_toggle_autopilot",
    "rpc_update_system_config",
    "rpc_manage_growth_memory",
    "rpc_request_run",
]
REALTIME_TABLES = [
    "stories",
    "system_config",
    "agent_run_logs",
    "growth_memory",
    "run_requests",
]
TEST_STORY_CODE = "TEST-3A-SEC"


class Report:
    def __init__(self) -> None:
        self.rows: list[dict] = []

    def add(self, section: str, check: str, status: str, detail: str = "") -> None:
        self.rows.append(
            {"section": section, "check": check, "status": status, "detail": detail}
        )
        print(f"[{status}] {section} :: {check} {detail}")

    def summary(self) -> dict:
        counts: dict[str, int] = {}
        for r in self.rows:
            counts[r["status"]] = counts.get(r["status"], 0) + 1
        return {"checks": self.rows, "counts": counts}


def run_static_sql_audit(schema_path: Path, rep: Report) -> int:
    sql = schema_path.read_text(encoding="utf-8")
    for tbl in TABLES:
        has_create = bool(
            re.search(rf"CREATE\s+TABLE\s+IF\s+NOT\s+EXISTS\s+{tbl}\b", sql, re.I)
        )
        has_rls = bool(
            re.search(
                rf"ALTER\s+TABLE\s+{tbl}\s+ENABLE\s+ROW\s+LEVEL\s+SECURITY", sql, re.I
            )
        )
        has_pol = bool(
            re.search(
                rf"ON\s+{tbl}\s+FOR\s+SELECT\s+TO\s+authenticated\s+USING\s*\(\s*true\s*\)",
                sql,
                re.I,
            )
        )
        rep.add(
            "static-sql",
            f"tabel {tbl}: CREATE + RLS + policy SELECT authenticated",
            "PASS" if (has_create and has_rls and has_pol) else "FAIL",
        )

    for vw in VIEWS:
        ok = bool(re.search(rf"CREATE\s+OR\s+REPLACE\s+VIEW\s+{vw}\b", sql, re.I))
        rep.add("static-sql", f"view {vw} terdefinisi", "PASS" if ok else "FAIL")

    for fn in RPCS:
        m = re.search(
            rf"CREATE\s+OR\s+REPLACE\s+FUNCTION\s+{fn}\s*\(.*?\$\$(.*?)\$\$;",
            sql,
            re.I | re.S,
        )
        body = m.group(1) if m else ""
        sec_def = bool(
            re.search(
                rf"CREATE\s+OR\s+REPLACE\s+FUNCTION\s+{fn}\b.*?SECURITY\s+DEFINER",
                sql,
                re.I | re.S,
            )
        )
        role_guard = "auth.role() IS DISTINCT FROM 'authenticated'" in body
        revoke_pub = bool(
            re.search(rf"REVOKE\s+EXECUTE\s+ON\s+FUNCTION\s+{fn}\s*\(.*?\)\s+FROM\s+PUBLIC", sql, re.I)
        )
        grant_auth = bool(
            re.search(rf"GRANT\s+EXECUTE\s+ON\s+FUNCTION\s+{fn}\s*\(.*?\)\s+TO\s+authenticated", sql, re.I)
        )
        rep.add(
            "static-sql",
            f"RPC {fn}: SECURITY DEFINER + auth.role() guard + REVOKE PUBLIC + GRANT authenticated",
            "PASS" if (sec_def and role_guard and revoke_pub and grant_auth) else "FAIL",
        )

    for rt in REALTIME_TABLES:
        ok = bool(
            re.search(
                rf"ALTER\s+PUBLICATION\s+supabase_realtime\s+ADD\s+TABLE\s+{rt}\b",
                sql,
                re.I,
            )
        )
        rep.add(
            "static-sql",
            f"publikasi Realtime mencakup tabel {rt}",
            "PASS" if ok else "FAIL",
        )

    has_grants = "GRANT SELECT ON ALL TABLES IN SCHEMA public TO anon, authenticated;" in sql
    has_anti_dup = "antrean aktif" in sql
    rep.add("static-sql", "blok GRANT anti-42501 permanen utuh", "PASS" if has_grants else "FAIL")
    rep.add(
        "static-sql",
        "penjaga anti-klik-ganda antrean pending di rpc_request_run",
        "PASS" if has_anti_dup else "FAIL",
    )
    print(json.dumps(rep.summary(), indent=2, ensure_ascii=False))
    return 1 if rep.summary()["counts"].get("FAIL") else 0


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Uji keamanan Supabase v16.2 (8 tabel + 5 RPC)")
    ap.add_argument("--jwt-file", default=None, help="Berkas berisi JWT pengguna authenticated")
    ap.add_argument("--env-file", default=None, help="Path opsional ke berkas .env")
    ap.add_argument(
        "--offline-static-sql",
        action="store_true",
        help="Audit statis deterministik atas supabase/schema.sql tanpa panggilan jaringan",
    )
    args = ap.parse_args(argv)
    rep = Report()

    if args.offline_static_sql:
        return run_static_sql_audit(REPO_ROOT / "supabase" / "schema.sql", rep)

    blocked = False
    st, _ = supabase_request("GET", "/rest/v1/", role="service_role", env_path=args.env_file)
    if st != 200:
        rep.add("prasyarat", "service-role key diterima (OpenAPI 200)", "FAIL", f"HTTP {st}")
        print(json.dumps(rep.summary(), indent=2, ensure_ascii=False))
        return 1
    rep.add("prasyarat", "service-role key diterima (OpenAPI 200)", "PASS")

    st, body = supabase_request(
        "GET", "/rest/v1/stories?select=id&limit=1", role="service_role", env_path=args.env_file
    )
    if isinstance(body, dict) and body.get("code") == "PGRST205":
        rep.add("prasyarat", "migrasi sudah jalan (tabel stories ada)", "BLOCKED", "PGRST205")
        print(json.dumps(rep.summary(), indent=2, ensure_ascii=False))
        return 2
    rep.add("prasyarat", "migrasi sudah jalan (tabel stories ada)", "PASS" if st == 200 else "FAIL")

    # Seed check
    st, body = supabase_request(
        "GET", "/rest/v1/system_config?id=eq.1&select=*", role="service_role", env_path=args.env_file
    )
    seed_ok = (
        st == 200
        and isinstance(body, list)
        and len(body) == 1
        and body[0].get("autopilot_enabled") is False
        and float(body[0].get("usd_to_idr_rate", -1)) == 16200.00
        and float(body[0].get("monthly_budget_cap_idr", -1)) == 150000.00
    )
    rep.add("seed", "system_config id=1 sesuai standar", "PASS" if seed_ok else "FAIL")

    # (a) Peran anon
    for t in TABLES:
        st, body = supabase_request(
            "GET", f"/rest/v1/{t}?select=id&limit=5", role="anon", env_path=args.env_file
        )
        ok = st == 200 and isinstance(body, list) and len(body) == 0
        rep.add("anon", f"GET {t} -> 0 baris", "PASS" if ok else "FAIL", f"HTTP {st}")

    st, _ = supabase_request(
        "POST",
        "/rest/v1/stories",
        role="anon",
        body={"story_code": TEST_STORY_CODE, "part_number": 1, "niche": "mistis_pov", "topic_summary": "uji anon"},
        env_path=args.env_file,
    )
    rep.add("anon", "POST stories langsung -> ditolak 4xx", "PASS" if 400 <= st < 500 else "FAIL")

    for fn, payload in [
        ("rpc_toggle_autopilot", {"p_enabled": False}),
        ("rpc_request_run", {"p_niche": "auto", "p_note": "uji anon"}),
    ]:
        st, _ = supabase_request(
            "POST", f"/rest/v1/rpc/{fn}", role="anon", body=payload, env_path=args.env_file
        )
        rep.add("anon", f"POST {fn} -> ditolak 4xx", "PASS" if 400 <= st < 500 else "FAIL")

    # (c) RPC sebagai service_role ditolak penjaga auth.role()
    rpc_neg = [
        ("rpc_toggle_autopilot", {"p_enabled": False}),
        ("rpc_update_system_config", {"p_key": "pause_reason", "p_value": "uji"}),
        ("rpc_manage_growth_memory", {"p_action": "update", "p_payload": {}}),
        ("rpc_human_gate_decision", {"p_story_id": "00000000-0000-0000-0000-000000000000", "p_decision": "approved"}),
        ("rpc_request_run", {"p_niche": "auto", "p_note": "uji service role"}),
    ]
    for name, payload in rpc_neg:
        st, body = supabase_request(
            "POST", f"/rest/v1/rpc/{name}", role="service_role", body=payload, env_path=args.env_file
        )
        msg = str(body)
        ok = ("akses ditolak" in msg) and st >= 400
        rep.add("rpc-service-role", f"{name} ditolak penjaga role", "PASS" if ok else "FAIL")

    # (b) Peran authenticated
    jwt = None
    if args.jwt_file:
        jwt = Path(args.jwt_file).read_text(encoding="utf-8").strip()
    if not jwt:
        blocked = True
        rep.add("authenticated", "seluruh bagian (b)", "BLOCKED", "butuh --jwt-file dari get_admin_jwt.py")
    else:
        for t in TABLES + VIEWS:
            st, _ = supabase_request(
                "GET", f"/rest/v1/{t}?select=*&limit=5", role="anon", jwt=jwt, env_path=args.env_file
            )
            rep.add("authenticated", f"GET {t} -> 200", "PASS" if st == 200 else "FAIL")

        st, _ = supabase_request(
            "POST",
            "/rest/v1/run_requests",
            role="anon",
            jwt=jwt,
            body={"niche_override": "auto", "note": "tulis langsung tolak"},
            env_path=args.env_file,
        )
        rep.add("authenticated", "POST run_requests langsung -> ditolak 4xx", "PASS" if 400 <= st < 500 else "FAIL")

        # Uji positif rpc_request_run + anti-klik-ganda + pembersihan
        st1, req_row = supabase_request(
            "POST",
            "/rest/v1/rpc/rpc_request_run",
            role="anon",
            jwt=jwt,
            body={"p_niche": "auto", "p_story_code": None, "p_note": "TEST-SEC-RUNREQ"},
            env_path=args.env_file,
        )
        req_id = req_row.get("id") if isinstance(req_row, dict) else None
        rep.add(
            "authenticated",
            "RPC rpc_request_run(auto) -> 200 status=pending",
            "PASS" if (st1 == 200 and req_id and req_row.get("status") == "pending") else "FAIL",
        )
        if req_id:
            st2, dup_body = supabase_request(
                "POST",
                "/rest/v1/rpc/rpc_request_run",
                role="anon",
                jwt=jwt,
                body={"p_niche": "auto", "p_story_code": None, "p_note": "TEST-SEC-DUP"},
                env_path=args.env_file,
            )
            rep.add(
                "authenticated",
                "RPC rpc_request_run kedua saat masih pending -> ditolak penjaga antrean aktif",
                "PASS" if (st2 >= 400 and "antrean aktif" in str(dup_body)) else "FAIL",
            )
            supabase_request(
                "DELETE",
                f"/rest/v1/run_requests?id=eq.{req_id}",
                role="service_role",
                env_path=args.env_file,
            )
            supabase_request(
                "DELETE",
                "/rest/v1/agent_messages?topic=eq.manual-trigger:run_request&body=like.*TEST-SEC-RUNREQ*",
                role="service_role",
                env_path=args.env_file,
            )

        # Uji stories + rpc_human_gate_decision + rpc_toggle_autopilot + rpc_update_system_config
        st, created = supabase_request(
            "POST",
            "/rest/v1/stories",
            role="service_role",
            body={"story_code": TEST_STORY_CODE, "part_number": 1, "niche": "mistis_pov", "topic_summary": "Uji keamanan"},
            env_path=args.env_file,
        )
        test_id = created[0].get("id") if st in (200, 201) and isinstance(created, list) and created else None
        rep.add("authenticated", "baris uji stories dibuat via service-role", "PASS" if test_id else "FAIL")
        if test_id:
            st, _ = supabase_request(
                "POST",
                "/rest/v1/stories",
                role="anon",
                jwt=jwt,
                body={"story_code": "TEST-3A-SEC-2", "part_number": 1, "niche": "mistis_pov", "topic_summary": "tolak"},
                env_path=args.env_file,
            )
            rep.add("authenticated", "POST stories langsung -> ditolak 4xx", "PASS" if 400 <= st < 500 else "FAIL")
            st, _ = supabase_request(
                "PATCH",
                f"/rest/v1/stories?id=eq.{test_id}",
                role="anon",
                jwt=jwt,
                body={"topic_summary": "tolak"},
                env_path=args.env_file,
            )
            rep.add("authenticated", "PATCH stories langsung -> ditolak 4xx", "PASS" if 400 <= st < 500 else "FAIL")
            st, body = supabase_request(
                "POST",
                "/rest/v1/rpc/rpc_toggle_autopilot",
                role="anon",
                jwt=jwt,
                body={"p_enabled": False},
                env_path=args.env_file,
            )
            rep.add("authenticated", "RPC toggle_autopilot(false) -> 200", "PASS" if (st == 200 and body is False) else "FAIL")
            st, body = supabase_request(
                "POST",
                "/rest/v1/rpc/rpc_human_gate_decision",
                role="anon",
                jwt=jwt,
                body={"p_story_id": test_id, "p_decision": "approved", "p_note": "uji v16.2"},
                env_path=args.env_file,
            )
            rep.add(
                "authenticated",
                "RPC human_gate approve -> scheduled",
                "PASS" if (st == 200 and isinstance(body, dict) and body.get("status") == "scheduled") else "FAIL",
            )
            st, _ = supabase_request(
                "POST",
                "/rest/v1/rpc/rpc_update_system_config",
                role="anon",
                jwt=jwt,
                body={"p_key": "pause_reason", "p_value": "uji-v16-2"},
                env_path=args.env_file,
            )
            rep.add("authenticated", "RPC update_system_config -> 200", "PASS" if st == 200 else "FAIL")
            if st == 200:
                supabase_request(
                    "POST",
                    "/rest/v1/rpc/rpc_update_system_config",
                    role="anon",
                    jwt=jwt,
                    body={"p_key": "pause_reason", "p_value": None},
                    env_path=args.env_file,
                )
            supabase_request("DELETE", f"/rest/v1/stories?story_code=eq.{TEST_STORY_CODE}", role="service_role", env_path=args.env_file)
            supabase_request("DELETE", f"/rest/v1/agent_messages?ref_id=eq.{TEST_STORY_CODE}", role="service_role", env_path=args.env_file)

    print(json.dumps(rep.summary(), indent=2, ensure_ascii=False))
    counts = rep.summary()["counts"]
    if counts.get("FAIL"):
        return 1
    if blocked or counts.get("BLOCKED"):
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
