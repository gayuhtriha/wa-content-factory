#!/usr/bin/env python3
"""Orkestrator Provisioning & Deploy Otonom 1-Perintah — WA Content Factory v16.2.

Menjalankan 6 tahap migrasi cloud mandiri secara otomatis begitu berkas `.env`
tersedia (tanpa mencetak nilai rahasia ke stdout/stderr/log):

  Tahap 1 : Preflight artefak lokal, ekstraksi SUPABASE_ANON_KEY dari space/index.html,
            pembangkitan token kriptografis internal (TELEGRAM_WEBHOOK_SECRET,
            RENDERER_API_KEY, WORKER_DISPATCH_TOKEN), & audit kebocoran secret.
  Tahap 2 : Supabase Live Migration (`20261209_v16_2_run_requests.sql` via Management
            API / psql / deteksi PostgREST), verifikasi bucket `carousel-slides`,
            kunci keamanan `autopilot_enabled = FALSE`, & audit RLS.
  Tahap 3 : Sinkronisasi ke repo privat GitHub (mendukung repo yang SUDAH ADA dengan
            menjaga riwayat komit lama secara fast-forward tanpa force-push, serta
            Fine-grained PAT khusus 1 repo), push via transient GIT_ASKPASS, &
            enkripsi SealedBox untuk GitHub Actions Secrets.
  Tahap 4 : Deploy Mission Control v16.2 (`space/`) ke Cloudflare Pages
            (`wa-content-factory-mc.pages.dev`).
  Tahap 5 : Deploy Cloudflare Edge Worker (`wa-content-factory-edge`) via REST API
            murni (ES Module + 1 Slot Cron Tunggal + Worker Secrets) & ikat Telegram
            `setWebhook` (< 200 ms Human Gate callback).
  Tahap 6 : Uji jabat tangan live (Gemini API, Telegram Bot & Webhook, Google Drive
            Root Folder, dan Edge Worker `/health`).
"""
from __future__ import annotations

import argparse
import base64
import json
import os
import re
import secrets
import shutil
import stat
import subprocess
import sys
import tempfile
import urllib.error
import urllib.parse
import urllib.request
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

TOOLS_DIR = Path(__file__).resolve().parent
REPO_ROOT = TOOLS_DIR.parent
PROJECT_ROOT = REPO_ROOT.parent
SPACE_ROOT = PROJECT_ROOT / "space"
MIGRATION_SQL_PATH = REPO_ROOT / "supabase" / "migrations" / "20261209_v16_2_run_requests.sql"
WORKER_DIR = REPO_ROOT / "cloudflare-worker"
WORKFLOW_YML_PATH = PROJECT_ROOT / ".github" / "workflows" / "wa-factory-pipeline.yml"

sys.path.insert(0, str(TOOLS_DIR))
import env_loader  # noqa: E402

DEFAULT_PAGES_PROJECT = "wa-content-factory-mc"
DEFAULT_WORKER_NAME = "wa-content-factory-edge"
DEFAULT_GITHUB_REPO = "gayuhtriha/wa-content-factory"
WORKER_CRONS = ["*/5 * * * *"]

CORE_REQUIRED_KEYS = [
    "SUPABASE_SERVICE_ROLE_KEY",
    "GEMINI_API_KEY",
    "TELEGRAM_BOT_TOKEN",
]
CLOUD_DEPLOY_KEYS = [
    "GITHUB_TOKEN",
    "CLOUDFLARE_API_TOKEN",
    "CLOUDFLARE_ACCOUNT_ID",
]
DRIVE_KEYS = [
    "GOOGLE_DRIVE_CLIENT_ID",
    "GOOGLE_DRIVE_CLIENT_SECRET",
    "GOOGLE_DRIVE_REFRESH_TOKEN",
    "GOOGLE_DRIVE_ROOT_FOLDER_ID",
]
AUTO_GENERATED_INTERNAL_KEYS = [
    "TELEGRAM_WEBHOOK_SECRET",
    "RENDERER_API_KEY",
    "WORKER_DISPATCH_TOKEN",
]
GITHUB_ACTIONS_SECRET_KEYS = [
    "SUPABASE_URL",
    "SUPABASE_SERVICE_ROLE_KEY",
    "SUPABASE_ANON_KEY",
    "GEMINI_API_KEY",
    "MODEL_PROFILE",
    "TELEGRAM_BOT_TOKEN",
    "TELEGRAM_CHAT_ID",
    "GOOGLE_DRIVE_CLIENT_ID",
    "GOOGLE_DRIVE_CLIENT_SECRET",
    "GOOGLE_DRIVE_REFRESH_TOKEN",
    "GOOGLE_DRIVE_ROOT_FOLDER_ID",
    "IG_ACCESS_TOKEN",
    "IG_USER_ID",
    "THREADS_ACCESS_TOKEN",
    "THREADS_USER_ID",
    "TIKTOK_ACCESS_TOKEN",
]
WORKER_SECRET_KEYS = [
    "SUPABASE_URL",
    "SUPABASE_SERVICE_ROLE_KEY",
    "TELEGRAM_BOT_TOKEN",
    "TELEGRAM_CHAT_ID",
    "TELEGRAM_WEBHOOK_SECRET",
    "GITHUB_TOKEN",
    "GITHUB_REPO",
    "WORKER_DISPATCH_TOKEN",
]


def mask_presence(value: str) -> str:
    """Laporkan status keterisian kunci tanpa pernah membocorkan isi secret."""
    clean = (value or "").strip()
    if not clean:
        return "MISSING"
    return f"SET(len={len(clean)})"


