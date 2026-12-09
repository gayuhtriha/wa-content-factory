#!/usr/bin/env python3
"""Router Klien Gemini API (HTTPS REST murni via x-goog-api-key) + Offline Fixture Gateway.

Mendukung:
  - Pemilihan otomatis rantai model per agen & profil (SIMULASI vs PRODUKSI)
  - Pengalihan otomatis (fallback) ke model cadangan sekelas + backoff saat HTTP 429/503
  - Google Search Grounding pada Research Brief Tahap 1
  - Output JSON terstruktur dengan ekstraktor & perbaikan blok JSON
  - Inspeksi multimodal (vision) khusus cerita bergambar (PK-RUTE-01)
  - Sintesis foto bukti amatir (Visual Evidence)
  - OfflineFixtureGateway deterministik berbasis KAS-001 untuk uji DAG lokal tanpa kuota API
"""
from __future__ import annotations

import base64
import copy
import json
import re
import sys
import time
import urllib.error
import urllib.request
from dataclasses import dataclass
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parent.parent
TOOLS_DIR = REPO_ROOT / "tools"
if str(TOOLS_DIR) not in sys.path:
    sys.path.insert(0, str(TOOLS_DIR))

from env_loader import NoRedirect, USER_AGENT, require_env  # noqa: E402
from engine.config import get_gemini_model_candidates  # noqa: E402

GEMINI_REST_BASE = "https://generativelanguage.googleapis.com/v1beta/models"
VERTEX_EXPRESS_REST_BASE = "https://aiplatform.googleapis.com/v1beta1/publishers/google/models"


def _build_gemini_endpoint_and_headers(api_key: str, model_id: str, action: str) -> tuple[str, dict[str, str], bool]:
    """Gunakan generativelanguage.googleapis.com (x-goog-api-key) secara native untuk AIza* maupun AQ.*."""
    headers = {
        "Content-Type": "application/json",
        "Accept": "application/json",
        "x-goog-api-key": api_key,
        "User-Agent": USER_AGENT,
    }
    url = f"{GEMINI_REST_BASE}/{model_id}:{action}"
    return url, headers, False


@dataclass
class LlmCallResult:
    model_id: str
    model_class: str
    input_tokens: int
    output_tokens: int
    images_generated: int
    parsed_json: dict[str, Any] | None
    raw_text: str


def extract_json_object(text: str) -> dict[str, Any]:
    """Ekstrak objek JSON bersih dari teks respons model (termasuk pagar ```json)."""
    cleaned = text.strip()
    fence = re.search(r"```(?:json)?\s*(\{.*\})\s*```", cleaned, re.S)
    if fence:
        cleaned = fence.group(1).strip()
    else:
        start = cleaned.find("{")
        end = cleaned.rfind("}")
        if start != -1 and end != -1 and end > start:
            cleaned = cleaned[start : end + 1]
    return json.loads(cleaned)


