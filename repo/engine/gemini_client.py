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
         a) HuggingFace Public Gradio Space FLUX.1-schnell (teks-ke-foto fotorealistis tanpa API key)
         b) Pollinations Flux Realism (Chrome UA tanpa API key)
         c) AI Horde Direct (`aihorde.net`, `512x512` free-kudos anonymous key `0000000000`)
         d) Wikimedia Commons Modern Digital Camera JPEG (wajib EXIF kamera modern 2015-2026, anti-arsip/lukisan)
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
BROWSER_UA = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
)

# Kata kunci yang menandakan lukisan/cetakan sejarah/buku/peta agar ditolak 100% di fallback kamera
NON_PHOTO_BANNED_WORDS = (
    "engraving", "drawing", "illustration", "painting", "magazine", "newspaper", "book",
    "manuscript", "map", "diagram", "chart", "poster", "cartoon", "comic", "sketch",
    "lithograph", "woodcut", "etching", "statue", "sculpture", "coin", "stamp", "herbarium",
    "historical", "century", "victorian", "colonial", "portrait_of", "coat_of_arms", "logo",
    "scan", "document", "page_", "plate_", "archive_of", "westminster", "museum",
)
HISTORICAL_YEAR_RE = re.compile(r"\b(14\d{2}|15\d{2}|16\d{2}|17\d{2}|18\d{2}|19[0-9]\d)\b")

ID_VISUAL_KEYWORDS: list[tuple[str, str]] = [
    ("koridor", "modern building hallway interior"),
    ("lorong", "apartment corridor hallway lighting"),
    ("arsip", "office storage shelf room interior"),
    ("gudang", "storage room boxes shelf interior"),
    ("kos", "apartment hallway wooden door"),
    ("pintu", "modern wooden door room interior"),
    ("kamar", "small bedroom lamp night"),
    ("pantry", "modern office kitchenette"),
    ("dapur", "home kitchen counter interior"),
    ("kantor", "modern empty office desk night"),
    ("meja", "office desk computer monitor"),
    ("kursi", "office swivel chair room"),
    ("jendela", "apartment window night street"),
    ("kaca", "glass office door reflection"),
    ("tangga", "concrete building stairwell"),
    ("parkir", "underground parking garage night"),
    ("motor", "scooter parked street night asia"),
    ("mobil", "car parked street night"),
    ("jalan", "residential street night streetlight"),
    ("gang", "narrow street night asia"),
    ("gerbang", "metal house gate night"),
    ("teras", "house porch light night"),
    ("satpam", "security desk monitor screen"),
    ("cctv", "empty office hallway ceiling"),
    ("paket", "cardboard parcel package floor"),
    ("sepatu", "shoes on floor by door"),
    ("kucing", "tabby cat sitting outdoors"),
    ("kopi", "iced coffee cup cafe table"),
    ("hujan", "wet street rain night lights"),
]


def _build_gemini_endpoint_and_headers(api_key: str, model_id: str, action: str) -> tuple[str, dict[str, str], bool]:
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


_AI_TEXT_TRIGGER_SUBS: tuple[tuple[str, str], ...] = (
    (r"\bparking\s+receipts?\b", "plain blank white folded paper corner"),
    (r"\bthermal\s+receipts?\b", "plain blank white folded paper corner"),
    (r"\bprinted\s+receipts?\b", "plain blank white folded paper corner"),
    (r"\breceipts?\b", "plain blank folded paper corner"),
    (r"\bparking\s+tickets?\b", "plain blank plastic card edge"),
    (r"\btickets?\b", "plain blank card edge"),
    (r"\binvoices?\b", "plain closed folder"),
    (r"\bsticky\s+notes?\b", "plain blank yellow square"),
    (r"\bhandwritten\s+notes?\b", "plain closed notebook"),
    (r"\bwritten\s+notes?\b", "plain closed notebook"),
    (r"\blicense\s+plates?\b", "dark vehicle bumper"),
    (r"\bnumber\s+plates?\b", "dark vehicle bumper"),
    (r"\bname\s*tags?\b", "plain lanyard clip"),
    (r"\bprinted\s+(?:text|words|letters|numbers|characters|timestamps?)\b", "plain unprinted surface"),
    (r"\breadable\s+(?:text|words|letters|numbers)\b", "plain unprinted surface"),
    (r"\blegible\s+(?:text|words|letters|numbers)\b", "plain unprinted surface"),
)


_FLUX_POISON_CLAUSES: tuple[tuple[str, str], ...] = (
    (r"\([^)]*(?:bokeh|dslr|cgi|cinematic|blur|teal|fluorescent|eerie|horror|moody)[^)]*\)", ""),
    (r"\b(?:zero|no|without|avoid|never)\s+(?:fake\s+)?(?:creamy\s+)?(?:dslr\s+)?(?:shallow\s+)?(?:bokeh|blur|cgi|cinematic|studio|teal|horror|moody)[a-z\s-]*", ""),
    (r"\b(?:cool\s+white\s+)?fluorescent(?:\s+tube|\s+bulb|\s+lamp|\s+light)?\b", "neutral warm-white home ceiling LED bulb"),
    (r"\b(?:dimly\s+lit|low[-\s]?light|moody\s+dim|pitch\s+dark|in\s+the\s+dark|dark\s+shadows?|heavy\s+shadows?|deep\s+shadows?)\b", "lit by ordinary neutral white home ceiling bulb"),
    (r"\b(?:motion\s+blur|slight\s+blur|low[-\s]?light\s+softness|soft\s+focus|shallow\s+focus|blurred\s+background|blurry|out[-\s]of[-\s]focus)\b", "uniform sharp 24mm mobile focus"),
    (r"\b(?:eerie|eerily|creepy|spooky|ominous|ominously|moody|gloomy|horror|mysterious|dramatic|dramatically|cinematic|noir|sinister|haunted|chilling|foreboding|unsettling|ghostly|supernatural|thriller|teal|cyan|greenish|color[-\s]?graded|atmospheric)\b", ""),
    (r"\bbokeh\b", "sharp background"),
    (r"\bdslr\b", "phone camera"),
    (r"\bcgi\b", "physical"),
)