def http_json(
    method: str,
    url: str,
    *,
    headers: dict[str, str] | None = None,
    body: Any = None,
    raw_bytes: bytes | None = None,
    content_type: str | None = None,
    timeout: int = 40,
) -> tuple[int, Any]:
    """Klien HTTPS murni stdlib dengan User-Agent resmi & NoRedirect."""
    req_headers: dict[str, str] = {
        "Accept": "application/json",
        "User-Agent": env_loader.USER_AGENT,
    }
    if headers:
        req_headers.update(headers)

    payload: bytes | None = None
    if raw_bytes is not None:
        payload = raw_bytes
        if content_type:
            req_headers["Content-Type"] = content_type
    elif body is not None:
        payload = json.dumps(body, ensure_ascii=False).encode("utf-8")
        req_headers["Content-Type"] = content_type or "application/json"

    req = urllib.request.Request(url, data=payload, headers=req_headers, method=method.upper())
    opener = urllib.request.build_opener(env_loader.NoRedirect())
    try:
        with opener.open(req, timeout=timeout) as resp:
            raw = resp.read().decode("utf-8", errors="replace")
            if not raw:
                return resp.status, {}
            try:
                return resp.status, json.loads(raw)
            except json.JSONDecodeError:
                return resp.status, {"raw": raw[:400]}
    except urllib.error.HTTPError as exc:
        raw = exc.read().decode("utf-8", errors="replace")
        try:
            return exc.code, json.loads(raw) if raw else {}
        except json.JSONDecodeError:
            return exc.code, {"raw": raw[:400]}


def extract_anon_key_from_space() -> str:
    """Ambil SUPABASE_ANON_KEY publik dari space/index.html bila kosong di .env."""
    index_html = SPACE_ROOT / "index.html"
    if not index_html.is_file():
        return ""
    text = index_html.read_text(encoding="utf-8", errors="replace")
    match = re.search(r'anonKey\s*:\s*["\'](eyJ[A-Za-z0-9._-]+)["\']', text)
    if match:
        return match.group(1).strip()
    match2 = re.search(r'SUPABASE_ANON_KEY\s*[:=]\s*["\'](eyJ[A-Za-z0-9._-]+)["\']', text)
    return match2.group(1).strip() if match2 else ""


def discover_env_file(explicit_path: str | None, scan_dirs: list[str] | None = None) -> Path | None:
    """Temukan berkas .env aktif tanpa membaca berkas proyek lain yang tidak relevan."""
    if explicit_path:
        p = Path(explicit_path).expanduser().resolve()
        return p if p.is_file() else None

    candidates = [
        REPO_ROOT / ".env",
        PROJECT_ROOT / ".env",
    ]
    for d in scan_dirs or []:
        dp = Path(d).expanduser()
        if dp.is_dir():
            for child in sorted(dp.iterdir()):
                if child.is_file() and (
                    child.name == ".env"
                    or child.name.startswith(".env.")
                    or ("wa_content_factory" in child.name.lower() and child.suffix in ("", ".env", ".txt"))
                ):
                    candidates.append(child)

    for cand in candidates:
        if cand.is_file():
            parsed = env_loader.load_dotenv_dict(cand)
            if any(parsed.get(k, "").strip() for k in CORE_REQUIRED_KEYS + CLOUD_DEPLOY_KEYS):
                return cand
    return (REPO_ROOT / ".env") if (REPO_ROOT / ".env").is_file() else None


def build_effective_config(env_file: Path | None, persist_generated: bool = False) -> tuple[dict[str, str], list[str]]:
    """Gabungkan os.environ + berkas .env + default aman + pembangkitan token internal."""
    file_vals = env_loader.load_dotenv_dict(env_file) if env_file else {}
    cfg: dict[str, str] = {}
    all_keys = set(file_vals.keys()) | set(
        CORE_REQUIRED_KEYS
        + CLOUD_DEPLOY_KEYS
        + DRIVE_KEYS
        + AUTO_GENERATED_INTERNAL_KEYS
        + GITHUB_ACTIONS_SECRET_KEYS
        + WORKER_SECRET_KEYS
        + [
            "SUPABASE_ADMIN_EMAIL",
            "SUPABASE_ADMIN_PASSWORD",
            "SUPABASE_ACCESS_TOKEN",
            "SUPABASE_DB_URL",
            "DATABASE_URL",
            "CLOUDFLARE_PAGES_PROJECT",
            "CLOUDFLARE_WORKER_NAME",
        ]
    )
    for k in all_keys:
        if k in os.environ and os.environ[k].strip():
            cfg[k] = os.environ[k].strip()
        elif file_vals.get(k, "").strip():
            cfg[k] = file_vals[k].strip()
        else:
            cfg[k] = ""

    if not cfg.get("SUPABASE_URL"):
        cfg["SUPABASE_URL"] = env_loader.DEFAULT_SUPABASE_URL
    if not cfg.get("SUPABASE_ADMIN_EMAIL"):
        cfg["SUPABASE_ADMIN_EMAIL"] = "gayuh3@gmail.com"
    if not cfg.get("TELEGRAM_CHAT_ID"):
        cfg["TELEGRAM_CHAT_ID"] = env_loader.DEFAULT_TELEGRAM_CHAT_ID
    if not cfg.get("MODEL_PROFILE"):
        cfg["MODEL_PROFILE"] = "SIMULASI"
    if not cfg.get("GITHUB_REPO"):
        cfg["GITHUB_REPO"] = DEFAULT_GITHUB_REPO
    if not cfg.get("CLOUDFLARE_PAGES_PROJECT"):
        cfg["CLOUDFLARE_PAGES_PROJECT"] = DEFAULT_PAGES_PROJECT
    if not cfg.get("CLOUDFLARE_WORKER_NAME"):
        cfg["CLOUDFLARE_WORKER_NAME"] = DEFAULT_WORKER_NAME
    if not cfg.get("SUPABASE_ANON_KEY"):
        cfg["SUPABASE_ANON_KEY"] = extract_anon_key_from_space()

    generated_now: list[str] = []
    for gen_key in AUTO_GENERATED_INTERNAL_KEYS:
        if not cfg.get(gen_key):
            cfg[gen_key] = secrets.token_hex(32)
            generated_now.append(gen_key)

    if persist_generated and generated_now:
        target = env_file or (REPO_ROOT / ".env")
        existing_lines = target.read_text(encoding="utf-8").splitlines() if target.is_file() else []
        updated_keys: set[str] = set()
        new_lines: list[str] = []
        for line in existing_lines:
            stripped = line.strip()
            if stripped and not stripped.startswith("#") and "=" in stripped:
                k, v = stripped.split("=", 1)
                k = k.strip()
                if k in generated_now and not v.strip():
                    new_lines.append(f"{k}={cfg[k]}")
                    updated_keys.add(k)
                    continue
            new_lines.append(line)
        for k in generated_now:
            if k not in updated_keys:
                new_lines.append(f"{k}={cfg[k]}")
        target.write_text("\n".join(new_lines).rstrip() + "\n", encoding="utf-8")
        os.chmod(target, stat.S_IRUSR | stat.S_IWUSR)

    return cfg, generated_now


