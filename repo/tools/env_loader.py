#!/usr/bin/env python3
"""Loader konfigurasi & klien HTTP standalone bebas konektor internal Muse.

Membaca variabel lingkungan dari os.environ dengan fallback ke berkas .env di
akar repo (mode 0600, diabaikan git). Tidak pernah mencetak nilai rahasia ke
stdout/stderr atau pesan eksepsi, menolak semua HTTP redirect (NoRedirect),
dan menyediakan helper standar untuk Supabase (service_role & anon) serta
Telegram Bot API.
"""
from __future__ import annotations

import json
import os
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_ENV_PATH = REPO_ROOT / ".env"
DEFAULT_SUPABASE_URL = "https://kjnjwgteeubcljjcjbiw.supabase.co"
DEFAULT_TELEGRAM_CHAT_ID = "609492771"
USER_AGENT = (
    "Mozilla/5.0 (compatible; Google-Agent; "
    "+https://developers.google.com/crawling/docs/crawlers-fetchers/google-agent)"
)


class NoRedirect(urllib.request.HTTPRedirectHandler):
    """Tolak seluruh redirect HTTP agar token/header tidak bocor lintas host."""

    def redirect_request(self, *args: Any) -> None:
        raise RuntimeError("redirect HTTP ditolak demi keamanan endpoint")


def load_dotenv_dict(env_path: Path | str | None = None) -> dict[str, str]:
    """Baca berkas .env sederhana tanpa pustaka eksternal."""
    target = Path(env_path) if env_path else DEFAULT_ENV_PATH
    values: dict[str, str] = {}
    if target.is_file():
        for raw_line in target.read_text(encoding="utf-8").splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, val = line.split("=", 1)
            k = key.strip()
            v = val.strip()
            if len(v) >= 2 and ((v[0] == '"' and v[-1] == '"') or (v[0] == "'" and v[-1] == "'")):
                v = v[1:-1]
            if k:
                values[k] = v
    return values


def get_env(key: str, default: str = "", env_path: Path | str | None = None) -> str:
    """Ambil variabel dari os.environ lebih dulu, lalu fallback ke .env."""
    if key in os.environ and os.environ[key].strip():
        return os.environ[key].strip()
    file_vals = load_dotenv_dict(env_path)
    return file_vals.get(key, default).strip()


def require_env(key: str, env_path: Path | str | None = None) -> str:
    """Wajibkan variabel lingkungan terisi tanpa membocorkan nilainya."""
    val = get_env(key, "", env_path=env_path)
    if not val:
        raise RuntimeError(
            f"Variabel kredensial wajib '{key}' belum disetel di environment atau repo/.env"
        )
    return val


def get_supabase_base_url(env_path: Path | str | None = None) -> str:
    url = get_env("SUPABASE_URL", DEFAULT_SUPABASE_URL, env_path=env_path).rstrip("/")
    if not url.startswith("https://"):
        raise RuntimeError("SUPABASE_URL wajib memakai skema https://")
    return url


def supabase_request(
    method: str,
    path: str,
    *,
    role: str = "service_role",
    jwt: str | None = None,
    body: Any = None,
    prefer: str | None = None,
    extra_headers: dict[str, str] | None = None,
    raw_bytes: bytes | None = None,
    content_type: str | None = None,
    timeout: int = 30,
    env_path: Path | str | None = None,
) -> tuple[int, Any]:
    """Kirim permintaan HTTPS langsung ke Supabase tanpa surrogate Muse."""
    base = get_supabase_base_url(env_path)
    if role == "service_role":
        api_key = require_env("SUPABASE_SERVICE_ROLE_KEY", env_path=env_path)
    elif role == "anon":
        api_key = require_env("SUPABASE_ANON_KEY", env_path=env_path)
    else:
        raise ValueError(f"Peran Supabase tidak dikenal: {role}")

    clean_path = "/" + path.lstrip("/")
    headers: dict[str, str] = {
        "Accept": "application/json",
        "apikey": api_key,
        "User-Agent": USER_AGENT,
    }
    if jwt:
        headers["Authorization"] = f"Bearer {jwt}"
    elif role == "service_role":
        headers["Authorization"] = f"Bearer {api_key}"

    payload: bytes | None = None
    if raw_bytes is not None:
        payload = raw_bytes
        headers["Content-Type"] = content_type or "application/octet-stream"
    elif body is not None:
        payload = json.dumps(body, ensure_ascii=False).encode("utf-8")
        headers["Content-Type"] = content_type or "application/json"
        if prefer is None and method.upper() in ("POST", "PATCH"):
            headers["Prefer"] = "return=representation"

    if prefer:
        headers["Prefer"] = prefer
    if extra_headers:
        headers.update(extra_headers)

    req = urllib.request.Request(
        base + clean_path,
        data=payload,
        headers=headers,
        method=method.upper(),
    )
    opener = urllib.request.build_opener(NoRedirect())
    try:
        with opener.open(req, timeout=timeout) as resp:
            raw = resp.read().decode("utf-8", errors="replace")
            if not raw:
                return resp.status, {}
            try:
                return resp.status, json.loads(raw)
            except json.JSONDecodeError:
                return resp.status, {"raw": raw[:300]}
    except urllib.error.HTTPError as exc:
        raw = exc.read().decode("utf-8", errors="replace")
        try:
            return exc.code, json.loads(raw) if raw else {}
        except json.JSONDecodeError:
            return exc.code, {"raw": raw[:300]}


def telegram_request(
    api_method: str,
    payload: dict[str, Any] | None = None,
    *,
    timeout: int = 30,
    env_path: Path | str | None = None,
) -> tuple[int, dict[str, Any]]:
    """Panggil Telegram Bot API langsung memakai TELEGRAM_BOT_TOKEN dari .env."""
    token = require_env("TELEGRAM_BOT_TOKEN", env_path=env_path)
    clean_method = api_method.strip().lstrip("/")
    url = f"https://api.telegram.org/bot{token}/{clean_method}"
    data = json.dumps(payload or {}, ensure_ascii=False).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=data,
        headers={
            "Accept": "application/json",
            "Content-Type": "application/json",
            "User-Agent": USER_AGENT,
        },
        method="POST",
    )
    opener = urllib.request.build_opener(NoRedirect())
    try:
        with opener.open(req, timeout=timeout) as resp:
            raw = resp.read().decode("utf-8", errors="replace")
            return resp.status, json.loads(raw) if raw else {}
    except urllib.error.HTTPError as exc:
        raw = exc.read().decode("utf-8", errors="replace")
        try:
            return exc.code, json.loads(raw) if raw else {}
        except json.JSONDecodeError:
            return exc.code, {"ok": False, "description": raw[:240]}