class GeminiRestGateway:
    """Klien HTTPS REST murni untuk Gemini API dengan satu GEMINI_API_KEY."""

    def __init__(self, env_path: str | Path | None = None) -> None:
        self.env_path = str(env_path) if env_path else None

    def generate_json(
        self,
        *,
        model_class: str,
        system_prompt: str,
        user_prompt: str,
        use_search_grounding: bool = False,
        inline_images: list[tuple[str, bytes]] | None = None,
        temperature: float = 0.4,
        max_output_tokens: int = 8192,
    ) -> LlmCallResult:
        api_key = require_env("GEMINI_API_KEY", env_path=self.env_path)
        candidates = get_gemini_model_candidates(model_class, env_path=self.env_path)
        if not candidates:
            raise ValueError(f"Kelas model '{model_class}' tidak punya kandidat LLM")

        parts: list[dict[str, Any]] = [{"text": user_prompt}]
        for mime, img_bytes in inline_images or []:
            parts.append(
                {
                    "inlineData": {
                        "mimeType": mime,
                        "data": base64.b64encode(img_bytes).decode("ascii"),
                    }
                }
            )

        last_err = "tidak ada kandidat yang dicoba"
        opener = urllib.request.build_opener(NoRedirect())
        grounding_modes = [True, False] if use_search_grounding else [False]
        for grounding_on in grounding_modes:
            for model_id in candidates:
                gen_cfg: dict[str, Any] = {
                    "temperature": temperature,
                    "maxOutputTokens": max(2048, int(max_output_tokens)),
                }
                if not grounding_on:
                    gen_cfg["responseMimeType"] = "application/json"

                body: dict[str, Any] = {
                    "systemInstruction": {"parts": [{"text": system_prompt}]},
                    "contents": [{"role": "user", "parts": parts}],
                    "generationConfig": gen_cfg,
                }
                url, req_headers, is_vertex = _build_gemini_endpoint_and_headers(api_key, model_id, "generateContent")
                if grounding_on:
                    body["tools"] = [{"googleSearch": {}}] if is_vertex else [{"google_search": {}}]

                for attempt in range(2):
                    req = urllib.request.Request(
                        url,
                        data=json.dumps(body, ensure_ascii=False).encode("utf-8"),
                        headers=req_headers,
                        method="POST",
                    )
                    try:
                        with opener.open(req, timeout=120) as resp:
                            payload = json.loads(resp.read().decode("utf-8"))
                        cand_list = payload.get("candidates") or []
                        text_chunks = []
                        if cand_list:
                            for p in (cand_list[0].get("content") or {}).get("parts") or []:
                                if "text" in p:
                                    text_chunks.append(p["text"])
                        raw_txt = "\n".join(text_chunks).strip()
                        parsed = extract_json_object(raw_txt)
                        usage = payload.get("usageMetadata") or {}
                        return LlmCallResult(
                            model_id=model_id,
                            model_class=model_class,
                            input_tokens=int(usage.get("promptTokenCount") or 0),
                            output_tokens=int(usage.get("candidatesTokenCount") or 0),
                            images_generated=0,
                            parsed_json=parsed,
                            raw_text=raw_txt,
                        )
                    except urllib.error.HTTPError as exc:
                        err_body = exc.read().decode("utf-8", errors="replace")[:240]
                        last_err = f"{model_id} (grounding={grounding_on}) HTTP {exc.code}: {err_body}"
                        if exc.code in (500, 502, 503, 504) and attempt == 0:
                            time.sleep(2.5)
                            continue
                        if exc.code == 429 and "PerMinute" in err_body and attempt == 0:
                            time.sleep(6.0)
                            continue
                        break
                    except Exception as exc:
                        last_err = f"{model_id} (grounding={grounding_on}) galat: {exc}"
                        if attempt == 0:
                            time.sleep(1.5)
                            continue
                        break
                # Bila google_search ditolak/kuota 0 pada model pertama, langsung turun ke grounding_on=False
                if grounding_on and ("429" in last_err or "400" in last_err or "403" in last_err):
                    break
        raise RuntimeError(f"Seluruh kandidat model kelas '{model_class}' gagal ({last_err})")

    def generate_evidence_image(self, *, prompt: str, out_path: Path) -> LlmCallResult:
        """Sintesis 1 foto bukti amatir via Gemini Image Generation REST fallback."""
        api_key = require_env("GEMINI_API_KEY", env_path=self.env_path)
        candidates = get_gemini_model_candidates("image", env_path=self.env_path)
        opener = urllib.request.build_opener(NoRedirect())
        last_err = "tidak ada model gambar yang berhasil"

        for model_id in candidates:
            if model_id.startswith("imagen-"):
                url, req_headers, _ = _build_gemini_endpoint_and_headers(api_key, model_id, "predict")
                body: dict[str, Any] = {
                    "instances": [{"prompt": prompt}],
                    "parameters": {"sampleCount": 1, "aspectRatio": "3:4"},
                }
            else:
                url, req_headers, _ = _build_gemini_endpoint_and_headers(api_key, model_id, "generateContent")
                body = {
                    "contents": [{"role": "user", "parts": [{"text": prompt}]}],
                    "generationConfig": {"responseModalities": ["TEXT", "IMAGE"]},
                }

            req = urllib.request.Request(
                url,
                data=json.dumps(body, ensure_ascii=False).encode("utf-8"),
                headers=req_headers,
                method="POST",
            )
            try:
                with opener.open(req, timeout=90) as resp:
                    payload = json.loads(resp.read().decode("utf-8"))

                img_b64 = None
                if "predictions" in payload and payload["predictions"]:
                    img_b64 = payload["predictions"][0].get("bytesBase64Encoded")
                else:
                    for cand in payload.get("candidates") or []:
                        for part in (cand.get("content") or {}).get("parts") or []:
                            inline = part.get("inlineData") or {}
                            if inline.get("data"):
                                img_b64 = inline["data"]
                                break
                if img_b64:
                    out_path.parent.mkdir(parents=True, exist_ok=True)
                    out_path.write_bytes(base64.b64decode(img_b64))
                    return LlmCallResult(
                        model_id=model_id,
                        model_class="image",
                        input_tokens=0,
                        output_tokens=0,
                        images_generated=1,
                        parsed_json={"path": str(out_path)},
                        raw_text="IMAGE_OK",
                    )
            except Exception as exc:
                last_err = f"{model_id}: {exc}"
        raise RuntimeError(f"Generasi foto bukti gagal: {last_err}")