def stage1_local_preflight(cfg: dict[str, str], generated_now: list[str]) -> dict[str, Any]:
    """Verifikasi integritas kode sumber standalone, keamanan secret frontend, & artefak deploy."""
    checks: dict[str, bool] = {
        "space_index_exists": (SPACE_ROOT / "index.html").is_file(),
        "migration_v16_2_exists": MIGRATION_SQL_PATH.is_file(),
        "worker_entry_exists": (WORKER_DIR / "src" / "index.js").is_file(),
        "worker_wrangler_exists": (WORKER_DIR / "wrangler.toml").is_file(),
        "github_workflow_exists": WORKFLOW_YML_PATH.is_file(),
        "dag_runner_exists": (REPO_ROOT / "engine" / "dag_runner.py").is_file(),
        "supabase_anon_key_resolved": bool(cfg.get("SUPABASE_ANON_KEY")),
        "single_slot_cloudflare_cron": len(WORKER_CRONS) == 1,
    }

    forbidden_frontend = ("SUPABASE_SERVICE_ROLE_KEY", "GEMINI_API_KEY", "TELEGRAM_BOT_TOKEN")
    fe_clean = True
    for p in SPACE_ROOT.rglob("*"):
        if p.is_file() and p.suffix in (".html", ".js", ".css", ".json") and p.name != "qa-suite.js":
            txt = p.read_text(encoding="utf-8", errors="replace")
            if any(tok in txt for tok in forbidden_frontend):
                fe_clean = False
                break
    checks["frontend_zero_server_secrets"] = fe_clean

    muse_patterns = ("/opt/muse/", "hsurr:", "custom.supabase", "custom.telegram")
    runtime_roots = [
        SPACE_ROOT,
        REPO_ROOT / "engine",
        REPO_ROOT / "tools",
        REPO_ROOT / "agents",
        REPO_ROOT / "renderer",
        REPO_ROOT / "cloudflare-worker",
        REPO_ROOT / "supabase",
    ]
    muse_clean = True
    for root in runtime_roots:
        if not root.exists():
            continue
        for p in root.rglob("*"):
            if not p.is_file() or "node_modules" in p.parts or "__pycache__" in p.parts:
                continue
            if p.name in ("auto_provision.py", "qa-suite.js"):
                continue
            if p.suffix in (".py", ".js", ".mjs", ".html", ".json", ".md", ".sql", ".yml", ".toml"):
                txt = p.read_text(encoding="utf-8", errors="replace")
                if any(mp in txt for mp in muse_patterns):
                    muse_clean = False
                    break
    checks["zero_muse_connector_dependencies"] = muse_clean

    sql_txt = MIGRATION_SQL_PATH.read_text(encoding="utf-8") if MIGRATION_SQL_PATH.is_file() else ""
    checks["sql_defines_run_requests_and_rpc"] = bool(
        re.search(r"CREATE\s+TABLE\s+IF\s+NOT\s+EXISTS\s+(?:public\.)?run_requests\b", sql_txt, re.IGNORECASE)
        and re.search(r"CREATE\s+OR\s+REPLACE\s+FUNCTION\s+(?:public\.)?rpc_request_run\b", sql_txt, re.IGNORECASE)
    )

    missing_core = [k for k in CORE_REQUIRED_KEYS if not cfg.get(k)]
    missing_cloud = [k for k in CLOUD_DEPLOY_KEYS if not cfg.get(k)]
    missing_drive = [k for k in DRIVE_KEYS if not cfg.get(k)]

    passed = all(checks.values())
    return {
        "stage": "1_local_preflight",
        "status": "PASSED" if passed else "FAILED",
        "checks": checks,
        "auto_generated_internal_tokens": generated_now,
        "credential_inventory": {
            k: mask_presence(cfg.get(k, ""))
            for k in (
                CORE_REQUIRED_KEYS
                + CLOUD_DEPLOY_KEYS
                + DRIVE_KEYS
                + ["SUPABASE_ANON_KEY", "SUPABASE_ACCESS_TOKEN", "SUPABASE_DB_URL", "SUPABASE_ADMIN_PASSWORD"]
            )
        },
        "missing_core_keys": missing_core,
        "missing_cloud_keys": missing_cloud,
        "missing_drive_keys": missing_drive,
    }


