#!/usr/bin/env python3
"""Peroleh JWT pengguna admin Supabase Auth — Standalone (bebas konektor Muse).

Mekanisme aman tanpa kata sandi: Auth Admin API generate_link (magiclink)
memakai SUPABASE_SERVICE_ROLE_KEY, lalu POST /auth/v1/verify memakai
SUPABASE_ANON_KEY dengan token_hash untuk menerbitkan JWT sesi pendek.
JWT hanya ditulis ke berkas --out (mode 0600) atau dikembalikan di memori
proses pemanggil; tidak pernah dicetak ke log/layar.

PENJAGA: menolak berjalan bila email tidak ditemukan di daftar pengguna Auth
proyek agar generate_link tidak pernah membuat pengguna baru secara diam-diam.
"""
from __future__ import annotations

import argparse
import os
import sys
import urllib.parse
from pathlib import Path

TOOLS_DIR = Path(__file__).resolve().parent
if str(TOOLS_DIR) not in sys.path:
    sys.path.insert(0, str(TOOLS_DIR))

from env_loader import supabase_request  # noqa: E402


def list_auth_users(env_path: str | None = None) -> list[dict]:
    users: list[dict] = []
    page = 1
    while True:
        st, body = supabase_request(
            "GET",
            f"/auth/v1/admin/users?page={page}&per_page=100",
            role="service_role",
            env_path=env_path,
        )
        if st != 200:
            raise RuntimeError(f"daftar pengguna Auth gagal: HTTP {st}")
        batch = body.get("users", []) if isinstance(body, dict) else []
        users.extend(batch)
        if len(batch) < 100:
            return users
        page += 1


def mint_admin_jwt_in_memory(email: str, env_path: str | None = None) -> str:
    """Terbitkan JWT pengguna admin yang sudah terdaftar di memori (tanpa file)."""
    clean_email = email.strip().lower()
    users = list_auth_users(env_path=env_path)
    match = [u for u in users if str(u.get("email", "")).strip().lower() == clean_email]
    if not match:
        raise LookupError(
            f"BLOCKED: tidak ada pengguna Auth dengan email {email} "
            f"(proyek punya {len(users)} pengguna)."
        )
    user = match[0]
    st, body = supabase_request(
        "POST",
        "/auth/v1/admin/generate_link",
        role="service_role",
        body={"type": "magiclink", "email": user.get("email")},
        env_path=env_path,
    )
    if st != 200:
        raise RuntimeError(f"generate_link gagal: HTTP {st}")
    props = body if isinstance(body, dict) else {}
    action_link = props.get("action_link") or ""
    token_hash = None
    if action_link:
        q = urllib.parse.parse_qs(urllib.parse.urlparse(action_link).query)
        token_hash = (q.get("token_hash") or q.get("token") or [None])[0]

    session = None
    if token_hash:
        st, session = supabase_request(
            "POST",
            "/auth/v1/verify",
            role="anon",
            body={"type": "magiclink", "token_hash": token_hash},
            env_path=env_path,
        )
    if not session or not isinstance(session, dict) or not session.get("access_token"):
        otp = props.get("email_otp")
        if otp:
            st, session = supabase_request(
                "POST",
                "/auth/v1/verify",
                role="anon",
                body={"type": "magiclink", "token": otp, "email": user.get("email")},
                env_path=env_path,
            )
    if not isinstance(session, dict) or not session.get("access_token"):
        raise RuntimeError(f"verify magiclink gagal: HTTP {st}")
    return str(session["access_token"])


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Peroleh JWT admin Supabase Auth secara aman")
    ap.add_argument("--email", required=True, help="Email pengguna admin Auth proyek")
    ap.add_argument("--out", required=True, help="Berkas tujuan JWT (ditulis mode 0600)")
    ap.add_argument("--env-file", default=None, help="Path opsional ke berkas .env")
    args = ap.parse_args(argv)

    try:
        token = mint_admin_jwt_in_memory(args.email, env_path=args.env_file)
    except LookupError as exc:
        print(str(exc))
        return 2
    except Exception as exc:
        print(f"Gagal menerbitkan JWT admin: {exc}")
        return 1

    fd = os.open(args.out, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "w", encoding="utf-8") as handle:
        handle.write(token + "\n")
    print(f"JWT ditulis ke {args.out} (mode 0600). Hapus berkas segera sesudah pengujian.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