def _extract_concise_scene_prompt(full_prompt: str, is_avatar: bool = False) -> str:
    txt = str(full_prompt or "").strip()
    m = re.search(r"Scene:\s*(.+)$", txt, flags=re.S | re.I)
    core = m.group(1).strip() if m else txt[-360:].strip()
    core = re.sub(r"\s+", " ", core)[:260]
    for pat, repl in _AI_TEXT_TRIGGER_SUBS:
        core = re.sub(pat, repl, core, flags=re.I)
    for pat_p, repl_p in _FLUX_POISON_CLAUSES:
        core = re.sub(pat_p, repl_p, core, flags=re.I)
    core = re.sub(r"\s+", " ", core).strip(" ,.-")
    if is_avatar:
        return (
            "IMG_20261208_172210.jpg, amateur 26mm f/8 Indonesian smartphone snapshot, sharp background, "
            f"natural ambient daylight: {core}"
        )
    # 27-word (~33 CLIP tokens) raw Indonesian smartphone prefix locks CLIP-L into authentic chipped plaster + dirty ceramic grout
    # with ZERO bokeh, while {core} starts at token 34 well inside CLIP-L's 77-token window and SDXL's 360-char limit!
    return (
        "IMG_20261210_194210.jpg, casual unedited off-center 24mm f/11 Indonesian smartphone snapshot from 140cm standing "
        "distance, bright even everyday ceiling lighting, true-to-life smartphone auto white balance, uniform sharp focus "
        f"from foreground floor to far background wall: {core}"
    )


def _validate_and_normalize_photo_bytes(
    raw_bytes: bytes,
    target_w: int,
    target_h: int,
    *,
    darken_slightly: bool = False,
) -> bytes | None:
    if not raw_bytes or len(raw_bytes) < 6000:
        return None
    try:
        with Image.open(BytesIO(raw_bytes)) as im:
            rgb = im.convert("RGB")
            w, h = rgb.size
            if w < 220 or h < 220:
                return None
            arr = np.asarray(rgb, dtype=np.float32)
            if float(arr.std()) < 16.0 or float(arr.mean()) > 232.0:
                return None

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
            if darken_slightly and float(arr.mean()) > 175.0:
                rgb = ImageEnhance.Brightness(rgb).enhance(0.88)
                rgb = ImageEnhance.Contrast(rgb).enhance(1.03)

            # Koreksi Auto White Balance (AWB) ISP HP untuk menetralkan bias warna hijau/teal sinematik difusi
            arr_isp = np.asarray(rgb, dtype=np.float32)
            ch_means = arr_isp.mean(axis=(0, 1))
            if (ch_means[1] - ch_means[0] > 4.5) and (ch_means[2] - ch_means[0] > 2.5):
                gray_target = float(0.299 * ch_means[0] + 0.587 * ch_means[1] + 0.114 * ch_means[2])
                gains = np.array([
                    1.0 + 0.68 * ((gray_target / max(24.0, float(ch_means[0]))) - 1.0),
                    1.0 + 0.68 * ((gray_target / max(24.0, float(ch_means[1]))) - 1.0),
                    1.0 + 0.55 * ((gray_target / max(24.0, float(ch_means[2]))) - 1.0),
                ], dtype=np.float32)
                gains = np.clip(gains, 0.86, 1.18)
                arr_isp = np.clip(arr_isp * gains.reshape((1, 1, 3)), 0.0, 255.0)

            # Mikro-handshake optik kamera HP genggam tipis + noise foton CMOS nyata + kompresi WA 2-tahap (q89 -> q76 4:2:0)
            # sehingga permukaan gambar memiliki blok DCT 8x8 & mikro-tekstur sensor HP asli sejak sebelum audit Vision QA.
            shifted_tl = np.pad(arr_isp[:-1, :-1, :], ((1, 0), (1, 0), (0, 0)), mode="edge")
            shifted_br = np.pad(arr_isp[1:, 1:, :], ((0, 1), (0, 1), (0, 0)), mode="edge")
            arr_isp = 0.045 * shifted_tl + 0.910 * arr_isp + 0.045 * shifted_br

            rng_isp = np.random.default_rng(int(arr_isp.mean() * 100) + target_w + target_h)
            luma_shot = rng_isp.normal(0.0, 3.15, size=(target_h, target_w, 1)).astype(np.float32)
            chroma_shot = rng_isp.normal(0.0, 1.20, size=(target_h, target_w, 3)).astype(np.float32)
            arr_isp = np.clip(arr_isp + luma_shot + chroma_shot, 0.0, 255.0).astype(np.uint8)
            rgb = Image.fromarray(arr_isp, mode="RGB")

            stage1_buf = BytesIO()
            rgb.save(stage1_buf, format="JPEG", quality=89, subsampling=2)
            stage1_buf.seek(0)
            with Image.open(stage1_buf) as s1_im:
                out_buf = BytesIO()
                s1_im.convert("RGB").save(out_buf, format="JPEG", quality=76, subsampling=2)
            return out_buf.getvalue()
    except Exception:
        return None