def parse_supabase_project_ref(supabase_url: str) -> str:
    host = urllib.parse.urlparse(supabase_url).hostname or ""
    return host.split(".")[0] if ".supabase.co" in host else ""


def stage2_supabase_provision(cfg: dict[str, str], dry_run: bool) -> dict[str, Any]:
    """Migrasi tabel run_requests + rpc_request_run, cek bucket carousel-slides & kunci autopilot=FALSE."""
    if dry_run:
        return {
            "stage": "2_supabase_migration_and_security",
            "status": "DRY_RUN_READY",
            "target_url": cfg["SUPABASE_URL"],
            "migration_file": str(MIGRATION_SQL_PATH.relative_to(PROJECT_ROOT)),
        }
    if not cfg.get("SUPABASE_SERVICE_ROLE_KEY"):
        return {
            "stage": "2_supabase_migration_and_security",
            "status": "STANDBY_MISSING_ENV",
            "required": ["SUPABASE_SERVICE_ROLE_KEY"],
        }

    base = cfg["SUPABASE_URL"].rstrip("/")
    sr = cfg["SUPABASE_SERVICE_ROLE_KEY"]
    sr_headers = {
        "apikey": sr,
        "Authorization": f"Bearer {sr}",
    }

    code, _ = http_json("GET", f"{base}/rest/v1/run_requests?select=id&limit=1", headers=sr_headers)
    migration_action = "already_present"

    if code != 200:
        sql_text = MIGRATION_SQL_PATH.read_text(encoding="utf-8")
        project_ref = parse_supabase_project_ref(base)
        db_url = cfg.get("SUPABASE_DB_URL") or cfg.get("DATABASE_URL") or ""

        if cfg.get("SUPABASE_ACCESS_TOKEN") and project_ref:
            m_code, _ = http_json(
                "POST",
                f"https://api.supabase.com/v1/projects/{project_ref}/database/query",
                headers={"Authorization": f"Bearer {cfg['SUPABASE_ACCESS_TOKEN']}"},
                body={"query": sql_text},
                timeout=60,
            )
            migration_action = "applied_via_management_api" if m_code in (200, 201) else f"management_api_http_{m_code}"
        elif db_url and shutil.which("psql"):
            proc = subprocess.run(
                ["psql", db_url, "-v", "ON_ERROR_STOP=1", "-f", str(MIGRATION_SQL_PATH)],
                capture_output=True,
                text=True,
                timeout=60,
            )
            migration_action = "applied_via_psql" if proc.returncode == 0 else "psql_error"
        else:
            migration_action = "manual_sql_editor_needed"

        code, _ = http_json("GET", f"{base}/rest/v1/run_requests?select=id&limit=1", headers=sr_headers)

    run_requests_live = code == 200

    b_code, _ = http_json("GET", f"{base}/storage/v1/bucket/carousel-slides", headers=sr_headers)
    bucket_status = "exists"
    if b_code == 404:
        c_code, _ = http_json(
            "POST",
            f"{base}/storage/v1/bucket",
            headers=sr_headers,
            body={
                "id": "carousel-slides",
                "name": "carousel-slides",
                "public": True,
                "file_size_limit": 5242880,
                "allowed_mime_types": ["image/png", "image/jpeg", "image/webp"],
            },
        )
        bucket_status = "created" if c_code in (200, 201) else f"create_http_{c_code}"
    elif b_code == 200:
        bucket_status = "verified_live"

    sc_code, sc_rows = http_json(
        "GET",
        f"{base}/rest/v1/system_config?id=eq.1&select=id,autopilot_enabled,monthly_budget_cap_idr",
        headers=sr_headers,
    )
    autopilot_safe = False
    if sc_code == 200 and isinstance(sc_rows, list) and sc_rows:
        if sc_rows[0].get("autopilot_enabled") is True:
            http_json(
                "PATCH",
                f"{base}/rest/v1/system_config?id=eq.1",
                headers={**sr_headers, "Prefer": "return=representation"},
                body={"autopilot_enabled": False},
            )
        autopilot_safe = True

    sec_cmd = [sys.executable, str(TOOLS_DIR / "test_supabase_security.py")]
    sec_env = {**os.environ, **{k: v for k, v in cfg.items() if v}}
    if not cfg.get("SUPABASE_ADMIN_PASSWORD"):
        sec_cmd.append("--offline-static-sql")
    sec_proc = subprocess.run(sec_cmd, env=sec_env, capture_output=True, text=True, timeout=60)

    ok = run_requests_live and bucket_status in ("verified_live", "created") and sec_proc.returncode == 0
    return {
        "stage": "2_supabase_migration_and_security",
        "status": "PASSED" if ok else "ACTION_REQUIRED",
        "migration_action": migration_action,
        "run_requests_table_live": run_requests_live,
        "carousel_slides_bucket": bucket_status,
        "autopilot_forced_false": autopilot_safe,
        "security_audit_mode": "live_rls" if cfg.get("SUPABASE_ADMIN_PASSWORD") else "offline_static_sql",
        "security_audit_passed": sec_proc.returncode == 0,
    }


def encrypt_github_secret_nacl(public_key_b64: str, secret_value: str) -> str:
    """Enkripsi secret GitHub Actions memakai libsodium SealedBox (PyNaCl)."""
    try:
        from nacl import encoding, public  # type: ignore
    except ImportError:
        subprocess.run(
            [sys.executable, "-m", "pip", "install", "--quiet", "pynacl"],
            check=True,
            timeout=90,
        )
        from nacl import encoding, public  # type: ignore

    pk = public.PublicKey(public_key_b64.encode("utf-8"), encoding.Base64Encoder())
    sealed_box = public.SealedBox(pk)
    encrypted = sealed_box.encrypt(secret_value.encode("utf-8"))
    return base64.b64encode(encrypted).decode("utf-8")


