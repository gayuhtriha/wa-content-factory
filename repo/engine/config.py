#!/usr/bin/env python3
"""Konfigurasi Rute Model Gemini, Kalkulator Biaya Rupiah & Zona Waktu WIB.

Selaras 100% dengan:
  - repo/agents/agents.json (blok model_routing & token_pricing_idr)
  - repo/docs/RUTE_MODEL_GEMINI.md
  - space/assets/js/token-idr.js
"""
from __future__ import annotations

import sys
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parent.parent
TOOLS_DIR = REPO_ROOT / "tools"
if str(TOOLS_DIR) not in sys.path:
    sys.path.insert(0, str(TOOLS_DIR))

from env_loader import DEFAULT_SUPABASE_URL, DEFAULT_TELEGRAM_CHAT_ID, get_env  # noqa: E402

WIB = timezone(timedelta(hours=7), name="Asia/Jakarta")

DEFAULT_USD_TO_IDR_RATE = 16200.00
DEFAULT_MONTHLY_BUDGET_CAP_IDR = 150000.00
BUDGET_ALARM_RATIO = 0.80  # Rp 120.000 alarm Ops Guardian

# Tarif hulu USD per 1.000.000 token (input/output) atau per gambar —
# identik dengan space/assets/js/token-idr.js.
MODEL_CLASS_RATES_USD: dict[str, dict[str, Any]] = {
    "flash-lite": {"label": "Flash-Lite", "in_usd": 0.10, "out_usd": 0.40, "img_usd": 0.0},
    "flash": {"label": "Flash", "in_usd": 0.30, "out_usd": 2.50, "img_usd": 0.0},
    "hydrogen": {"label": "Hydrogen (Flash Gen-4)", "in_usd": 0.50, "out_usd": 3.00, "img_usd": 0.0},
    "neon": {"label": "Neon (Frontier)", "in_usd": 1.25, "out_usd": 10.00, "img_usd": 0.0},
    "image": {"label": "Nano Banana / Imagen", "in_usd": 0.0, "out_usd": 0.0, "img_usd": 0.039},
    "code": {"label": "Kode Deterministik", "in_usd": 0.0, "out_usd": 0.0, "img_usd": 0.0},
}


def now_wib() -> datetime:
    return datetime.now(WIB)


def calculate_run_cost_idr(
    *,
    model_class: str,
    input_tokens: int = 0,
    output_tokens: int = 0,
    images_generated: int = 0,
    usd_to_idr_rate: float = DEFAULT_USD_TO_IDR_RATE,
    model_profile: str = "SIMULASI",
) -> float:
    """Hitung cost_estimate_idr memakai rumus baku agents.json.

    Pada profil SIMULASI (Free Tier Fase 3), biaya tagihan efektif adalah Rp 0.00.
    Pada profil PRODUKSI (Tier 1 Prabayar Fase 4), memakai rumus penuh IDR.
    """
    if str(model_profile).strip().upper() == "SIMULASI":
        return 0.0
    rate = MODEL_CLASS_RATES_USD.get(model_class, MODEL_CLASS_RATES_USD["code"])
    usd = (
        (max(0, int(input_tokens)) / 1_000_000.0 * float(rate["in_usd"]))
        + (max(0, int(output_tokens)) / 1_000_000.0 * float(rate["out_usd"]))
        + (max(0, int(images_generated)) * float(rate["img_usd"]))
    )
    return round(usd * float(usd_to_idr_rate), 2)


def resolve_agent_model_class(agent_id: str, model_profile: str = "SIMULASI", stage: int = 1) -> str:
    """Petakan ID agen + tahap ke kelas model sesuai RUTE_MODEL_GEMINI.md."""
    prof = str(model_profile).strip().upper()
    if agent_id == "research-brief":
        return "flash-lite" if stage == 1 else "hydrogen"
    if agent_id == "story-architect":
        return "neon" if prof == "PRODUKSI" else "hydrogen"
    if agent_id == "chat-writer":
        return "flash"
    if agent_id in ("quality-gate", "growth-analyst", "visual-authenticity-qc"):
        return "hydrogen"
    if agent_id in ("social-media-officer", "ops-guardian"):
        return "flash-lite"
    if agent_id == "visual-evidence":
        return "image"
    return "code"