class OfflineFixtureGateway:
    """Gateway deterministik berbasis fixture emas KAS-001 untuk verifikasi DAG lokal."""

    def __init__(self, *, simulate_revision_round: bool = False) -> None:
        self.simulate_revision_round = simulate_revision_round
        self._qc_calls = 0
        self.kas_script = json.loads(
            (REPO_ROOT / "samples" / "KAS-001" / "script.json").read_text(encoding="utf-8")
        )
        self.kas_fact_book = json.loads(
            (REPO_ROOT / "samples" / "KAS-001" / "fact_book.json").read_text(encoding="utf-8")
        )

    def generate_json(
        self,
        *,
        model_class: str,
        system_prompt: str,
        user_prompt: str,
        use_search_grounding: bool = False,
        inline_images: list[tuple[str, bytes]] | None = None,
        temperature: float = 0.4,
        max_output_tokens: int = 8192,
    ) -> LlmCallResult:
        # Deteksi agen dari penanda prompt terstruktur
        if "[STAGE:RESEARCH_STAGE_1]" in user_prompt:
            return LlmCallResult(
                model_id="gemini-2.5-flash-lite-fixture",
                model_class="flash-lite",
                input_tokens=8000,
                output_tokens=1500,
                images_generated=0,
                parsed_json={
                    "candidates": [
                        {
                            "niche": "mistis_pov",
                            "category": "explore",
                            "title": "Satpam Lantai 3",
                            "premise": "Satpam pamit pulang jam 9 malam tetapi masih mengirim foto pantry lantai 3 jam 23:20 dengan pantulan sepatu misterius.",
                            "characters": [
                                {"name": "Bayu", "role": "me", "relationship": "rekan kerja staf operasional"},
                                {"name": "Dito Divisi Ops", "role": "them", "relationship": "satpam gedung shift malam"},
                            ],
                        }
                    ]
                },
                raw_text="{}",
            )
        if "[STAGE:RESEARCH_STAGE_2]" in user_prompt:
            return LlmCallResult(
                model_id="gemini-4-hydrogen-fixture",
                model_class="hydrogen",
                input_tokens=3000,
                output_tokens=800,
                images_generated=0,
                parsed_json={
                    "selected": {
                        "story_code": "KAS-001",
                        "series_code": "SER-KAS-001",
                        "part_number": 1,
                        "niche": "mistis_pov",
                        "category": "explore",
                        "title": "Satpam Lantai 3",
                        "topic_summary": "Satpam lantai 3 pamit pulang jam 21:00 tetapi mengirim foto pantry pukul 23:20 dengan pantulan ujung sepatu dan perubahan gaya ketik formal.",
                        "hypothesis_tested": "Hook kontradiksi waktu di slide 1 + bukti pantulan samar di slide 4",
                        "characters": [
                            {"name": "Bayu", "role": "me", "relationship": "staf lembur lantai 2", "voice_style": "aku/kamu santai"},
                            {"name": "Dito Divisi Ops", "role": "them", "relationship": "satpam rekan kantor", "voice_style": "gua/lu kasual yang mendadak formal kaku di slide 10"},
                        ],
                        "detective_detail": "Pantulan ujung sepatu hitam di kaca pintu pantry pada foto pukul 23:20 + perubahan diksi saya/titik di slide 10.",
                    }
                },
                raw_text="{}",
            )
        if "[STAGE:STORY_ARCHITECT]" in user_prompt:
            return LlmCallResult(
                model_id=f"architect-{model_class}-fixture",
                model_class=model_class,
                input_tokens=6000,
                output_tokens=2500,
                images_generated=0,
                parsed_json={
                    "brief_valid": True,
                    "mini_arc": {
                        "setup": "Slide 1-3: Dito pamit pulang lebih awal tetapi terdengar kursi digeser di lantai 3.",
                        "escalation": "Slide 4-9: Foto bukti pantry menampilkan pantulan ujung sepatu, nada dering terdengar di lantai 3, VN suara asing lalu pesan dihapus.",
                        "reveal": "Slide 10: Pengirim di nomor Dito berganti gaya ketik baku formal ('saya sudah pulang dari jam 9. yang di lantai 3 bukan saya.').",
                        "cliffhanger": "Diputus tepat sesudah reveal sebelum Bayu naik atau sosok lantai 3 turun.",
                    },
                    "fact_book_json": copy.deepcopy(self.kas_fact_book),
                },
                raw_text="{}",
            )
        if "[STAGE:CHAT_WRITER]" in user_prompt:
            script_copy = copy.deepcopy(self.kas_script)
            return LlmCallResult(
                model_id="gemini-3.8-flash-fixture",
                model_class="flash",
                input_tokens=9000,
                output_tokens=6000,
                images_generated=0,
                parsed_json=script_copy,
                raw_text="{}",
            )
        if "[STAGE:QUALITY_GATE]" in user_prompt:
            self._qc_calls += 1
            if self.simulate_revision_round and self._qc_calls == 1:
                return LlmCallResult(
                    model_id="gemini-4-hydrogen-fixture",
                    model_class="hydrogen",
                    input_tokens=7000,
                    output_tokens=1200,
                    images_generated=0,
                    parsed_json={
                        "decision": "REJECTED",
                        "total_score": 74,
                        "components": {"bahasa": 68, "teknis_hp": 84, "retensi": 73},
                        "hook_qc": {"score": 13, "max_score": 20, "passed": False},
                        "revision_notes": [
                            {"message_id": "m15", "note": "Pertajam reaksi defensif Dito sebelum mengirim foto bukti."}
                        ],
                    },
                    raw_text="{}",
                )
            return LlmCallResult(
                model_id="gemini-4-hydrogen-fixture",
                model_class="hydrogen",
                input_tokens=7000,
                output_tokens=1200,
                images_generated=0,
                parsed_json={
                    "decision": "APPROVED",
                    "total_score": 91,
                    "components": {"bahasa": 88, "teknis_hp": 92, "retensi": 93},
                    "hook_qc": {"score": 17, "max_score": 20, "passed": True},
                    "revision_notes": [],
                },
                raw_text="{}",
            )
        if "[STAGE:IMAGE_PRE_QC]" in user_prompt or "[STAGE:VISUAL_AUTH_QC]" in user_prompt:
            return LlmCallResult(
                model_id="gemini-4-hydrogen-vision-fixture",
                model_class="hydrogen",
                input_tokens=2500,
                output_tokens=600,
                images_generated=0,
                parsed_json={
                    "decision": "VISUAL_PASS",
                    "visual_score": 94,
                    "image_qc_score": 91,
                    "defect_class": None,
                    "notes": "Proporsi bubble, header Android dark, dan pantulan foto bukti realistis.",
                },
                raw_text="{}",
            )
        if "[STAGE:FACT_EXTRACTION]" in user_prompt:
            return LlmCallResult(
                model_id=f"architect-{model_class}-fixture",
                model_class=model_class,
                input_tokens=2200,
                output_tokens=700,
                images_generated=0,
                parsed_json={"fact_book_json": copy.deepcopy(self.kas_fact_book)},
                raw_text="{}",
            )
        if "[STAGE:GROWTH_ANALYST]" in user_prompt:
            return LlmCallResult(
                model_id="gemini-4-hydrogen-fixture",
                model_class="hydrogen",
                input_tokens=5000,
                output_tokens=1500,
                images_generated=0,
                parsed_json={
                    "winning_hypotheses": [
                        "Hook kontradiksi waktu di slide 1 + detail pantulan samar di slide 4"
                    ],
                    "kill_list": ["Dialog klise sinetron terlalu baku sejak awal"],
                    "summary": "Evaluasi H+1/H+3 stabil.",
                },
                raw_text="{}",
            )
        return LlmCallResult(
            model_id="fixture-default",
            model_class=model_class,
            input_tokens=500,
            output_tokens=200,
            images_generated=0,
            parsed_json={"ok": True},
            raw_text="{}",
        )

    def generate_evidence_image(self, *, prompt: str, out_path: Path) -> LlmCallResult:
        """Bangkitkan gambar bukti amatir sintetis low-light dengan Pillow untuk dry-run."""
        from PIL import Image, ImageDraw

        out_path.parent.mkdir(parents=True, exist_ok=True)
        img = Image.new("RGB", (720, 960), (24, 28, 32))
        draw = ImageDraw.Draw(img)
        # Simulasi ruangan pantry malam: lantai keramik, meja HPL, pintu kaca & bayangan ujung sepatu
        draw.rectangle([0, 560, 720, 960], fill=(42, 46, 50))
        draw.rectangle([110, 380, 560, 610], fill=(58, 48, 40))
        draw.rectangle([40, 80, 260, 820], outline=(88, 98, 108), width=4)
        draw.ellipse([72, 745, 138, 790], fill=(10, 11, 13))
        img.save(out_path, format="JPEG", quality=84)
        return LlmCallResult(
            model_id="nano-banana-fixture",
            model_class="image",
            input_tokens=0,
            output_tokens=0,
            images_generated=1,
            parsed_json={"path": str(out_path)},
            raw_text="IMAGE_FIXTURE_OK",
        )