def sync_git_tree_preserving_remote_history(
    work_dir: Path,
    remote_url: str,
    git_env: dict[str, str],
    default_branch: str = "main",
) -> bool:
    """Push pohon kerja terbaru ke remote sambil MENJAGA riwayat komit lama (fast-forward, 0 force-push)."""
    if not (work_dir / ".git").is_dir():
        subprocess.run(["git", "init", "-b", default_branch], cwd=work_dir, env=git_env, check=True)

    rem = subprocess.run(["git", "remote"], cwd=work_dir, capture_output=True, text=True)
    if "origin" in rem.stdout.split():
        subprocess.run(["git", "remote", "set-url", "origin", remote_url], cwd=work_dir, check=True)
    else:
        subprocess.run(["git", "remote", "add", "origin", remote_url], cwd=work_dir, check=True)

    # Cek apakah remote sudah memiliki branch aktif (repo lama yang dilanjutkan)
    fetch_proc = subprocess.run(
        ["git", "fetch", "--depth=5", "origin", default_branch],
        cwd=work_dir,
        env=git_env,
        capture_output=True,
        text=True,
        timeout=90,
    )
    if fetch_proc.returncode == 0:
        # Sambungkan HEAD ke komit terakhir origin/<branch> tanpa menyentuh file kerja lokal
        subprocess.run(
            ["git", "symbolic-ref", "HEAD", f"refs/heads/{default_branch}"],
            cwd=work_dir,
            env=git_env,
            check=True,
        )
        subprocess.run(
            ["git", "update-ref", f"refs/heads/{default_branch}", f"refs/remotes/origin/{default_branch}"],
            cwd=work_dir,
            env=git_env,
            check=True,
        )
        subprocess.run(["git", "reset", "--mixed", "HEAD"], cwd=work_dir, env=git_env, check=True)
    else:
        subprocess.run(["git", "checkout", "-B", default_branch], cwd=work_dir, env=git_env, check=True)

    subprocess.run(["git", "add", "-A"], cwd=work_dir, env=git_env, check=True)
    subprocess.run(["git", "reset", "-q", "--", ".env", "repo/.env"], cwd=work_dir, env=git_env)
    diff_cached = subprocess.run(["git", "diff", "--cached", "--quiet"], cwd=work_dir, env=git_env)
    if diff_cached.returncode != 0:
        subprocess.run(
            ["git", "commit", "-m", "feat(standalone): upgrade WA Content Factory to v16.2 autonomous DAG"],
            cwd=work_dir,
            env=git_env,
            check=True,
            capture_output=True,
        )

    push_proc = subprocess.run(
        ["git", "push", "-u", "origin", default_branch],
        cwd=work_dir,
        env=git_env,
        capture_output=True,
        text=True,
        timeout=120,
    )
    return push_proc.returncode == 0


def stage3_github_repo_and_secrets(cfg: dict[str, str], dry_run: bool) -> dict[str, Any]:
    """Sinkronkan ke repo privat GitHub (repo lama maupun baru), push fast-forward, & unggah Actions Secrets."""
    repo_slug = cfg["GITHUB_REPO"]
    if dry_run:
        return {
            "stage": "3_github_repo_and_actions_secrets",
            "status": "DRY_RUN_READY",
            "target_repo": repo_slug,
            "workflow": ".github/workflows/wa-factory-pipeline.yml",
            "secrets_to_sync": [k for k in GITHUB_ACTIONS_SECRET_KEYS if cfg.get(k)],
        }
    if not cfg.get("GITHUB_TOKEN"):
        return {
            "stage": "3_github_repo_and_actions_secrets",
            "status": "STANDBY_MISSING_ENV",
            "required": ["GITHUB_TOKEN"],
        }

    gh_token = cfg["GITHUB_TOKEN"]
    gh_headers = {
        "Authorization": f"Bearer {gh_token}",
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
    }
    _, repo_name = repo_slug.split("/", 1)

    r_code, r_data = http_json("GET", f"https://api.github.com/repos/{repo_slug}", headers=gh_headers)
    repo_action = "verified_existing"
    default_branch = "main"
    if r_code == 200 and isinstance(r_data, dict):
        default_branch = r_data.get("default_branch") or "main"
    elif r_code == 404:
        c_code, _ = http_json(
            "POST",
            "https://api.github.com/user/repos",
            headers=gh_headers,
            body={
                "name": repo_name,
                "private": True,
                "description": "WA Content Factory v16.2 — Standalone 17-Node Multi-Agent Content Pipeline",
                "auto_init": False,
            },
        )
        if c_code not in (200, 201):
            return {
                "stage": "3_github_repo_and_actions_secrets",
                "status": "FAILED",
                "reason": f"github_repo_not_found_or_fine_grained_pat_needs_repo_slug_http_{c_code}",
            }
        repo_action = "created_private_repo"
    else:
        return {
            "stage": "3_github_repo_and_actions_secrets",
            "status": "FAILED",
            "reason": f"github_get_repo_http_{r_code}",
        }

    gitignore_path = PROJECT_ROOT / ".gitignore"
    required_ignores = [
        ".env",
        ".env.*",
        "repo/.env",
        "repo/.env.*",
        "**/node_modules/",
        "**/__pycache__/",
        ".wrangler/",
        "*.pyc",
    ]
    existing_ig = gitignore_path.read_text(encoding="utf-8") if gitignore_path.is_file() else ""
    missing_ig = [pat for pat in required_ignores if pat not in existing_ig.splitlines()]
    if missing_ig:
        gitignore_path.write_text(
            (existing_ig.rstrip() + "\n" + "\n".join(missing_ig) + "\n").lstrip(),
            encoding="utf-8",
        )

    git_pushed = False
    with tempfile.TemporaryDirectory(prefix="waf_git_") as tmpd:
        askpass_script = Path(tmpd) / "askpass.sh"
        askpass_script.write_text(
            '#!/bin/sh\ncase "$1" in\n*Username*) echo "x-access-token" ;;\n*) echo "$WAF_EPHEMERAL_GH_TOKEN" ;;\nesac\n',
            encoding="utf-8",
        )
        os.chmod(askpass_script, 0o700)
        git_env = {
            **os.environ,
            "GIT_TERMINAL_PROMPT": "0",
            "GIT_ASKPASS": str(askpass_script),
            "WAF_EPHEMERAL_GH_TOKEN": gh_token,
            "GIT_AUTHOR_NAME": "Gayuh Autonomous Provisioner",
            "GIT_AUTHOR_EMAIL": cfg.get("SUPABASE_ADMIN_EMAIL", "gayuh3@gmail.com"),
            "GIT_COMMITTER_NAME": "Gayuh Autonomous Provisioner",
            "GIT_COMMITTER_EMAIL": cfg.get("SUPABASE_ADMIN_EMAIL", "gayuh3@gmail.com"),
        }
        remote_url = f"https://github.com/{repo_slug}.git"
        git_pushed = sync_git_tree_preserving_remote_history(
            PROJECT_ROOT,
            remote_url,
            git_env,
            default_branch=default_branch,
        )

    pk_code, pk_data = http_json(
        "GET",
        f"https://api.github.com/repos/{repo_slug}/actions/secrets/public-key",
        headers=gh_headers,
    )
    synced_secrets: list[str] = []
    if pk_code == 200 and pk_data.get("key") and pk_data.get("key_id"):
        for skey in GITHUB_ACTIONS_SECRET_KEYS:
            sval = cfg.get(skey, "")
            if not sval:
                continue
            enc_val = encrypt_github_secret_nacl(pk_data["key"], sval)
            s_code, _ = http_json(
                "PUT",
                f"https://api.github.com/repos/{repo_slug}/actions/secrets/{skey}",
                headers=gh_headers,
                body={"encrypted_value": enc_val, "key_id": pk_data["key_id"]},
            )
            if s_code in (201, 204):
                synced_secrets.append(skey)

    return {
        "stage": "3_github_repo_and_actions_secrets",
        "status": "PASSED" if (git_pushed and len(synced_secrets) >= 4) else "FAILED",
        "repo_action": repo_action,
        "repo": f"https://github.com/{repo_slug}",
        "default_branch": default_branch,
        "git_pushed": git_pushed,
        "synced_secret_names": synced_secrets,
    }