def get_gemini_model_candidates(model_class: str, env_path: str | None = None) -> list[str]:
    """Daftar rantai fallback model_id REST Gemini API per kelas model.

    Mendukung override variabel lingkungan opsional bila Google merilis slug baru,
    sekaligus menyediakan fallback berjenjang ke model stabil publik Google AI Studio.
    """
    overrides = {
        "flash-lite": get_env("GEMINI_MODEL_FLASH_LITE", "", env_path=env_path),
        "flash": get_env("GEMINI_MODEL_FLASH", "", env_path=env_path),
        "hydrogen": get_env("GEMINI_MODEL_HYDROGEN", "", env_path=env_path),
        "neon": get_env("GEMINI_MODEL_NEON", "", env_path=env_path),
        "image": get_env("GEMINI_MODEL_IMAGE", "", env_path=env_path),
    }
    defaults: dict[str, list[str]] = {
        "flash-lite": ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite-preview", "gemini-flash-lite-latest", "gemini-3.1-flash-lite", "gemini-3.5-flash", "gemini-3-flash-preview", "gemini-4-hydrogen"],
        "flash": ["gemini-3.5-flash", "gemini-3-flash-preview", "gemini-3.5-flash-lite", "gemini-3.1-flash-lite-preview", "gemini-flash-lite-latest", "gemini-3.1-flash-lite", "gemini-4-hydrogen"],
        "hydrogen": ["gemini-4-hydrogen", "gemini-3.5-flash", "gemini-3-flash-preview", "gemini-3.5-flash-lite", "gemini-3.1-flash-lite-preview", "gemini-flash-lite-latest", "gemini-3.1-flash-lite"],
        "neon": ["gemini-4-hydrogen", "gemini-3.5-flash", "gemini-3-flash-preview", "gemini-3.5-flash-lite", "gemini-3.1-flash-lite-preview", "gemini-flash-lite-latest", "gemini-3.1-flash-lite"],
        "image": ["gemini-nano-banana-3", "gemini-nano-banana-2.1", "gemini-3.1-flash-image", "gemini-2.5-flash-image"],
        "code": [],
    }
    chain = list(defaults.get(model_class, []))
    custom = overrides.get(model_class, "")
    if custom and custom not in chain:
        chain.insert(0, custom)
    return chain


@dataclass(frozen=True)
class EngineSettings:
    repo_root: Path
    env_path: Path | None
    supabase_url: str
    admin_email: str
    telegram_chat_id: str
    model_profile: str
    renderer_base_url: str
    has_supabase_service_key: bool
    has_gemini_key: bool
    has_telegram_token: bool
    has_gdrive_creds: bool

    @classmethod
    def load(cls, env_path: str | Path | None = None) -> "EngineSettings":
        ep = Path(env_path) if env_path else None
        ep_str = str(ep) if ep else None
        prof = get_env("MODEL_PROFILE", "SIMULASI", env_path=ep_str).upper()
        if prof not in ("SIMULASI", "PRODUKSI"):
            prof = "SIMULASI"
        return cls(
            repo_root=REPO_ROOT,
            env_path=ep,
            supabase_url=get_env("SUPABASE_URL", DEFAULT_SUPABASE_URL, env_path=ep_str),
            admin_email=get_env("SUPABASE_ADMIN_EMAIL", "gayuh3@gmail.com", env_path=ep_str),
            telegram_chat_id=get_env("TELEGRAM_CHAT_ID", DEFAULT_TELEGRAM_CHAT_ID, env_path=ep_str),
            model_profile=prof,
            renderer_base_url=get_env("RENDERER_BASE_URL", "", env_path=ep_str).rstrip("/"),
            has_supabase_service_key=bool(get_env("SUPABASE_SERVICE_ROLE_KEY", "", env_path=ep_str)),
            has_gemini_key=bool(get_env("GEMINI_API_KEY", "", env_path=ep_str)),
            has_telegram_token=bool(get_env("TELEGRAM_BOT_TOKEN", "", env_path=ep_str)),
            has_gdrive_creds=bool(
                get_env("GOOGLE_DRIVE_CLIENT_ID", "", env_path=ep_str)
                and get_env("GOOGLE_DRIVE_CLIENT_SECRET", "", env_path=ep_str)
                and get_env("GOOGLE_DRIVE_REFRESH_TOKEN", "", env_path=ep_str)
                and get_env("GOOGLE_DRIVE_ROOT_FOLDER_ID", "", env_path=ep_str)
            ),
        )
