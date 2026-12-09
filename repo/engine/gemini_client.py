#!/usr/bin/env python3
"""Router Klien Gemini API (HTTPS REST murni via x-goog-api-key) + Free Realistic Image Fallback + Offline Fixture.

Mendukung:
  - Pemilihan otomatis rantai model per agen & profil (SIMULASI vs PRODUKSI)
  - Pengalihan otomatis (fallback) ke model cadangan sekelas + backoff saat HTTP 429/503
  - Google Search Grounding pada Research Brief Tahap 1 (dengan fallback JSON otomatis saat kuota grounding 429)
  - Output JSON terstruktur dengan ekstraktor & perbaikan blok JSON
  - Inspeksi multimodal (vision) khusus cerita bergambar (PK-RUTE-01)
  - Sintesis foto bukti amatir & foto profil WA realistis:
      1. Gemini Native Image Generation (Nano Banana / Flash Image / Imagen)
      2. Fallback gratis Rp 0 berlapis saat kuota gambar Gemini Free Tier = 0:
         a) Pollinations Flux Realism (HTTPS tanpa kunci API)
         b) AI Horde Anonymous Distributed Cluster (publik apikey 0000000000)
         c) Wikimedia Commons Real Camera Photograph Search + koreksi eksposur kamera HP
  - OfflineFixtureGateway deterministik berbasis KAS-001 untuk uji DAG lokal tanpa kuota API
"""
from __future__ import annotations

import base64
import copy
import hashlib
from io import BytesIO
import json
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import numpy as np
from PIL import Image, ImageEnhance

REPO_ROOT = Path(__file__).resolve().parent.parent
TOOLS_DIR = REPO_ROOT / "tools"
if str(TOOLS_DIR) not in sys.path:
    sys.path.insert(0, str(TOOLS_DIR))

from env_loader import NoRedirect, USER_AGENT, require_env  # noqa: E402
from engine.config import get_gemini_model_candidates  # noqa: E402

GEMINI_REST_BASE = "https://generativelanguage.googleapis.com/v1beta/models"
VERTEX_EXPRESS_REST_BASE = "https://aiplatform.googleapis.com/v1beta1/publishers/google/models"

# Kamus kata visual Indonesia -> Inggris untuk ekstraksi kata kunci pencarian foto kamera nyata
ID_VISUAL_KEYWORDS: list[tuple[str, str]] = [
    ("koridor", "dark apartment hallway night"),
    ("lorong", "dim hallway corridor night"),
    ("kos", "boarding house hallway door night"),
    ("pintu", "closed wooden room door indoor night"),
    ("kamar", "dimly lit bedroom indoor night"),
    ("pantry", "office pantry kitchen dark night"),
    ("dapur", "small home kitchen indoor night"),
    ("kantor", "empty office room desk night"),
    ("meja", "wooden desk indoor lamp night"),
    ("kursi", "empty office chair dark room"),
    ("jendela", "dark window curtain night"),
    ("kaca", "glass door reflection indoor night"),
    ("cermin", "mirror reflection dim room"),
    ("tangga", "concrete stairwell dim light night"),
    ("parkir", "parking lot motorcycle night"),
    ("motor", "parked scooter street night"),
    ("mobil", "parked car street lamp night"),
    ("jalan", "quiet residential street night"),
    ("gang", "narrow alley street lamp night"),
    ("gerbang", "iron house gate night"),
    ("teras", "house porch dim light night"),
    ("pos", "security guard booth night"),
    ("satpam", "security desk monitor night"),
    ("cctv", "surveillance hallway corridor"),
    ("paket", "cardboard parcel box doorstep"),
    ("kardus", "cardboard box floor indoor"),
    ("sepatu", "pair of dark shoes floor doorway"),
    ("sandal", "slippers outside room door"),
    ("kucing", "domestic cat sitting porch"),
    ("kopi", "coffee mug on desk"),
    ("warung", "small street stall night"),
    ("hujan", "wet asphalt street rain night"),
    ("lampu", "dim ceiling light corridor"),
]


def _build_gemini_endpoint_and_headers(api_key: str, model_id: str, action: str) -> tuple[str, dict[str, str], bool]:
    """Gunakan generativelanguage.googleapis.com (x-goog-api-key) secara native."""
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