def stage4_cloudflare_pages(cfg: dict[str, str], dry_run: bool) -> dict[str, Any]:
    """Buat proyek Cloudflare Pages & deploy frontend Mission Control v16.2 (`space/`)."""
    project_name = cfg["CLOUDFLARE_PAGES_PROJECT"]
    pages_url = f"https://{project_name}.pages.dev"
    if dry_run:
        return {
            "stage": "4_cloudflare_pages_mission_control",
            "status": "DRY_RUN_READY",
            "project_name": project_name,
            "target_url": pages_url,
            "source_dir": "space/",
        }
    if not cfg.get("CLOUDFLARE_API_TOKEN") or not cfg.get("CLOUDFLARE_ACCOUNT_ID"):
        return {
            "stage": "4_cloudflare_pages_mission_control",
            "status": "STANDBY_MISSING_ENV",
            "required": ["CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ACCOUNT_ID"],
        }

    acct = cfg["CLOUDFLARE_ACCOUNT_ID"]
    cf_headers = {"Authorization": f"Bearer {cfg['CLOUDFLARE_API_TOKEN']}"}

    g_code, _ = http_json(
        "GET",
        f"https://api.cloudflare.com/client/v4/accounts/{acct}/pages/projects/{project_name}",
        headers=cf_headers,
    )
    if g_code == 404:
        http_json(
            "POST",
            f"https://api.cloudflare.com/client/v4/accounts/{acct}/pages/projects",
            headers=cf_headers,
            body={"name": project_name, "production_branch": "main"},
        )

    cf_env = {
        **os.environ,
        "CLOUDFLARE_API_TOKEN": cfg["CLOUDFLARE_API_TOKEN"],
        "CLOUDFLARE_ACCOUNT_ID": acct,
        "CI": "true",
    }
    deploy_proc = subprocess.run(
        [
            "npx",
            "--yes",
            "wrangler@3.99.0",
            "pages",
            "deploy",
            str(SPACE_ROOT),
            "--project-name",
            project_name,
            "--branch",
            "main",
        ],
        cwd=PROJECT_ROOT,
        env=cf_env,
        capture_output=True,
        text=True,
        timeout=180,
    )

    return {
        "stage": "4_cloudflare_pages_mission_control",
        "status": "PASSED" if deploy_proc.returncode == 0 else "FAILED",
        "project_name": project_name,
        "live_url": pages_url,
    }