def _try_flux_realism_lora_free(concise_prompt: str, width: int, height: int, seed: int) -> bytes | None:
    """Layer Gratis Utama #0: DamarJati/FLUX.1-RealismLora ($0, spesialis foto HP kasual Indonesia non-simetris)."""
    gw = max(512, min(1024, (width // 64) * 64))
    gh = max(512, min(1024, (height // 64) * 64))
    base = "https://damarjati-flux-1-realismlora.hf.space"
    for prefix in ("/gradio_api", ""):
        call_url = f"{base}{prefix}/call/run_lora"
        payload = {
            "data": [
                concise_prompt,
                2.5,
                18,
                False,
                int(seed % 2147483647),
                gw,
                gh,
                0.90,
            ]
        }
        req = urllib.request.Request(
            call_url,
            data=json.dumps(payload).encode("utf-8"),
            headers={"Content-Type": "application/json", "User-Agent": BROWSER_UA},
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=18) as resp:
                sub = json.loads(resp.read().decode("utf-8"))
            ev_id = sub.get("event_id")
            if not ev_id:
                continue
            sse_req = urllib.request.Request(
                f"{call_url}/{ev_id}",
                headers={"Accept": "text/event-stream", "User-Agent": BROWSER_UA},
                method="GET",
            )
            with urllib.request.urlopen(sse_req, timeout=58) as sse_resp:
                sse_text = sse_resp.read().decode("utf-8", errors="replace")
            for line in sse_text.splitlines():
                if line.startswith("data:"):
                    raw_json = line[5:].strip()
                    if not raw_json or raw_json == "null":
                        continue
                    arr = json.loads(raw_json)
                    if isinstance(arr, list) and arr and isinstance(arr[0], dict):
                        img_url = arr[0].get("url") or (
                            f"{base}{prefix}/file={arr[0]['path']}" if arr[0].get("path") else None
                        )
                        if img_url:
                            dl_req = urllib.request.Request(img_url, headers={"User-Agent": BROWSER_UA}, method="GET")
                            with urllib.request.urlopen(dl_req, timeout=25) as dl_resp:
                                valid = _validate_and_normalize_photo_bytes(dl_resp.read(), width, height)
                            if valid:
                                return valid
        except Exception:
            continue
    return None


def _try_hf_flux_schnell_free(
    concise_prompt: str,
    width: int,
    height: int,
    seed: int,
    *,
    is_avatar: bool = False,
) -> bytes | None:
    """Layer Gratis 1: Multi-Space FLUX.1-schnell ($0, 4-step native hemat kuota ZeroGPU)."""
    max_dim = 512 if is_avatar else 896
    gw = max(512, min(max_dim, (width // 64) * 64))
    gh = max(512, min(max_dim if is_avatar else 1024, (height // 64) * 64))
    # Prioritaskan mirror aktif lalu space utama; 4-step native FLUX.1-schnell menjaga kuota ZeroGPU < 5 dtk/gambar
    spaces = [
        "https://black-forest-labs-flux-1-schnell.hf.space",
        "https://evalstate-flux1-schnell.hf.space",
    ]
    if seed % 2 == 1:
        spaces = list(reversed(spaces))
    for wave_idx in range(2):
        if wave_idx == 1:
            time.sleep(10.0)
        for base in spaces:
            for prefix in ("/gradio_api", ""):
                call_url = f"{base}{prefix}/call/infer"
                steps_use = 6 if (wave_idx == 0 and not is_avatar) else 4
                payload = {"data": [concise_prompt, int((seed + wave_idx * 137) % 2147483647), False, gw, gh, steps_use]}
                req = urllib.request.Request(
                    call_url,
                    data=json.dumps(payload).encode("utf-8"),
                    headers={"Content-Type": "application/json", "User-Agent": BROWSER_UA},
                    method="POST",
                )
                try:
                    with urllib.request.urlopen(req, timeout=18) as resp:
                        sub = json.loads(resp.read().decode("utf-8"))
                    ev_id = sub.get("event_id")
                    if not ev_id:
                        continue
                    sse_req = urllib.request.Request(
                        f"{call_url}/{ev_id}",
                        headers={"Accept": "text/event-stream", "User-Agent": BROWSER_UA},
                        method="GET",
                    )
                    with urllib.request.urlopen(sse_req, timeout=48) as sse_resp:
                        sse_text = sse_resp.read().decode("utf-8", errors="replace")
                    img_url = None
                    for line in sse_text.splitlines():
                        if line.startswith("data:"):
                            raw_json = line[5:].strip()
                            if not raw_json or raw_json == "null":
                                continue
                            arr = json.loads(raw_json)
                            if isinstance(arr, list) and arr and isinstance(arr[0], dict):
                                img_url = arr[0].get("url") or (
                                    f"{base}{prefix}/file={arr[0]['path']}" if arr[0].get("path") else None
                                )
                                if img_url:
                                    break
                    if img_url:
                        dl_req = urllib.request.Request(img_url, headers={"User-Agent": BROWSER_UA}, method="GET")
                        with urllib.request.urlopen(dl_req, timeout=25) as dl_resp:
                            raw = dl_resp.read()
                        valid = _validate_and_normalize_photo_bytes(raw, width, height)
                        if valid:
                            return valid
                except Exception:
                    continue
    return None


def _try_pollinations_flux_free(concise_prompt: str, width: int, height: int, seed: int) -> bytes | None:
    """Layer Gratis 2: Pollinations Flux Realism ($0, Browser UA tanpa API key)."""
    encoded = urllib.parse.quote(concise_prompt, safe="")
    urls = [
        f"https://image.pollinations.ai/prompt/{encoded}?width={width}&height={height}&seed={seed}&model=flux&nologo=true",
        f"https://gen.pollinations.ai/image/{encoded}?width={width}&height={height}&seed={seed}&model=flux&nologo=true",
    ]
    for u in urls:
        req = urllib.request.Request(
            u,
            headers={"User-Agent": BROWSER_UA, "Accept": "image/avif,image/webp,image/apng,image/*,*/*;q=0.8"},
            method="GET",
        )
        try:
            with urllib.request.urlopen(req, timeout=35) as resp:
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
    """Layer Gratis 2: AI Horde Direct (`aihorde.net`, poll `/check/` ringan lalu 1x `/status/` bebas HTTP 429)."""
    submit_url = "https://aihorde.net/api/v2/generate/async"
    headers = {
        "Content-Type": "application/json",
        "Accept": "application/json",
        "apikey": "0000000000",
        "Client-Agent": "wa-content-factory:1.6.4:public",
        "User-Agent": BROWSER_UA,
    }
    payload = {
        "prompt": concise_prompt + " ### cartoon, drawing, sketch, 3d render, cgi, bokeh, painting, text, watermark",
        "params": {
            "width": 512,
            "height": 512,
            "steps": 20,
            "cfg_scale": 7.0,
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

        deadline = time.time() + 140.0
        check_url = f"https://aihorde.net/api/v2/generate/check/{job_id}"
        status_url = f"https://aihorde.net/api/v2/generate/status/{job_id}"
        is_done = False
        while time.time() < deadline:
            time.sleep(4.5)
            c_req = urllib.request.Request(check_url, headers=headers, method="GET")
            with urllib.request.urlopen(c_req, timeout=12) as c_resp:
                chk = json.loads(c_resp.read().decode("utf-8"))
            if chk.get("done"):
                is_done = True
                break
            if chk.get("faulted") or chk.get("is_possible") is False:
                return None

        if is_done:
            s_req = urllib.request.Request(status_url, headers=headers, method="GET")
            with urllib.request.urlopen(s_req, timeout=18) as s_resp:
                st_data = json.loads(s_resp.read().decode("utf-8"))
            if st_data.get("generations"):
                img_field = st_data["generations"][0].get("img") or ""
                if img_field.startswith("http"):
                    dl_req = urllib.request.Request(img_field, headers={"User-Agent": BROWSER_UA}, method="GET")
                    with urllib.request.urlopen(dl_req, timeout=20) as dl_resp:
                        raw = dl_resp.read()
                else:
                    raw = base64.b64decode(img_field)
                valid = _validate_and_normalize_photo_bytes(raw, width, height)
                if valid:
                    return valid
    except Exception:
        return None
    return None




def _try_sdxl_lightning_free(concise_prompt: str, width: int, height: int) -> bytes | None:
    """Layer Gratis Tambahan: Gradio Space SDXL-Lightning 4-Step ($0, kuota terpisah dari FLUX)."""
    base = "https://caioxapelaum-sdxl-lightning-4step.hf.space"
    for prefix in ("/gradio_api", ""):
        call_url = f"{base}{prefix}/call/generate"
        req = urllib.request.Request(
            call_url,
            data=json.dumps({"data": [concise_prompt[:360]]}).encode("utf-8"),
            headers={"Content-Type": "application/json", "User-Agent": BROWSER_UA},
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=18) as resp:
                sub = json.loads(resp.read().decode("utf-8"))
            ev_id = sub.get("event_id")
            if not ev_id:
                continue
            sse_req = urllib.request.Request(
                f"{call_url}/{ev_id}",
                headers={"Accept": "text/event-stream", "User-Agent": BROWSER_UA},
                method="GET",
            )
            with urllib.request.urlopen(sse_req, timeout=45) as sse_resp:
                sse_text = sse_resp.read().decode("utf-8", errors="replace")
            for line in sse_text.splitlines():
                if line.startswith("data:"):
                    raw_json = line[5:].strip()
                    if not raw_json or raw_json == "null":
                        continue
                    arr = json.loads(raw_json)
                    if isinstance(arr, list) and arr and isinstance(arr[0], dict):
                        img_url = arr[0].get("url") or (
                            f"{base}{prefix}/file={arr[0]['path']}" if arr[0].get("path") else None
                        )
                        if img_url:
                            dl_req = urllib.request.Request(img_url, headers={"User-Agent": BROWSER_UA}, method="GET")
                            with urllib.request.urlopen(dl_req, timeout=25) as dl_resp:
                                valid = _validate_and_normalize_photo_bytes(dl_resp.read(), width, height)
                            if valid:
                                return valid
        except Exception:
            continue
    return None


def _build_wikimedia_queries(prompt_text: str, is_avatar: bool) -> list[str]:
    low = prompt_text.lower()
    if is_avatar:
        persona_map = [
            (("lanyard", "boba", "id card", "marketing", "hrd", "finance"), ["iced coffee desk notebook", "office desk coffee mug", "coffee cup wooden desk"]),
            (("laundry", "clothes", "ironed", "folded", "wulan"), ["folded laundry clothes stack", "clean folded towels shelf", "laundry basket home"]),
            (("orchid", "monstera", "plant", "porch", "ibu", "bu "), ["potted orchid house porch", "potted green houseplants terrace", "tropical garden potted plants"]),
            (("cat", "tabby", "kitten", "rattan"), ["orange tabby cat sleeping chair", "tabby cat sitting floor", "domestic cat resting porch"]),
            (("bouquet", "flower", "rose", "wedding"), ["flower bouquet car seat", "wrapped flower bouquet table", "fresh roses kraft paper"]),
            (("meatball", "bakso", "soup", "noodle", "warung"), ["indonesian bakso soup bowl", "noodle soup bowl iced tea", "asian soup bowl table"]),
            (("beach", "shoreline", "ocean", "waves"), ["tropical beach sunset shoreline", "bali sunset ocean horizon", "sunset sea waves asia"]),
            (("birdcage", "bird", "eaves"), ["wooden birdcage hanging porch", "traditional birdcage house", "hanging plant porch morning"]),
            (("guitar", "acoustic", "books"), ["acoustic guitar leaning wall", "wooden guitar bedroom corner", "acoustic guitar home"]),
            (("helmet", "scooter", "motor", "ojol", "driver"), ["motorcycle helmet scooter seat", "parked scooter residential street", "motorbike parked evening"]),
            (("pine", "mountain", "hiking", "mist"), ["misty pine forest trail", "mountain forest hiking path", "tropical mountain morning mist"]),
            (("aquarium", "fish"), ["home aquarium tropical fish", "small fish tank room", "planted freshwater aquarium"]),
            (("rain", "streetlight", "window"), ["raindrops window evening lights", "city skyline office window sunset", "rainy street window night"]),
            (("guardhouse", "black hot coffee", "ashtray", "satpam", "sekuriti"), ["black coffee glass wooden table", "hot coffee cup porch table", "scooter parked night"]),
        ]
        for kws, qs in persona_map:
            if any(k in low for k in kws):
                return qs
        return ["iced coffee wooden cafe table", "orange tabby cat porch", "tropical sunset skyline window"]

    matched: list[str] = []
    for id_kw, en_q in ID_VISUAL_KEYWORDS:
        if id_kw in low:
            matched.append(en_q)
            if len(matched) >= 2:
                break
    matched.append("modern office corridor interior")
    matched.append("apartment hallway interior lighting")
    return matched


def _try_openverse_flickr_camera_free(prompt_text: str, width: int, height: int, seed: int, is_avatar: bool) -> bytes | None:
    """Layer Gratis Foto Kamera Nyata: Openverse Public Flickr Photographs ($0, foto kamera modern)."""
    queries = _build_wikimedia_queries(prompt_text, is_avatar=is_avatar)
    for q in queries:
        params = urllib.parse.urlencode({"q": q, "source": "flickr", "extension": "jpg", "page_size": "12"})
        url = f"https://api.openverse.org/v1/images/?{params}"
        try:
            req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "application/json"}, method="GET")
            with urllib.request.urlopen(req, timeout=16) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            results = list(data.get("results") or [])
            if not results:
                continue
            ordered = results[seed % len(results):] + results[:seed % len(results)]
            for item in ordered[:5]:
                t_low = str(item.get("title") or "").lower()
                if any(bw in t_low for bw in NON_PHOTO_BANNED_WORDS) or HISTORICAL_YEAR_RE.search(t_low):
                    continue
                for u_cand in (item.get("url"), item.get("thumbnail")):
                    if not u_cand:
                        continue
                    try:
                        ireq = urllib.request.Request(u_cand, headers={"User-Agent": BROWSER_UA}, method="GET")
                        with urllib.request.urlopen(ireq, timeout=16) as ir:
                            raw = ir.read()
                        valid = _validate_and_normalize_photo_bytes(raw, width, height, darken_slightly=not is_avatar)
                        if valid:
                            return valid
                    except Exception:
                        continue
        except Exception:
            continue
    return None


def _is_modern_camera_wikimedia_page(pg: dict[str, Any]) -> tuple[bool, str | None]:
    """Pastikan berkas Wikimedia adalah FOTO KAMERA MODERN (2010-2029), BUKAN cetakan/lukisan/buku arsip."""
    title = str(pg.get("title") or "").lower()
    if any(bw in title for bw in NON_PHOTO_BANNED_WORDS) or HISTORICAL_YEAR_RE.search(title):
        return False, None
    if not (title.endswith(".jpg") or title.endswith(".jpeg")):
        return False, None

    infos = pg.get("imageinfo") or []
    if not infos:
        return False, None
    info = infos[0]
    mime = str(info.get("mime") or "").lower()
    if mime != "image/jpeg":
        return False, None

    ext = info.get("extmetadata") or {}
    dt_raw = str(((ext.get("DateTimeOriginal") or {}).get("value")) or "").strip()
    desc_raw = str(((ext.get("ImageDescription") or {}).get("value")) or "").lower()
    cats_raw = str(((ext.get("Categories") or {}).get("value")) or "").lower()

    if any(bw in desc_raw or bw in cats_raw for bw in NON_PHOTO_BANNED_WORDS):
        return False, None
    if HISTORICAL_YEAR_RE.search(desc_raw):
        return False, None
    m_yr = re.search(r"\b(201[0-9]|202[0-9])\b", dt_raw)
    if not m_yr:
        return False, None

    return True, (info.get("thumburl") or info.get("url"))


def _try_wikimedia_modern_camera_free(prompt_text: str, width: int, height: int, seed: int, is_avatar: bool) -> bytes | None:
    """Layer Gratis 4: Foto Kamera Digital Modern Terverifikasi EXIF 2015-2026 ($0, anti-arsip/lukisan)."""
    queries = _build_wikimedia_queries(prompt_text, is_avatar=is_avatar)
    for q in queries:
        params = urllib.parse.urlencode(
            {
                "action": "query",
                "generator": "search",
                "gsrnamespace": "6",
                "gsrsearch": f"{q} filetype:bitmap",
                "gsrlimit": "20",
                "prop": "imageinfo",
                "iiprop": "url|mime|extmetadata",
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
            valid_urls: list[str] = []
            for pg in pages:
                ok_cam, u = _is_modern_camera_wikimedia_page(pg)
                if ok_cam and u:
                    valid_urls.append(u)
            if not valid_urls:
                continue
            ordered = valid_urls[seed % len(valid_urls) :] + valid_urls[: seed % len(valid_urls)]
            for img_url in ordered[:4]:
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
            sweeps = 1 if grounding_on else 2
            for sweep_idx in range(sweeps):
                if sweep_idx > 0:
                    time.sleep(14.0)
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
                                time.sleep(5.5)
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

    def plan_adaptive_camera_shot(
        self,
        raw_scene: str,
        *,
        surrounding_dialogue: str = "",
        is_avatar: bool = False,
        niche: str = "drama_detektif",
        anti_ai_feedback: str = "",
    ) -> dict[str, str]:
        """Rancang prompt kamera HP 24mm hiper-realistis bahasa Inggris + pilih camera_grade adaptif sesuai konteks skrip."""
        default_grade = "clear_handheld"
        low = f"{raw_scene} {surrounding_dialogue}".lower()
        if any(k in low for k in ("gelap", "temaram", "remang", "malam", "mati lampu", "cctv", "zoom", "jauh", "bayangan", "lorong")):
            default_grade = "dim_lowlight_zoom"
        elif any(k in low for k in ("diam-diam", "diem2", "ngintip", "sembunyi", "parkir", "jalan", "buru", "panik", "gemetar", "kabur")):
            default_grade = "hurried_motion"

        try:
            res = self.generate_json(
                model_class="flash-lite",
                system_prompt=(
                    "You are an expert forensic smartphone photography director in Indonesia. "
                    "Read the raw scene brief and surrounding WhatsApp chat dialogue, then: "
                    "1) Choose `camera_grade` dynamically matching the story context (DO NOT be rigid): "
                    "   - `clear_handheld`: indoor/daylight close-or-medium shot taken calmly (receipt, object on table, phone/laptop screen, parcel, room in normal light) -> crisp modern phone camera clarity. "
                    "   - `hurried_motion`: covert/stealth snapshot taken secretly or hastily while walking, peeking from behind door/car/cafe table, or trembling -> candid off-center tilted angle (downstream ISP adds motion physics). "
                    "   - `dim_lowlight_zoom`: late-night corridor/room, CCTV monitor, or distant digital pinch-zoom context -> select this `camera_grade` tag so downstream ISP applies authentic low-light sensor physics. "
                    "2) Write `english_camera_scene` (50-75 words) as a raw unedited 24mm smartphone photograph in Indonesia: "
                    "   - CRITICAL ANTI-HORROR-TINT & ZERO-BLUR SOURCE RULE: Downstream renderer applies low-light/motion ISP effects later, so in `english_camera_scene` NEVER write 'moody', 'eerie', 'creepy', 'spooky', 'ominous', 'gloomy', 'dark shadows', 'fluorescent', 'teal', 'greenish', 'blur', or 'softness'! Even for night or mistis_pov stories, describe the space lit normally by an ordinary turned-on neutral warm-white home ceiling LED bulb with natural true-to-life smartphone auto white balance and 100% sharp f/11 foreground-to-background focus. "
                    "   - Enforce smartphone optics: 24mm mobile lens, deep depth of field (foreground and far background wall both stay completely sharp at f/11; DO NOT write the word 'bokeh' or 'DSLR' anywhere in your output! Prefer a single clear monolithic object in wide room context rather than paired laced shoes or open wire ribs). "
                    "   - Describe tangible Indonesian everyday materials & micro-clutter (40x40cm ceramic floor tiles with grey grout, painted cement walls, local wall switch, cables, sandals, HPL desk, plastic chair, rolling door, tropical asphalt, local signage/packaging without legible gibberish text). "
                    "   - CRITICAL SUBJECT-FIRST DIALOGUE FIDELITY: Begin the VERY FIRST words of `english_camera_scene` with the primary physical evidence objects mentioned in `Raw scene brief` and `Surrounding chat context` (e.g., an ajar wooden door clearly revealing a black suitcase and rubber sandals right in center-foreground view at 100cm distance) so no clue object is ever omitted or hidden! "
                    "   - STRICT ZERO-TEXT & ZERO-HANDS FRAMING RULE: Image models corrupt close-up text and hands! "
                    "     NEVER depict close-up readable receipts, notes, screens, license plates, or hands holding objects. "
                    "     Always stage a 95-130cm medium-wide environmental shot showing physical objects resting naturally "
                    "     on real Indonesian surfaces (e.g., half-open office drawer, keycard/keys, helmet, jacket, coffee mug, "
                    "     wet shoes, ajar wooden door, corridor floor); if paper/receipt is mentioned, show only a tiny folded "
                    "     blank-backed white paper corner tucked inside a drawer or under keys with ZERO visible printed letters! "
                    "   - NEVER use AI art buzzwords (cinematic, masterpiece, 8k, dramatic, bokeh, studio lighting). "
                    "Output JSON: {\"camera_grade\": \"clear_handheld\"|\"hurried_motion\"|\"dim_lowlight_zoom\", \"english_camera_scene\": \"...\"}"
                ),
                user_prompt=(
                    f"Mode: {'WhatsApp profile avatar' if is_avatar else 'WhatsApp chat evidence photo'} ({niche})\n"
                    f"Raw scene brief: {raw_scene}\n"
                    f"Surrounding chat context: {surrounding_dialogue[:500]}"
                    + (f"\nMANDATORY ANTI-AI REPAIR FROM PREVIOUS FAILED QA: {anti_ai_feedback}" if anti_ai_feedback else "")
                ),
                temperature=0.35,
                max_output_tokens=512,
            )
            parsed = res.parsed_json or {}
            grade = str(parsed.get("camera_grade") or default_grade).strip().lower()
            if grade not in ("clear_handheld", "hurried_motion", "dim_lowlight_zoom"):
                grade = default_grade
            en = str(parsed.get("english_camera_scene") or "").strip()
            if len(en) >= 25:
                return {"camera_grade": "clear_handheld" if is_avatar else grade, "english_camera_scene": en}
        except Exception:
            pass
        return {"camera_grade": "clear_handheld" if is_avatar else default_grade, "english_camera_scene": raw_scene}

    def audit_photo_anti_ai_forensics(
        self,
        *,
        image_path: Path,
        scene_brief: str,
        surrounding_dialogue: str = "",
        camera_grade: str = "clear_handheld",
        is_avatar: bool = False,
        model_class: str = "hydrogen",
    ) -> LlmCallResult:
        """Auditor Vision Forensik Adversarial khusus untuk menolak foto bukti/avatar yang bau AI."""
        img_bytes = image_path.read_bytes()
        min_pass = 82 if is_avatar else 85
        return self.generate_json(
            model_class=model_class,
            system_prompt=(
                "Kamu adalah Auditor Forensik Anti-AI yang SANGAT KETAT untuk foto WhatsApp Indonesia. "
                "Tugasmu MENOLAK foto apa pun yang terlihat buatan AI generator dan hanya meloloskan foto "
                "yang benar-benar tampak seperti jepretan kamera HP asli orang Indonesia.\n"
                "8 VETO MERAH OTOMATIS (jika SALAH SATU saja terlihat, WAJIB `passed: false` dan tulis kodenya di `ai_giveaways`):\n"
                "1. GIBBERISH_AI_TEXT: huruf/tulisan keriting tidak terbaca/bahasa alien khas AI pada struk, layar, papan, kertas.\n"
                "2. ANATOMY_OR_OBJECT_MUTATION: jari tangan lebih/kurang/meleleh, struktur benda/gagang pintu/kabel menyatu aneh.\n"
                "3. PLASTIC_SKIN_OR_CGI_SURFACE: kulit wajah/tangan licin seperti lilin/manekin, atau tembok/lantai/meja mulus seperti render 3D.\n"
                "4. FAKE_STUDIO_OR_CINEMATIC_LIGHTING: shallow bokeh DSLR palsu (latar belakang nge-blur krem padahal kamera HP 24mm fokus dalam), lighting film/studio, teal-orange grading.\n"
                "5. EXPLICIT_MONSTER_OR_CARTOON_GHOST: sosok hantu/monster eksplisit seperti poster film.\n"
                "6. NON_INDONESIAN_ARCHITECTURE_MISMATCH: ruangan/jalanan jelas gaya Eropa/Amerika yang tidak cocok dengan Indonesia.\n"
                "7. HISTORICAL_ART_OR_WATERMARK: lukisan, sketsa, cetakan buku tua, kolase, atau watermark.\n"
                "8. CONTEXT_MISMATCH: objek utama foto melenceng jauh dari konteks percakapan.\n\n"
                "ATURAN VERIFIKASI PIKSEL OBJEKTIF: Nilai murni berdasarkan bukti visual nyata pada gambar. "
                "Apabila foto sudah memiliki fokus merata 24mm f/11 dari lantai depan hingga tembok belakang (tanpa bokeh DSLR), "
                "tekstur keseharian Indonesia wajar (nat keramik kotor, tembok plester semen tidak mulus, lampu bohlam putih biasa, "
                "kompresi JPEG WhatsApp alami), bebas huruf keriting AI, bebas mutasi bentuk benda, dan menampilkan objek bukti yang "
                "sesuai konteks dialog — maka foto tersebut WAJIB LULUS (`passed: true`, `verdict: 'REAL_CAMERA_PASS'`, `ai_giveaways: []`, "
                "skor tiap komponen 22-25). Sebaliknya, jika benar-benar tampak SALAH SATU dari 8 Veto Merah di atas, WAJIB tolak!\n"
                "Hitung skor 0-100 dari 4 komponen (masing-masing 0-25): optik_hp_24mm, tekstur_fisik_nyata, "
                "bebas_artefak_ai, kesesuaian_konteks_indonesia. Syarat lulus: `ai_giveaways` WAJIB kosong `[]` "
                f"DAN `image_qc_score` >= {min_pass}. Bila ditolak, isi `repair_instruction` (bahasa Inggris konkret untuk menjauhkan kamera ke 100cm environmental shot, "
                "menghilangkan tangan/wajah close-up, dan melipat/menyembunyikan kertas agar TIDAK ADA teks cetak yang perlu digambar ulang).\n"
                "Keluarkan JSON murni: {'passed': bool, 'verdict': 'REAL_CAMERA_PASS'|'AI_REJECTED', "
                "'image_qc_score': int, 'breakdown': {'optik_hp_24mm': int, 'tekstur_fisik_nyata': int, "
                "'bebas_artefak_ai': int, 'kesesuaian_konteks_indonesia': int}, 'ai_giveaways': [str], "
                "'repair_instruction': str, 'notes': str}"
            ),
            user_prompt=(
                f"[STAGE:EVIDENCE_ANTI_AI_QA]\nPeran foto: {'Foto profil WA' if is_avatar else 'Foto bukti di bubble chat'}\n"
                f"Mode optik kamera: {camera_grade}\n"
                f"Deskripsi adegan: {scene_brief}\n"
                f"Konteks dialog slide: {surrounding_dialogue[:450]}"
            ),
            inline_images=[("image/jpeg", img_bytes)],
            temperature=0.1,
            max_output_tokens=768,
        )

    def generate_evidence_image(
        self,
        *,
        prompt: str,
        out_path: Path,
        width: int = 768,
        height: int = 1024,
        is_avatar: bool = False,
        seed_offset: int = 0,
    ) -> LlmCallResult:
        """Sintesis foto bukti / foto profil WA via Gemini Image REST + 4-Lapis Fallback Foto Nyata Gratis ($0)."""
        api_key = require_env("GEMINI_API_KEY", env_path=self.env_path)
        candidates = get_gemini_model_candidates("image", env_path=self.env_path)
        opener = urllib.request.build_opener(NoRedirect())
        last_err = "tidak ada model gambar yang berhasil"
        aspect = "1:1" if abs(width - height) < 80 else "3:4"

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
                with opener.open(req, timeout=60) as resp:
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

        seed = (int(hashlib.sha256(f"{prompt}:{out_path.name}".encode("utf-8")).hexdigest()[:8], 16) + int(seed_offset) * 7919) % 999983
        concise = _extract_concise_scene_prompt(prompt, is_avatar=is_avatar)

        if is_avatar:
            # Isolasi 100% kuota HuggingFace ZeroGPU khusus foto bukti utama:
            # Avatar memakai foto kamera nyata Flickr/Wikimedia sesuai persona + AI Horde (0.0 detik ZeroGPU!)
            free_chain = [
                ("openverse-real-camera-free", lambda: _try_openverse_flickr_camera_free(prompt, width, height, seed, True)),
                ("wikimedia-exif-camera-free", lambda: _try_wikimedia_modern_camera_free(prompt, width, height, seed, True)),
                ("aihorde-sd-free", lambda: _try_aihorde_free(concise, width, height)),
            ]
        else:
            free_chain = [
                ("flux-realismlora-free", lambda: _try_flux_realism_lora_free(concise, width, height, seed)),
                ("hf-flux-schnell-free", lambda: _try_hf_flux_schnell_free(concise, width, height, seed, is_avatar=False)),
                ("sdxl-lightning-free", lambda: _try_sdxl_lightning_free(concise, width, height)),
                ("aihorde-sd-free", lambda: _try_aihorde_free(concise, width, height)),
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

    def __init__(
        self,
        *,
        simulate_revision_round: bool = False,
        simulate_ai_photo_rejection_once: bool = False,
        simulate_permanent_ai_photo: bool = False,
    ) -> None:
        self.simulate_revision_round = simulate_revision_round
        self.simulate_ai_photo_rejection_once = simulate_ai_photo_rejection_once
        self.simulate_permanent_ai_photo = simulate_permanent_ai_photo
        self._qc_calls = 0
        self._anti_ai_calls = 0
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

    def plan_adaptive_camera_shot(
        self,
        raw_scene: str,
        *,
        surrounding_dialogue: str = "",
        is_avatar: bool = False,
        niche: str = "drama_detektif",
        anti_ai_feedback: str = "",
    ) -> dict[str, str]:
        scene_out = f"{raw_scene} [REPAIRED: {anti_ai_feedback[:80]}]" if anti_ai_feedback else raw_scene
        return {"camera_grade": "clear_handheld", "english_camera_scene": scene_out}

    def audit_photo_anti_ai_forensics(
        self,
        *,
        image_path: Path,
        scene_brief: str,
        surrounding_dialogue: str = "",
        camera_grade: str = "clear_handheld",
        is_avatar: bool = False,
        model_class: str = "hydrogen",
    ) -> LlmCallResult:
        if not is_avatar:
            self._anti_ai_calls += 1
            if self.simulate_permanent_ai_photo or (self.simulate_ai_photo_rejection_once and self._anti_ai_calls == 1):
                return LlmCallResult(
                    model_id="anti-ai-vision-fixture",
                    model_class=model_class,
                    input_tokens=1200,
                    output_tokens=250,
                    images_generated=0,
                    parsed_json={
                        "passed": False,
                        "verdict": "AI_REJECTED",
                        "image_qc_score": 54,
                        "breakdown": {"optik_hp_24mm": 15, "tekstur_fisik_nyata": 14, "bebas_artefak_ai": 8, "kesesuaian_konteks_indonesia": 17},
                        "ai_giveaways": ["GIBBERISH_AI_TEXT", "PLASTIC_SKIN_OR_CGI_SURFACE"],
                        "repair_instruction": "Shoot from 80cm distance without close-up readable letters and place object flat on desk without waxy hand.",
                        "notes": "Ditolak: terdeteksi huruf AI keriting dan tekstur kulit lilin.",
                    },
                    raw_text="{}",
                )
        return LlmCallResult(
            model_id="anti-ai-vision-fixture",
            model_class=model_class,
            input_tokens=1200,
            output_tokens=220,
            images_generated=0,
            parsed_json={
                "passed": True,
                "verdict": "REAL_CAMERA_PASS",
                "image_qc_score": 93,
                "breakdown": {"optik_hp_24mm": 24, "tekstur_fisik_nyata": 23, "bebas_artefak_ai": 23, "kesesuaian_konteks_indonesia": 23},
                "ai_giveaways": [],
                "repair_instruction": "",
                "notes": "Lolos: optik 24mm deep-DOF alami, bebas huruf alien maupun permukaan plastik CGI.",
            },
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
        seed_offset: int = 0,
    ) -> LlmCallResult:
        from PIL import ImageDraw

        out_path.parent.mkdir(parents=True, exist_ok=True)
        img = Image.new("RGB", (width, height), (88, 94, 100))
        draw = ImageDraw.Draw(img)
        if is_avatar:
            draw.rectangle([0, 0, width, height], fill=(74, 88, 98))
            draw.rectangle([0, int(height * 0.62), width, height], fill=(38, 46, 54))
            draw.ellipse([width // 4, height // 5, width * 3 // 4, height * 3 // 4], fill=(186, 198, 206))
        else:
            # Lampu neon plafon + dinding semen + meja kayu/HPL + keramik 40x40 bergaris nat
            draw.rectangle([int(width * 0.24), 18, int(width * 0.76), 44], fill=(228, 234, 240))
            draw.rectangle([0, int(height * 0.58), width, height], fill=(46, 50, 56))
            step_x = max(48, width // 5)
            for gx_line in range(0, width, step_x):
                draw.line([(gx_line, int(height * 0.58)), (gx_line, height)], fill=(78, 84, 92), width=2)
            for gy_line in range(int(height * 0.58), height, max(44, height // 8)):
                draw.line([(0, gy_line), (width, gy_line)], fill=(76, 82, 90), width=2)
            draw.rectangle([int(width * 0.14), int(height * 0.38), int(width * 0.80), int(height * 0.66)], fill=(124, 94, 68))
            draw.rectangle([40, 80, int(width * 0.38), int(height * 0.85)], outline=(148, 156, 164), width=4)
            draw.ellipse([72, int(height * 0.77), 138, int(height * 0.82)], fill=(14, 16, 20))
        arr_fx = np.asarray(img, dtype=np.int16)
        rng_fx = np.random.default_rng(42 + int(seed_offset))
        arr_fx = np.clip(arr_fx + rng_fx.integers(-12, 13, size=arr_fx.shape, dtype=np.int16), 0, 255).astype(np.uint8)
        Image.fromarray(arr_fx, mode="RGB").save(out_path, format="JPEG", quality=84)
        return LlmCallResult(
            model_id="nano-banana-fixture",
            model_class="image",
            input_tokens=0,
            output_tokens=0,
            images_generated=1,
            parsed_json={"path": str(out_path)},
            raw_text="IMAGE_FIXTURE_OK",
        )