def _extract_concise_scene_prompt(full_prompt: str, is_avatar: bool = False) -> str:
    """Ambil inti adegan bersih (< 240 karakter) tanpa teks piagam panjang agar URL & generator fokus."""
    txt = str(full_prompt or "").strip()
    m = re.search(r"Scene:\s*(.+)$", txt, flags=re.S | re.I)
    core = m.group(1).strip() if m else txt[-240:].strip()
    core = re.sub(r"\s+", " ", core)[:200]
    if is_avatar:
        return (
            f"Candid everyday Indonesian smartphone profile photo, natural daylight or indoor ambient light, "
            f"casual realistic non-studio framing, no text, no watermark: {core}"
        )
    return (
        f"Candid unedited mid-range Android smartphone camera snapshot in Indonesia, natural indoor or night "
        f"ambient lighting, realistic everyday texture, no text, no watermark: {core}"
    )


def _validate_and_normalize_photo_bytes(
    raw_bytes: bytes,
    target_w: int,
    target_h: int,
    *,
    darken_slightly: bool = False,
) -> bytes | None:
    """Pastikan bytes adalah foto raster asli yang kaya tekstur (bukan kartu error putih/polos)."""
    if not raw_bytes or len(raw_bytes) < 6000:
        return None
    try:
        with Image.open(BytesIO(raw_bytes)) as im:
            rgb = im.convert("RGB")
            w, h = rgb.size
            if w < 200 or h < 200:
                return None
            arr = np.asarray(rgb, dtype=np.float32)
            # Tolak kartu pemberitahuan putih terang atau gambar polos tanpa detail
            if float(arr.std()) < 16.0 or float(arr.mean()) > 236.0:
                return None

            # Center-crop ke rasio target lalu resize Lanczos
            target_ratio = target_w / float(target_h)
            cur_ratio = w / float(h)
            if cur_ratio > target_ratio:
                new_w = int(round(h * target_ratio))
                x0 = max(0, (w - new_w) // 2)
                rgb = rgb.crop((x0, 0, x0 + new_w, h))
            elif cur_ratio < target_ratio:
                new_h = int(round(w / target_ratio))
                y0 = max(0, (h - new_h) // 2)
                rgb = rgb.crop((0, y0, w, y0 + new_h))

            rgb = rgb.resize((target_w, target_h), Image.Resampling.LANCZOS)
            if darken_slightly and float(arr.mean()) > 135.0:
                rgb = ImageEnhance.Brightness(rgb).enhance(0.76)
                rgb = ImageEnhance.Contrast(rgb).enhance(1.06)

            out_buf = BytesIO()
            rgb.save(out_buf, format="JPEG", quality=86)
            return out_buf.getvalue()
    except Exception:
        return None


def _try_pollinations_flux_free(concise_prompt: str, width: int, height: int, seed: int) -> bytes | None:
    """Layer Fallback Gratis 1: Pollinations Flux Realism ($0, tanpa API key)."""
    encoded = urllib.parse.quote(concise_prompt, safe="")
    urls = [
        f"https://image.pollinations.ai/prompt/{encoded}?width={width}&height={height}&seed={seed}&model=flux&nologo=true",
        f"https://image.pollinations.ai/prompt/{encoded}?width={width}&height={height}&seed={seed + 7}&nologo=true",
    ]
    for u in urls:
        req = urllib.request.Request(u, headers={"User-Agent": USER_AGENT, "Accept": "image/*"}, method="GET")
        try:
            with urllib.request.urlopen(req, timeout=38) as resp:
                ctype = str(resp.headers.get("Content-Type") or "").lower()
                raw = resp.read()
            if "html" in ctype or "json" in ctype:
                continue
            valid = _validate_and_normalize_photo_bytes(raw, width, height)
            if valid:
                return valid
        except Exception:
            continue
    return None


def _try_aihorde_free(concise_prompt: str, width: int, height: int) -> bytes | None:
    """Layer Fallback Gratis 2: AI Horde Anonymous Distributed SD Cluster ($0, apikey publik 0000000000)."""
    horde_w = 512
    horde_h = 512 if abs(width - height) < 80 else 640
    submit_url = "https://stablehorde.net/api/v2/generate/async"
    headers = {
        "Content-Type": "application/json",
        "Accept": "application/json",
        "apikey": "0000000000",
        "Client-Agent": "wa-content-factory:1.6.3:autonomous",
        "User-Agent": USER_AGENT,
    }
    payload = {
        "prompt": concise_prompt,
        "params": {
            "width": horde_w,
            "height": horde_h,
            "steps": 20,
            "n": 1,
        },
        "nsfw": False,
        "censor_nsfw": True,
        "r2": True,
    }
    try:
        req = urllib.request.Request(
            submit_url,
            data=json.dumps(payload).encode("utf-8"),
            headers=headers,
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=15) as resp:
            sub = json.loads(resp.read().decode("utf-8"))
        job_id = sub.get("id")
        if not job_id:
            return None

        deadline = time.time() + 26.0
        status_url = f"https://stablehorde.net/api/v2/generate/status/{job_id}"
        while time.time() < deadline:
            time.sleep(3.2)
            s_req = urllib.request.Request(status_url, headers=headers, method="GET")
            with urllib.request.urlopen(s_req, timeout=12) as s_resp:
                st_data = json.loads(s_resp.read().decode("utf-8"))
            if st_data.get("done") and st_data.get("generations"):
                img_field = st_data["generations"][0].get("img") or ""
                if img_field.startswith("http"):
                    dl_req = urllib.request.Request(img_field, headers={"User-Agent": USER_AGENT}, method="GET")
                    with urllib.request.urlopen(dl_req, timeout=18) as dl_resp:
                        raw = dl_resp.read()
                else:
                    raw = base64.b64decode(img_field)
                valid = _validate_and_normalize_photo_bytes(raw, width, height)
                if valid:
                    return valid
                break
            if st_data.get("faulted"):
                break
    except Exception:
        return None
    return None


def _build_wikimedia_queries(prompt_text: str, is_avatar: bool) -> list[str]:
    low = prompt_text.lower()
    if is_avatar:
        if any(w in low for w in ("satpam", "penjaga", "security", "pak ", "bapak")):
            return ["indonesian street coffee cup outdoor", "motorcycle parked indonesia street", "night guard desk"]
        if any(w in low for w in ("mbak", "ibu", "wanita", "perempuan", "cewek", "kakak", "adik")):
            return ["domestic cat indonesia", "iced coffee cup cafe table", "tropical Sunset street indonesia"]
        return ["parked motorcycle street evening", "coffee cup wooden table", "sunset residential street asia"]

    matched: list[str] = []
    for id_kw, en_q in ID_VISUAL_KEYWORDS:
        if id_kw in low:
            matched.append(en_q)
            if len(matched) >= 2:
                break
    matched.append("dark apartment corridor night")
    matched.append("dimly lit room doorway indoor")
    return matched


def _try_wikimedia_real_photo_free(prompt_text: str, width: int, height: int, seed: int, is_avatar: bool) -> bytes | None:
    """Layer Fallback Gratis 3: Foto Kamera Asli dari Wikimedia Commons Public REST API ($0, anti-blokir CI)."""
    queries = _build_wikimedia_queries(prompt_text, is_avatar=is_avatar)
    for q in queries:
        params = urllib.parse.urlencode(
            {
                "action": "query",
                "generator": "search",
                "gsrnamespace": "6",
                "gsrsearch": f"{q} filetype:bitmap",
                "gsrlimit": "8",
                "prop": "imageinfo",
                "iiprop": "url|mime",
                "iiurlwidth": "960",
                "format": "json",
            }
        )
        api_url = f"https://commons.wikimedia.org/w/api.php?{params}"
        try:
            req = urllib.request.Request(api_url, headers={"User-Agent": USER_AGENT, "Accept": "application/json"}, method="GET")
            with urllib.request.urlopen(req, timeout=18) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            pages = list(((data.get("query") or {}).get("pages") or {}).values())
            if not pages:
                continue
            pages.sort(key=lambda p: int(p.get("pageid") or 0))
            ordered = pages[seed % len(pages) :] + pages[: seed % len(pages)]
            for pg in ordered[:4]:
                infos = pg.get("imageinfo") or []
                if not infos:
                    continue
                info = infos[0]
                mime = str(info.get("mime") or "").lower()
                if "jpeg" not in mime and "jpg" not in mime and "png" not in mime:
                    continue
                img_url = info.get("thumburl") or info.get("url")
                if not img_url:
                    continue
                img_req = urllib.request.Request(img_url, headers={"User-Agent": USER_AGENT}, method="GET")
                with urllib.request.urlopen(img_req, timeout=20) as img_resp:
                    raw = img_resp.read()
                valid = _validate_and_normalize_photo_bytes(
                    raw,
                    width,
                    height,
                    darken_slightly=not is_avatar,
                )
                if valid:
                    return valid
        except Exception:
            continue
    return None


class GeminiRestGateway:
    """Klien HTTPS REST murni untuk Gemini API dengan fallback foto nyata Rp 0."""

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
                if grounding_on and ("429" in last_err or "400" in last_err or "403" in last_err):
                    break
        raise RuntimeError(f"Seluruh kandidat model kelas '{model_class}' gagal ({last_err})")

    def generate_evidence_image(
        self,
        *,
        prompt: str,
        out_path: Path,
        width: int = 768,
        height: int = 1024,
        is_avatar: bool = False,
    ) -> LlmCallResult:
        """Sintesis foto bukti / foto profil WA via Gemini Image REST + Fallback Foto Realistis Gratis ($0)."""
        api_key = require_env("GEMINI_API_KEY", env_path=self.env_path)
        candidates = get_gemini_model_candidates("image", env_path=self.env_path)
        opener = urllib.request.build_opener(NoRedirect())
        last_err = "tidak ada model gambar yang berhasil"
        aspect = "1:1" if abs(width - height) < 80 else "3:4"

        # 1) Coba rantai Gemini Native Image terlebih dahulu
        for model_id in candidates:
            if model_id.startswith("imagen-"):
                url, req_headers, _ = _build_gemini_endpoint_and_headers(api_key, model_id, "predict")
                body: dict[str, Any] = {
                    "instances": [{"prompt": prompt}],
                    "parameters": {"sampleCount": 1, "aspectRatio": aspect},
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
                with opener.open(req, timeout=75) as resp:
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
                        parsed_json={"path": str(out_path), "provider": "gemini-native"},
                        raw_text="IMAGE_OK",
                    )
            except Exception as exc:
                last_err = f"{model_id}: {exc}"

        # 2) Fallback Generator Gambar Realistis Gratis ($0) saat kuota gambar Gemini Free Tier = 0
        seed = int(hashlib.sha256(f"{prompt}:{out_path.name}".encode("utf-8")).hexdigest()[:8], 16) % 999983
        concise = _extract_concise_scene_prompt(prompt, is_avatar=is_avatar)

        free_chain = [
            ("pollinations-flux-free", lambda: _try_pollinations_flux_free(concise, width, height, seed)),
            ("aihorde-sd-free", lambda: _try_aihorde_free(concise, width, height)),
            ("wikimedia-realphoto-free", lambda: _try_wikimedia_real_photo_free(prompt, width, height, seed, is_avatar)),
        ]
        for provider_id, fn in free_chain:
            photo_bytes = fn()
            if photo_bytes:
                out_path.parent.mkdir(parents=True, exist_ok=True)
                out_path.write_bytes(photo_bytes)
                return LlmCallResult(
                    model_id=provider_id,
                    model_class="code",
                    input_tokens=0,
                    output_tokens=0,
                    images_generated=0,
                    parsed_json={"path": str(out_path), "provider": provider_id},
                    raw_text=f"FREE_REALISTIC_IMAGE_OK:{provider_id}",
                )

        raise RuntimeError(f"Generasi foto bukti & fallback gratis gagal: {last_err}")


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
        if "[STAGE:RESEARCH_STAGE_1]" in user_prompt:
            return LlmCallResult(
                model_id="gemini-3.5-flash-lite-fixture",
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
                model_id="gemini-3.5-flash-fixture",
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
                    "verdict": "VISUAL_PASS",
                    "decision": "VISUAL_PASS",
                    "visual_score": 95,
                    "image_qc_score": 92,
                    "defect_class": None,
                    "notes": "Proporsi bubble 9:16, avatar WA, teks Bahasa Indonesia, dan foto bukti realistis.",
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

    def generate_evidence_image(
        self,
        *,
        prompt: str,
        out_path: Path,
        width: int = 720,
        height: int = 960,
        is_avatar: bool = False,
    ) -> LlmCallResult:
        """Bangkitkan gambar bukti / avatar sintetis dengan Pillow khusus mode dry-run offline."""
        from PIL import ImageDraw

        out_path.parent.mkdir(parents=True, exist_ok=True)
        img = Image.new("RGB", (width, height), (24, 28, 32))
        draw = ImageDraw.Draw(img)
        if is_avatar:
            draw.rectangle([0, 0, width, height], fill=(56, 72, 82))
            draw.ellipse([width // 4, height // 5, width * 3 // 4, height * 3 // 4], fill=(176, 190, 197))
        else:
            draw.rectangle([0, int(height * 0.58), width, height], fill=(42, 46, 50))
            draw.rectangle([int(width * 0.15), int(height * 0.4), int(width * 0.78), int(height * 0.64)], fill=(58, 48, 40))
            draw.rectangle([40, 80, int(width * 0.36), int(height * 0.85)], outline=(88, 98, 108), width=4)
            draw.ellipse([72, int(height * 0.77), 138, int(height * 0.82)], fill=(10, 11, 13))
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