def upload_worker_es_module_rest(acct: str, token: str, worker_name: str, js_source: str) -> tuple[int, Any]:
    """Unggah Cloudflare Worker ES Module murni via REST multipart/form-data (tanpa tergantung wrangler)."""
    boundary = f"----WAFWorkerBoundary{uuid.uuid4().hex}"
    metadata = {
        "main_module": "index.js",
        "compatibility_date": "2026-12-01",
    }
    parts: list[bytes] = []
    parts.append(
        (
            f"--{boundary}\r\n"
            'Content-Disposition: form-data; name="metadata"; filename="metadata.json"\r\n'
            "Content-Type: application/json\r\n\r\n"
            f"{json.dumps(metadata)}\r\n"
        ).encode("utf-8")
    )
    parts.append(
        (
            f"--{boundary}\r\n"
            'Content-Disposition: form-data; name="index.js"; filename="index.js"\r\n'
            "Content-Type: application/javascript+module\r\n\r\n"
            f"{js_source}\r\n"
        ).encode("utf-8")
    )
    parts.append(f"--{boundary}--\r\n".encode("utf-8"))
    raw_body = b"".join(parts)

    return http_json(
        "PUT",
        f"https://api.cloudflare.com/client/v4/accounts/{acct}/workers/scripts/{worker_name}",
        headers={"Authorization": f"Bearer {token}"},
        raw_bytes=raw_body,
        content_type=f"multipart/form-data; boundary={boundary}",
        timeout=60,
    )


def stage5_cloudflare_worker_and_telegram_webhook(cfg: dict[str, str], dry_run: bool) -> dict[str, Any]:
    """Deploy Cloudflare Edge Worker via REST API, pasang 1 Cron + Secrets, & setWebhook Telegram."""
    worker_name = cfg["CLOUDFLARE_WORKER_NAME"]
    if dry_run:
        return {
            "stage": "5_cloudflare_edge_worker_and_webhook",
            "status": "DRY_RUN_READY",
            "worker_name": worker_name,
            "cron_slots_used": len(WORKER_CRONS),
            "crons": WORKER_CRONS,
            "worker_secrets": WORKER_SECRET_KEYS,
        }
    if not cfg.get("CLOUDFLARE_API_TOKEN") or not cfg.get("CLOUDFLARE_ACCOUNT_ID"):
        return {
            "stage": "5_cloudflare_edge_worker_and_webhook",
            "status": "STANDBY_MISSING_ENV",
            "required": ["CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ACCOUNT_ID"],
        }

    acct = cfg["CLOUDFLARE_ACCOUNT_ID"]
    cf_token = cfg["CLOUDFLARE_API_TOKEN"]
    cf_headers = {"Authorization": f"Bearer {cf_token}"}
    js_source = (WORKER_DIR / "src" / "index.js").read_text(encoding="utf-8")

    up_code, _ = upload_worker_es_module_rest(acct, cf_token, worker_name, js_source)
    if up_code not in (200, 201):
        return {
            "stage": "5_cloudflare_edge_worker_and_webhook",
            "status": "FAILED",
            "reason": f"worker_upload_http_{up_code}",
        }

    bound_secrets: list[str] = []
    for skey in WORKER_SECRET_KEYS:
        sval = cfg.get(skey, "")
        if not sval:
            continue
        sc_code, _ = http_json(
            "PUT",
            f"https://api.cloudflare.com/client/v4/accounts/{acct}/workers/scripts/{worker_name}/secrets",
            headers=cf_headers,
            body={"name": skey, "text": sval, "type": "secret_text"},
        )
        if sc_code in (200, 201):
            bound_secrets.append(skey)

    cr_code, _ = http_json(
        "PUT",
        f"https://api.cloudflare.com/client/v4/accounts/{acct}/workers/scripts/{worker_name}/schedules",
        headers=cf_headers,
        body=[{"cron": c} for c in WORKER_CRONS],
    )

    http_json(
        "POST",
        f"https://api.cloudflare.com/client/v4/accounts/{acct}/workers/scripts/{worker_name}/subdomain",
        headers=cf_headers,
        body={"enabled": True},
    )
    sub_code, sub_body = http_json(
        "GET",
        f"https://api.cloudflare.com/client/v4/accounts/{acct}/workers/subdomain",
        headers=cf_headers,
    )
    subdomain = ""
    if sub_code == 200 and isinstance(sub_body, dict):
        subdomain = (sub_body.get("result") or {}).get("subdomain", "")

    worker_url = f"https://{worker_name}.{subdomain}.workers.dev" if subdomain else ""

    webhook_bound = False
    if worker_url and cfg.get("TELEGRAM_BOT_TOKEN"):
        tg_url = f"https://api.telegram.org/bot{cfg['TELEGRAM_BOT_TOKEN']}/setWebhook"
        tg_code, tg_res = http_json(
            "POST",
            tg_url,
            body={
                "url": f"{worker_url}/telegram-webhook",
                "secret_token": cfg["TELEGRAM_WEBHOOK_SECRET"],
                "allowed_updates": ["callback_query", "message"],
                "drop_pending_updates": False,
            },
        )
        webhook_bound = tg_code == 200 and bool(tg_res.get("ok"))

    return {
        "stage": "5_cloudflare_edge_worker_and_webhook",
        "status": "PASSED" if (up_code in (200, 201) and cr_code == 200) else "FAILED",
        "worker_url": worker_url,
        "cron_slots_used": len(WORKER_CRONS),
        "crons_bound": cr_code == 200,
        "bound_secret_names": bound_secrets,
        "telegram_webhook_bound": webhook_bound,
    }


def stage6_live_handshakes(cfg: dict[str, str], worker_url: str, dry_run: bool) -> dict[str, Any]:
    """Verifikasi koneksi aktual ke Gemini API, Telegram Bot, Google Drive, & Edge Worker /health."""
    if dry_run:
        return {
            "stage": "6_live_service_handshakes",
            "status": "DRY_RUN_READY",
            "targets": ["gemini_v1beta_models", "telegram_getMe", "google_drive_root_folder", "worker_health"],
        }

    results: dict[str, str] = {}

    if cfg.get("GEMINI_API_KEY"):
        g_code, _ = http_json(
            "GET",
            "https://generativelanguage.googleapis.com/v1beta/models?pageSize=5",
            headers={"x-goog-api-key": cfg["GEMINI_API_KEY"]},
        )
        results["gemini_api"] = "OK" if g_code == 200 else f"HTTP_{g_code}"
    else:
        results["gemini_api"] = "STANDBY_MISSING_KEY"

    if cfg.get("TELEGRAM_BOT_TOKEN"):
        t_code, t_body = http_json(
            "POST",
            f"https://api.telegram.org/bot{cfg['TELEGRAM_BOT_TOKEN']}/getMe",
            body={},
        )
        bot_user = ((t_body.get("result") or {}).get("username") or "") if isinstance(t_body, dict) else ""
        results["telegram_bot"] = f"OK(@{bot_user})" if (t_code == 200 and t_body.get("ok")) else f"HTTP_{t_code}"
    else:
        results["telegram_bot"] = "STANDBY_MISSING_KEY"

    if all(cfg.get(k) for k in DRIVE_KEYS):
        drv_env = {**os.environ, **{k: v for k, v in cfg.items() if v}}
        drv_proc = subprocess.run(
            [sys.executable, str(TOOLS_DIR / "drive.py"), "folder-get", cfg["GOOGLE_DRIVE_ROOT_FOLDER_ID"]],
            env=drv_env,
            capture_output=True,
            text=True,
            timeout=30,
        )
        results["google_drive_archive"] = "OK" if drv_proc.returncode == 0 else "ERROR"
    else:
        results["google_drive_archive"] = "STANDBY_MISSING_KEY"

    if worker_url:
        w_code, _ = http_json("GET", f"{worker_url}/health")
        results["edge_worker_health"] = "OK" if w_code == 200 else f"HTTP_{w_code}"
    else:
        results["edge_worker_health"] = "STANDBY_WORKER_NOT_DEPLOYED"

    any_live_ok = any(v.startswith("OK") for v in results.values())
    any_error = any(v.startswith("HTTP_") or v == "ERROR" for v in results.values())
    status = "FAILED" if any_error else ("PASSED" if any_live_ok else "STANDBY_MISSING_ENV")
    return {
        "stage": "6_live_service_handshakes",
        "status": status,
        "handshakes": results,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="WA Content Factory v16.2 Autonomous Cloud Provisioner")
    parser.add_argument("--env-file", help="Path eksplisit ke berkas .env")
    parser.add_argument("--scan-dir", action="append", default=[], help="Direktori tambahan untuk deteksi .env")
    parser.add_argument("--dry-run", action="store_true", help="Jalankan preflight lengkap tanpa mutasi cloud")
    parser.add_argument("--apply-live", action="store_true", help="Wajibkan seluruh kredensial inti & jalankan live")
    parser.add_argument("--init-env", action="store_true", help="Tulis token internal otomatis ke repo/.env")
    parser.add_argument("--json-out", help="Simpan ringkasan JSON tersanitasi ke berkas")
    args = parser.parse_args()

    env_file = discover_env_file(args.env_file, args.scan_dir)
    persist = bool(args.init_env or (not args.dry_run and env_file is not None))
    cfg, generated_now = build_effective_config(env_file, persist_generated=persist)

    s1 = stage1_local_preflight(cfg, generated_now)
    has_any_live_key = any(bool(cfg.get(k)) for k in CORE_REQUIRED_KEYS + CLOUD_DEPLOY_KEYS)

    if args.apply_live and (s1["missing_core_keys"] or s1["missing_cloud_keys"]):
        report = {
            "timestamp_utc": datetime.now(timezone.utc).isoformat(),
            "mode": "apply_live_blocked_missing_env",
            "env_file_detected": bool(env_file),
            "overall_status": "AWAITING_ENV_CREDENTIALS",
            "stages": [s1],
        }
        print(json.dumps(report, indent=2, ensure_ascii=False))
        return 2

    effective_dry_run = bool(args.dry_run)
    s2 = stage2_supabase_provision(cfg, dry_run=effective_dry_run)
    s3 = stage3_github_repo_and_secrets(cfg, dry_run=effective_dry_run)
    s4 = stage4_cloudflare_pages(cfg, dry_run=effective_dry_run)
    s5 = stage5_cloudflare_worker_and_telegram_webhook(cfg, dry_run=effective_dry_run)
    s6 = stage6_live_handshakes(cfg, worker_url=s5.get("worker_url", ""), dry_run=effective_dry_run)

    stages = [s1, s2, s3, s4, s5, s6]
    if effective_dry_run:
        overall = "DRY_RUN_PASSED" if s1["status"] == "PASSED" else "FAILED"
    elif not has_any_live_key:
        overall = "ARMED_STANDBY_AWAITING_ENV" if s1["status"] == "PASSED" else "FAILED"
    elif all(st["status"] == "PASSED" for st in stages):
        overall = "LIVE_PROVISIONED_GREEN"
    else:
        overall = "PARTIAL_OR_ACTION_REQUIRED"

    report = {
        "timestamp_utc": datetime.now(timezone.utc).isoformat(),
        "mode": "dry_run" if effective_dry_run else ("live_auto" if has_any_live_key else "auto_standby"),
        "env_file_detected": bool(env_file),
        "overall_status": overall,
        "stages": stages,
    }

    if args.json_out:
        out_p = Path(args.json_out)
        out_p.parent.mkdir(parents=True, exist_ok=True)
        out_p.write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    print(json.dumps(report, indent=2, ensure_ascii=False))
    return 0 if overall in ("DRY_RUN_PASSED", "ARMED_STANDBY_AWAITING_ENV", "LIVE_PROVISIONED_GREEN") else 1


if __name__ == "__main__":
    raise SystemExit(main())
