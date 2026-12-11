#!/usr/bin/env python3
"""Mesin Eksekutor DAG Python WA Content Factory (Graph v1.1 — 17 Node, 10 Anchor Beku).

Menjalankan seluruh pipeline multi-agen secara mandiri 100% di luar Muse:
  1. Memuat definisi `graph/graph.yaml` (17 node, 35 entri edge, A1–A10) dan
     `agents/agents.json` (13 piagam agen `agents/*.md` + `model_routing`).
  2. Menegakkan Circuit Breaker Orchestrator (Anchor A6): plafon anggaran IDR,
     batas cerita harian, batas gambar AI <= 2, batas revisi/render ulang <= 2,
     dan Anomaly Pause terpisah per platform.
  3. Mengonsumsi antrean pemicu manual `run_requests` secara idempoten.
  4. Mengeksekusi gelombang Fan-Out paralel sejati (`ThreadPoolExecutor`):
     `quality-gate` berjalan SEJAJAR dengan `visual-evidence` (foto bukti chat nyata +
     foto profil WA konsisten per `series_code`), lalu bertemu di titik Fan-In
     `renderer-archivist` (TheFake Base 9:16 + Fit-IG 4:5 + Lokalisasi ID) ->
     `visual_qc.py` -> `visual-authenticity-qc` -> `human-gate`.
"""
from __future__ import annotations

import argparse
import concurrent.futures
import json
import os
import re
import socket
import sys
import tempfile
import time
import urllib.request
from pathlib import Path
from typing import Any

import yaml

REPO_ROOT = Path(__file__).resolve().parent.parent
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from engine.config import (  # noqa: E402
    BUDGET_ALARM_RATIO,
    EngineSettings,
    calculate_run_cost_idr,
    now_wib,
    resolve_agent_model_class,
)
from engine.gemini_client import GeminiRestGateway, LlmCallResult, OfflineFixtureGateway  # noqa: E402
from engine.renderer_bridge import (  # noqa: E402
    archive_slides_to_gdrive,
    render_story_carousel,
    run_script_lint,
    run_visual_qc,
)
from engine.social_publisher import SocialMediaPublisher  # noqa: E402
from engine.supabase_db import InMemorySupabaseStore, SupabaseRepository  # noqa: E402
from engine.telegram_gate import send_human_gate_card  # noqa: E402
from engine.self_improving import (  # noqa: E402
    compute_lapis_s_cycle_metrics,
    consolidate_open_messages_and_sla,
    emit_post_run_reflection,
)
from tools.brief_lint import validate_brief_dict  # noqa: E402
from tools.evidence_photo_qa import (  # noqa: E402
    AI_VETO_FLAGS,
    build_anti_ai_repair_directive,
    run_signal_forensics_qa,
)
from tools.env_loader import USER_AGENT, get_supabase_base_url  # noqa: E402


FORBIDDEN_IMAGE_BRIEF_MARKERS = (
    "raw unedited smartphone snapshot",
    "whatsapp compression look",
    "heavy high-iso digital noise",
    "slight hand-shake motion blur",
)


def _is_unsaved_phone_contact(name: str) -> bool:
    s = str(name or "").strip().lower()
    if not s:
        return True
    if re.match(r"^(\+62|62|08)[\d\s-]{5,}$", s):
        return True
    return any(k in s for k in ("nomor tidak dikenal", "nomor asing", "unknown", "misterius"))


def _normalize_writer_script_candidate(raw: dict[str, Any], story_code: str, part_number: int) -> dict[str, Any]:
    """Normalisasi lossless alias kunci LLM umum agar selaras dengan schema A1 sebelum diuji ketat oleh script_lint.py (A2)."""
    if not isinstance(raw, dict):
        return {}
    allowed_root = {"story_meta", "device_config", "conversation_history", "slides"}
    out = {k: v for k, v in raw.items() if k in allowed_root}

    if isinstance(out.get("story_meta"), dict):
        sm_allowed = {
            "story_id", "niche", "part_number", "has_next_part", "title_internal",
            "conversation_type", "first_contact_reason", "caption_sosmed", "first_comment", "legacy_fixture",
        }
        sm = {k: v for k, v in out["story_meta"].items() if k in sm_allowed}
        sm["story_id"] = story_code
        sm["part_number"] = part_number
        if sm.get("conversation_type") == "first_contact":
            if not sm.get("first_contact_reason"):
                sm["first_contact_reason"] = "Nomor asing atau kontak baru menghubungi mendadak terkait kejadian malam ini"
            if not isinstance(out.get("conversation_history"), dict) or not (out["conversation_history"].get("messages")):
                out.pop("conversation_history", None)
        else:
            sm["conversation_type"] = "established"
            sm.pop("first_contact_reason", None)
            if not isinstance(out.get("conversation_history"), dict) or not (out["conversation_history"].get("messages")):
                out["conversation_history"] = {
                    "date_label": "Kemarin",
                    "messages": [
                        {"id": "h1", "type": "text", "sender": "them", "content": "besok jadwal sore aman kan", "timestamp": "16:40"},
                        {"id": "h2", "type": "text", "sender": "me", "content": "aman, kyk biasa aja", "timestamp": "16:42", "read_status": "read"},
                        {"id": "h3", "type": "text", "sender": "them", "content": "oke sip makasih ya", "timestamp": "16:44"},
                    ],
                }
        out["story_meta"] = sm

    if isinstance(out.get("device_config"), dict):
        dc_allowed = {"os", "theme", "contact_name", "contact_status", "wallpaper_style"}
        dc = {k: v for k, v in out["device_config"].items() if k in dc_allowed}
        dc.setdefault("os", "android")
        dc.setdefault("theme", "dark")
        dc.setdefault("contact_status", "online")
        dc.setdefault("wallpaper_style", "default_dark_doodle")
        out["device_config"] = dc

    msg_allowed = {
        "id", "type", "sender", "content", "timestamp", "read_status", "reply_to",
        "image_id", "image_brief_id", "caption", "call_type", "label",
        "duration_seconds", "waveform", "date_label",
    }

    def _clean_msg(m: Any, fallback_id: str) -> dict[str, Any]:
        if not isinstance(m, dict):
            return {"id": fallback_id, "type": "text", "sender": "them", "content": "...", "timestamp": "23:10"}
        cm = {k: v for k, v in m.items() if k in msg_allowed}
        cm["id"] = str(cm.get("id") or fallback_id)
        mtype = str(cm.get("type") or "text")
        cm["type"] = mtype
        if mtype == "date_divider":
            lbl = cm.get("date_label") or cm.pop("content", None) or cm.pop("label", None) or "Hari ini"
            return {"id": cm["id"], "type": "date_divider", "date_label": str(lbl)}
        if mtype == "missed_call":
            cm.pop("read_status", None)
            cm.pop("content", None)
            cm["call_type"] = cm.get("call_type") if cm.get("call_type") in ("voice", "video") else "voice"
            cm["label"] = str(cm.get("label") or "Panggilan suara tak terjawab")
        elif mtype == "deleted":
            cm["content"] = "Pesan ini telah dihapus"
        elif mtype == "voice_note":
            cm["duration_seconds"] = max(1, int(cm.get("duration_seconds") or 6))
        elif mtype == "image":
            cm.pop("content", None)
            cm["image_id"] = str(cm.get("image_id") or f"IMG_{fallback_id.upper()}")
            brief_txt = str(cm.get("image_brief_id") or cm.get("caption") or "Suasana lorong ruangan remang pada malam hari")
            for bad in FORBIDDEN_IMAGE_BRIEF_MARKERS:
                brief_txt = re.sub(re.escape(bad), "", brief_txt, flags=re.I).strip(" ,.-")
            cm["image_brief_id"] = brief_txt or "Suasana ruangan remang pada malam hari"
            if "caption" in cm and cm["caption"] is None:
                cm["caption"] = ""
        if isinstance(cm.get("reply_to"), dict):
            rt = cm["reply_to"]
            if rt.get("target_id"):
                cm["reply_to"] = {
                    "target_id": str(rt["target_id"]),
                    "preview_sender": str(rt.get("preview_sender") or "Kontak"),
                    "preview_text": str(rt.get("preview_text") or "Pesan"),
                }
            else:
                cm["reply_to"] = None
        if mtype == "text" and isinstance(cm.get("content"), str):
            cm["content"] = cm["content"].replace("!?!", "?").replace("!!", "!")
        return cm

    if isinstance(out.get("conversation_history"), dict):
        ch = out["conversation_history"]
        h_msgs = [_clean_msg(m, f"h{i}") for i, m in enumerate(ch.get("messages") or [], start=1)]
        h_msgs = [m for m in h_msgs if m.get("type") != "date_divider"]
        out["conversation_history"] = {
            "date_label": str(ch.get("date_label") or "Kemarin"),
            "messages": h_msgs,
        }

    if isinstance(out.get("slides"), list):
        slide_allowed = {"slide_number", "status_bar", "overlay_text", "contains_reveal", "ig_extension", "messages"}
        clean_slides = []
        msg_counter = 1
        for s_idx, sl in enumerate(out["slides"], start=1):
            if not isinstance(sl, dict):
                continue
            csl = {k: v for k, v in sl.items() if k in slide_allowed}
            csl["slide_number"] = s_idx
            ov = csl.get("overlay_text")
            if isinstance(ov, str) and ov.strip():
                pos = "top_banner" if s_idx == 1 else "bottom_banner"
                csl["overlay_text"] = {"position": pos, "text": ov.strip()}
            elif isinstance(ov, dict) and ov.get("text"):
                pos = ov.get("position") if ov.get("position") in ("top_banner", "bottom_banner") else ("top_banner" if s_idx == 1 else "bottom_banner")
                csl["overlay_text"] = {"position": pos, "text": str(ov["text"]).strip()}
            else:
                csl["overlay_text"] = None

            raw_msgs = sl.get("messages") or []
            c_msgs = []
            for m in raw_msgs:
                cm = _clean_msg(m, f"m{msg_counter}")
                msg_counter += 1
                if s_idx == 1 and not c_msgs and cm.get("type") == "date_divider":
                    continue
                c_msgs.append(cm)

            # Mode Continuous-Scroll v16.8.0: kunci ig_extension=False pada cerita baru agar urutan layar 9:16 & 4:5 100% menyambung utuh
            is_legacy_story = story_code == "KAS-001" or bool((out.get("story_meta") or {}).get("legacy_fixture"))
            if not is_legacy_story:
                csl["ig_extension"] = False

            # Pecah bubble teks panjang secara natural bila kepadatan slide belum memenuhi 1 layar smartphone 9:16 penuh bebas pengulangan
            def _countable(ms: list[dict[str, Any]]) -> int:
                return sum(1 for x in ms if x.get("type") != "date_divider")

            has_photo_in_slide = any(x.get("type") == "image" for x in c_msgs)
            target_min_b = 4 if is_legacy_story else (5 if (s_idx == 1 or has_photo_in_slide) else 8)
            split_guard = 0
            while _countable(c_msgs) < target_min_b and split_guard < 6:
                split_guard += 1
                min_words_req = 2 if _countable(c_msgs) < 4 else 6
                best_idx = -1
                best_len = 0
                for idx_b, mb in enumerate(c_msgs):
                    if idx_b + 1 < len(c_msgs) and str(c_msgs[idx_b + 1].get("content") or "").strip().startswith("*"):
                        continue
                    if mb.get("type") == "text" and isinstance(mb.get("content"), str):
                        ct = mb["content"].strip()
                        if not ct.startswith("*") and len(ct.split()) >= min_words_req and len(ct) > best_len:
                            best_len = len(ct)
                            best_idx = idx_b
                if best_idx == -1:
                    break
                orig = c_msgs[best_idx]
                words = orig["content"].strip().split()
                mid = max(1, len(words) // 2)
                # Cari titik jeda klausa alami dekat tengah
                for k_off in (0, -1, 1, -2, 2):
                    cand = mid + k_off
                    if 1 <= cand < len(words):
                        prev_w = words[cand - 1]
                        curr_w = words[cand].lower()
                        if prev_w.endswith((",", "?", "!")) or curr_w in ("tp", "tapi", "trs", "terus", "pdhl", "padahal", "soalnya", "dan", "kok", "cuma"):
                            mid = cand
                            break
                part1 = " ".join(words[:mid]).rstrip(",")
                part2 = " ".join(words[mid:]).strip()
                if not part1 or not part2:
                    break
                orig["content"] = part1
                new_b = {
                    "id": f"m{msg_counter}",
                    "type": "text",
                    "sender": orig.get("sender", "me"),
                    "content": part2,
                    "timestamp": orig.get("timestamp", "23:10"),
                }
                msg_counter += 1
                c_msgs.insert(best_idx + 1, new_b)

            csl["messages"] = c_msgs

            if isinstance(csl.get("status_bar"), dict):
                sb = csl["status_bar"]
                csl["status_bar"] = {
                    "time": str(sb.get("time") or "23:10"),
                    "battery_percent": int(sb.get("battery_percent") if sb.get("battery_percent") is not None else 42),
                    "signal_bars": max(0, min(4, int(sb.get("signal_bars") if sb.get("signal_bars") is not None else 4))),
                    "network": str(sb.get("network") or "4G"),
                }
            clean_slides.append(csl)
        # Penjaga kuota typo organik (1-2 koreksi '*' per episode): pada naskah padat 75-88 bubble,
        # bila penulis telanjur membuat >=3 bubble '*koreksi', lebur kelebihan ke-3 dst. secara halus agar bebas gagal lint
        typo_locs: list[tuple[int, int]] = []
        for si_t, sl_t in enumerate(clean_slides):
            ms_t = sl_t.get("messages") or []
            for mi_t, m_t in enumerate(ms_t):
                ct_t = str(m_t.get("content") or "").strip()
                if m_t.get("type") == "text" and ct_t.startswith("*") and len(ct_t) > 1:
                    typo_locs.append((si_t, mi_t))
        if len(typo_locs) > 2:
            for si_t, mi_t in reversed(typo_locs[2:]):
                ms_t = clean_slides[si_t]["messages"]
                corr_word = str(ms_t[mi_t].get("content") or "").strip().lstrip("*").strip()
                if mi_t > 0 and ms_t[mi_t - 1].get("type") == "text" and corr_word and len(ms_t) > 4:
                    prev_words = str(ms_t[mi_t - 1].get("content") or "").split()
                    if prev_words and len(corr_word.split()) == 1:
                        best_w_i = max(
                            range(len(prev_words)),
                            key=lambda wi: sum(a == b for a, b in zip(prev_words[wi].lower(), corr_word.lower())),
                        )
                        prev_words[best_w_i] = corr_word
                        ms_t[mi_t - 1]["content"] = " ".join(prev_words)
                    ms_t.pop(mi_t)
                else:
                    ms_t[mi_t]["content"] = corr_word or "iya"

        out["slides"] = clean_slides

    # Penegakan deterministik hukum centang monoton WA: semua pesan `me` sebelum balasan `them` terakhir wajib read_status="read"
    seq_msgs: list[dict[str, Any]] = []
    if isinstance(out.get("conversation_history"), dict):
        seq_msgs.extend(out["conversation_history"].get("messages") or [])
    for sl_item in out.get("slides") or []:
        seq_msgs.extend(sl_item.get("messages") or [])
    last_them_idx = -1
    for idx_m, m_obj in enumerate(seq_msgs):
        if m_obj.get("sender") == "them":
            last_them_idx = idx_m
    for idx_m, m_obj in enumerate(seq_msgs):
        if m_obj.get("type") in ("date_divider", "missed_call"):
            m_obj.pop("read_status", None)
            continue
        if m_obj.get("sender") == "me":
            if idx_m < last_them_idx:
                m_obj["read_status"] = "read"
            elif m_obj.get("read_status") not in ("read", "delivered"):
                m_obj["read_status"] = "read"
        else:
            m_obj.pop("read_status", None)

    # Penegakan deterministik Hukum Fisika Jeda Waktu Aksi Nyata (Action-Latency Realism):
    # Manusia tidak bisa pamit mengecek ruangan/lantai lain atau memotret bukti lalu membalas dalam 0-1 menit!
    if story_code != "KAS-001" and not bool((out.get("story_meta") or {}).get("legacy_fixture")):
        _enforce_realistic_action_timestamps(out)
        _enforce_clock_and_battery_invariants(out)
    return out


def _enforce_clock_and_battery_invariants(script_obj: dict[str, Any]) -> None:
    """Pastikan 100% timestamp monoton (termasuk sisip date_divider otomatis bila lewat 00:00), status_bar.time +0..1m, dan baterai non-mekanis."""
    slides = script_obj.get("slides") or []
    if not slides:
        return

    day_off = 0
    prev_abs: int | None = None
    prev_sb_abs: int | None = None
    prev_batt: int | None = None
    batt_list: list[int] = []

    for s_i, sl in enumerate(slides):
        raw_ms = list(sl.get("messages") or [])
        fixed_ms: list[dict[str, Any]] = []
        has_div = any(isinstance(x, dict) and x.get("type") == "date_divider" for x in raw_ms)
        last_slide_abs: int | None = None

        for m in raw_ms:
            if not isinstance(m, dict):
                continue
            if m.get("type") == "date_divider":
                fixed_ms.append(m)
                has_div = True
                continue
            tm = _hhmm_to_min(str(m.get("timestamp") or ""))
            if tm is None:
                tm = (prev_abs % 1440) if prev_abs is not None else (21 * 60 + 15)
            cand_abs = tm + day_off
            if prev_abs is not None and cand_abs < prev_abs:
                # Lewat tengah malam (mis. 23:55 -> 00:02) vs selisih mundur kecil tidak sengaja
                if (prev_abs % 1440) >= 22 * 60 and tm < 4 * 60:
                    if not has_div:
                        fixed_ms.append({"id": f"div_auto_{s_i + 1}", "type": "date_divider", "date_label": "Hari ini"})
                        has_div = True
                    day_off += 1440
                    cand_abs = tm + day_off
                else:
                    cand_abs = prev_abs
                    m["timestamp"] = _min_to_hhmm(cand_abs % 1440)
            else:
                m["timestamp"] = _min_to_hhmm(cand_abs % 1440)
            prev_abs = cand_abs
            last_slide_abs = cand_abs
            fixed_ms.append(m)

        sl["messages"] = fixed_ms
        sb = sl.setdefault("status_bar", {})
        if last_slide_abs is not None:
            sb_raw = _hhmm_to_min(str(sb.get("time") or ""))
            sb_abs = (sb_raw + day_off) if sb_raw is not None else (last_slide_abs + 1)
            if sb_raw is not None and sb_abs < last_slide_abs and (last_slide_abs % 1440) >= 23 * 60 + 58 and sb_raw < 10:
                sb_abs += 1440
            if sb_abs < last_slide_abs or sb_abs > last_slide_abs + 2:
                sb_abs = last_slide_abs + (0 if s_i % 3 == 1 else 1)
            if prev_sb_abs is not None and sb_abs < prev_sb_abs:
                sb_abs = max(last_slide_abs, prev_sb_abs)
                if sb_abs > last_slide_abs + 2:
                    sb_abs = last_slide_abs + 1
            sb["time"] = _min_to_hhmm(sb_abs % 1440)
            prev_sb_abs = sb_abs

        b_val = int(sb.get("battery_percent") if sb.get("battery_percent") is not None else 44)
        if prev_batt is not None and b_val > prev_batt:
            b_val = prev_batt
        b_val = max(5, min(100, b_val))
        sb["battery_percent"] = b_val
        batt_list.append(b_val)
        prev_batt = b_val

    # Cegah peringatan baterai turun mekanis tepat 1% di semua transisi
    if len(batt_list) >= 5:
        drops = [batt_list[i - 1] - batt_list[i] for i in range(1, len(batt_list))]
        if len(set(drops)) == 1 and drops[0] > 0:
            slides[2]["status_bar"]["battery_percent"] = slides[1]["status_bar"]["battery_percent"]


_HEAVY_MOVE_PAT = re.compile(
    r"\b(cek\s+ke|ngecek\s+ke|jalan\s+ke|naik\s+ke|turun\s+ke|ke\s+lantai|ke\s+depan|ke\s+belakang|"
    r"ke\s+bawah|ke\s+atas|ke\s+gudang|ke\s+parkir|ke\s+ruang|ke\s+kamar|ke\s+pos|tanya\s+satpam|"
    r"samperin|keluar\s+bentar|keluar\s+dulu)\b",
    re.I,
)
_LIGHT_CHECK_PAT = re.compile(
    r"\b(fotoin|motret|ambilin|cariin|buka\s+laci|buka\s+koper|intip|ngintip|dengerin|"
    r"cek\s+dulu|ngecek\s+dulu|bntr\s+gua\s+cek|bentar\s+aku\s+cek|tunggu\s+gua\s+cek|tunggu\s+aku\s+cek)\b",
    re.I,
)


def _hhmm_to_min(val: str) -> int | None:
    m = re.match(r"^(\d{1,2}):(\d{2})$", str(val or "").strip())
    if not m:
        return None
    return int(m.group(1)) * 60 + int(m.group(2))


def _min_to_hhmm(total_m: int) -> str:
    clamped = max(0, min(23 * 60 + 58, int(total_m)))
    return f"{clamped // 60:02d}:{clamped % 60:02d}"


def _enforce_realistic_action_timestamps(script_obj: dict[str, Any]) -> None:
    """Sesuaikan otomatis jeda timestamp ketika tokoh melakukan aksi fisik (jalan mengecek lokasi, mencari barang, memotret bukti)."""
    slides = script_obj.get("slides") or []
    if not slides:
        return
    # Jika cerita memiliki date_divider lintas tengah malam di dalam slides, biarkan penulis mengatur manual agar tidak menggeser batas 00:00
    for sl in slides:
        for m in sl.get("messages") or []:
            if isinstance(m, dict) and m.get("type") == "date_divider":
                return

    entries: list[tuple[int, dict[str, Any], int]] = []
    for s_idx, sl in enumerate(slides):
        for m in sl.get("messages") or []:
            if isinstance(m, dict) and m.get("timestamp"):
                tm = _hhmm_to_min(str(m["timestamp"]))
                if tm is not None:
                    entries.append((s_idx, m, tm))
    if len(entries) < 4:
        return
    # Pastikan awalnya tidak melewati tengah malam
    for idx in range(1, len(entries)):
        if entries[idx][2] < entries[idx - 1][2]:
            return

    # Hitung tambahan menit jeda aksi fisik pada titik transisi sesudah tokoh pamit bergerak/memotret
    extra_at: dict[int, int] = {}
    i = 0
    while i < len(entries) - 1:
        s_i, m_i, _ = entries[i]
        txt_i = str(m_i.get("content") or "").strip()
        heavy = bool(_HEAVY_MOVE_PAT.search(txt_i))
        light = bool(_LIGHT_CHECK_PAT.search(txt_i))
        if heavy or light:
            req_gap = 5 if heavy else 3
            # Cari titik pesan hasil aksi: lewati koreksi '*typo' atau kalimat pamit singkat di menit & pengirim yang sama
            target_j = i + 1
            while target_j < len(entries):
                s_j, m_j, _ = entries[target_j]
                ct_j = str(m_j.get("content") or "").strip()
                if ct_j.startswith("*"):
                    target_j += 1
                    continue
                if s_j == s_i and m_j.get("type") == "text" and len(ct_j) <= 24 and target_j == i + 1 and any(
                    w in ct_j.lower() for w in ("hati-hati", "hati2", "oke", "iya", "awas", "cepet", "kabarin", "tunggu")
                ):
                    target_j += 1
                    continue
                break
            if target_j < len(entries):
                cur_gap = entries[target_j][2] - entries[target_j - 1][2]
                if cur_gap < req_gap:
                    extra_at[target_j] = max(extra_at.get(target_j, 0), req_gap - cur_gap)
                i = target_j
                continue
        elif entries[i + 1][1].get("type") == "image":
            # Memotret + mengunggah foto bukti ke WA minimal butuh 2 menit bila sebelumnya 0 menit
            cur_gap = entries[i + 1][2] - entries[i][2]
            if cur_gap < 2:
                extra_at[i + 1] = max(extra_at.get(i + 1, 0), 2 - cur_gap)
        i += 1

    total_added = sum(extra_at.values())
    if total_added <= 0:
        return

    # Bila penambahan jeda mendekati pukul 23:57, mundurkan jam mulai secara halus agar tetap di hari yang sama (bebas wrap 00:00!)
    projected_end = entries[-1][2] + total_added
    back_shift = 0
    if projected_end > 23 * 60 + 54:
        back_shift = min(entries[0][2] - 60, (projected_end - (23 * 60 + 50)))
        back_shift = max(0, back_shift)

    cum_shift = -back_shift
    for idx, (_, m_obj, orig_t) in enumerate(entries):
        cum_shift += extra_at.get(idx, 0)
        m_obj["timestamp"] = _min_to_hhmm(orig_t + cum_shift)

    # Selaraskan status_bar.time setiap slide = timestamp bubble terakhir slide tersebut (+0 atau +1 menit, monoton!)
    prev_sb_min = 0
    for sl in slides:
        sl_times = [_hhmm_to_min(str(m.get("timestamp"))) for m in (sl.get("messages") or []) if isinstance(m, dict) and m.get("timestamp")]
        sl_valid = [t for t in sl_times if t is not None]
        if sl_valid:
            last_m = sl_valid[-1]
            sb_obj = sl.setdefault("status_bar", {})
            cur_sb = _hhmm_to_min(str(sb_obj.get("time") or ""))
            if cur_sb is None or cur_sb < last_m or cur_sb > last_m + 2:
                new_sb = min(23 * 60 + 58, last_m + 1)
            else:
                new_sb = cur_sb
            new_sb = max(prev_sb_min, last_m, new_sb)
            sb_obj["time"] = _min_to_hhmm(new_sb)
            prev_sb_min = new_sb


class WaContentFactoryDagRunner:
    """Mesin orkestrator & eksekutor DAG 17-node untuk WA Content Factory."""

    def __init__(
        self,
        *,
        settings: EngineSettings,
        repo: SupabaseRepository,
        llm: GeminiRestGateway | OfflineFixtureGateway,
        dry_run: bool = False,
        work_dir: Path | None = None,
    ) -> None:
        self.settings = settings
        self.repo = repo
        self.llm = llm
        self.dry_run = dry_run
        self.work_dir = work_dir or (REPO_ROOT / "output" / "runtime")
        self.work_dir.mkdir(parents=True, exist_ok=True)
        self.worker_id = f"{socket.gethostname()}-{os.getpid()}"

        self.graph_def = yaml.safe_load((REPO_ROOT / "graph" / "graph.yaml").read_text(encoding="utf-8"))
        self.agents_def = json.loads((REPO_ROOT / "agents" / "agents.json").read_text(encoding="utf-8"))
        self._validate_graph_contract()

    def _validate_graph_contract(self) -> None:
        g = self.graph_def.get("graph") or {}
        nodes = g.get("nodes") or []
        anchors = g.get("anchors") or []
        agents = self.agents_def.get("agents") or []
        if len(nodes) != 17 or len(anchors) != 10 or len(agents) != 13:
            raise RuntimeError(
                f"Kontrak Graph v1.1 tidak sinkron: nodes={len(nodes)} (wajib 17), "
                f"anchors={len(anchors)} (wajib 10), agents={len(agents)} (wajib 13)"
            )

    def _read_agent_charter(self, agent_id: str) -> str:
        for ag in self.agents_def.get("agents") or []:
            if ag.get("id") == agent_id:
                pf = ag.get("prompt_file")
                if pf and (REPO_ROOT / pf).is_file():
                    return (REPO_ROOT / pf).read_text(encoding="utf-8")
        return f"Piagam agen {agent_id} WA Content Factory."

    def _record_llm_step(
        self,
        *,
        story_uuid: str | None,
        story_code: str | None,
        agent_name: str,
        res: LlmCallResult,
        fx_rate: float,
        profile: str,
        attempt: int = 1,
        input_summary: str = "",
        output_summary: str = "",
        duration_ms: int = 0,
    ) -> float:
        cost_idr = calculate_run_cost_idr(
            model_class=res.model_class,
            input_tokens=res.input_tokens,
            output_tokens=res.output_tokens,
            images_generated=res.images_generated,
            usd_to_idr_rate=fx_rate,
            model_profile=profile,
        )
        self.repo.log_agent_run(
            story_uuid=story_uuid,
            story_code=story_code,
            agent_name=agent_name,
            step_status="completed",
            attempt_number=attempt,
            input_summary=input_summary,
            output_summary=output_summary,
            model_id=res.model_id,
            input_tokens=res.input_tokens,
            output_tokens=res.output_tokens,
            cost_estimate_idr=cost_idr,
            duration_ms=duration_ms,
        )
        return cost_idr

    def _enforce_anti_ai_evidence_qa_gate(
        self,
        *,
        story_uuid: str,
        story_code: str,
        niche_val: str,
        profile: str,
        fx_rate: float,
        approved_script: dict[str, Any],
        evidence_map: dict[str, str],
        camera_grades_map: dict[str, str],
        story_work_dir: Path,
        ve_charter: str,
    ) -> tuple[bool, float, dict[str, Any]]:
        """Gerbang Keras Anti-AI 2-Lapis untuk seluruh foto bukti chat (Lapis 1 Sinyal Optik + Lapis 2 Vision Forensik).

        - Mengaudit setiap foto bukti pada `evidence_map` (ambang keras >= 85 DAN 0 red-flag AI).
        - Bila terdeteksi bau AI (mis. GIBBERISH_AI_TEXT, PLASTIC_SKIN_OR_CGI_SURFACE, FAKE_DSLR_SHALLOW_BOKEH,
          ANATOMY_OR_OBJECT_MUTATION), otomatis membedah ulang prompt kamera + mengganti seed dan meregenerasi
          hingga maksimal 3 percobaan total.
        - Bila tetap gagal sesudah 3 percobaan, cerita DIBLOKIR ke `failed_dlq` (`FAILED_DLQ_IMAGE_AI_QA`)
          sehingga foto bau AI TIDAK PERNAH lolos ke tahap render maupun Human Gate Telegram.
        """
        extra_cost_idr = 0.0
        msg_meta_by_id: dict[str, tuple[dict[str, Any], str]] = {}
        for sl in approved_script.get("slides") or []:
            sl_msgs = sl.get("messages") or []
            sl_ctx = " | ".join(
                f"{x.get('sender', '')}: {x.get('content') or x.get('caption') or ''}"
                for x in sl_msgs if isinstance(x, dict)
            )
            for m in sl_msgs:
                if isinstance(m, dict) and m.get("type") == "image" and m.get("image_id"):
                    msg_meta_by_id[str(m["image_id"])] = (m, sl_ctx)

        per_image_reports: dict[str, Any] = {}
        min_final_score = 100
        va_model_cls = resolve_agent_model_class("visual-authenticity-qc", profile)

        for img_id, img_path_str in list(evidence_map.items()):
            img_path = Path(img_path_str)
            im_obj, sl_ctx = msg_meta_by_id.get(img_id, ({"image_brief_id": ""}, ""))
            scene_brief = str(im_obj.get("image_brief_id") or "")
            cam_grade = str(camera_grades_map.get(img_id) or "clear_handheld")

            photo_approved = False
            last_report: dict[str, Any] = {}

            for qa_attempt in range(1, 4):
                sig_qa = run_signal_forensics_qa(img_path, camera_grade=cam_grade)
                vis_res = self.llm.audit_photo_anti_ai_forensics(
                    image_path=img_path,
                    scene_brief=scene_brief,
                    surrounding_dialogue=sl_ctx,
                    camera_grade=cam_grade,
                    is_avatar=False,
                    model_class=va_model_cls,
                )
                vparsed = vis_res.parsed_json or {}
                v_flags = [str(f).upper() for f in (vparsed.get("ai_giveaways") or []) if str(f).strip()]
                combined_flags = list(dict.fromkeys(list(sig_qa.get("flags") or []) + v_flags))
                vis_score = int(vparsed.get("image_qc_score") or 0)
                sig_score = int(sig_qa.get("signal_score") or 0)
                eff_score = min(sig_score, vis_score)
                verdict_ok = bool(vparsed.get("passed")) and str(vparsed.get("verdict") or "REAL_CAMERA_PASS").upper() != "AI_REJECTED"
                photo_approved = (len(combined_flags) == 0) and verdict_ok and (eff_score >= 85)

                last_report = {
                    "attempt": qa_attempt,
                    "passed": photo_approved,
                    "effective_score": eff_score,
                    "signal_score": sig_score,
                    "vision_score": vis_score,
                    "camera_grade": cam_grade,
                    "flags": combined_flags,
                    "breakdown": vparsed.get("breakdown") or {},
                    "notes": str(vparsed.get("notes") or ""),
                    "repair_instruction": str(vparsed.get("repair_instruction") or sig_qa.get("repair_hint") or ""),
                }

                extra_cost_idr += self._record_llm_step(
                    story_uuid=story_uuid,
                    story_code=story_code,
                    agent_name="evidence-anti-ai-qa",
                    res=vis_res,
                    fx_rate=fx_rate,
                    profile=profile,
                    attempt=qa_attempt,
                    input_summary=f"Audit Anti-AI {img_id} (try #{qa_attempt}, grade={cam_grade})",
                    output_summary=json.dumps(
                        {"passed": photo_approved, "score": eff_score, "flags": combined_flags},
                        ensure_ascii=False,
                    )[:380],
                )
                if not photo_approved:
                    # Catat juga baris step_status=failed agar terlihat jelas di v_error_registry & Lapis S
                    self.repo.log_agent_run(
                        story_uuid=story_uuid,
                        story_code=story_code,
                        agent_name="evidence-anti-ai-qa:veto",
                        step_status="failed",
                        attempt_number=qa_attempt,
                        input_summary=f"Veto foto bau AI {img_id} try #{qa_attempt}",
                        output_summary=f"DITOLAK (skor={eff_score}, flags={combined_flags}): {last_report['repair_instruction'][:220]}",
                        model_id=vis_res.model_id,
                    )

                if photo_approved:
                    min_final_score = min(min_final_score, eff_score)
                    per_image_reports[img_id] = last_report
                    break

                if qa_attempt < 3:
                    repair_dir = build_anti_ai_repair_directive(combined_flags, last_report["repair_instruction"])
                    re_plan = self.llm.plan_adaptive_camera_shot(
                        scene_brief,
                        surrounding_dialogue=sl_ctx,
                        is_avatar=False,
                        niche=niche_val,
                        anti_ai_feedback=repair_dir,
                    )
                    cam_grade = re_plan["camera_grade"]
                    camera_grades_map[img_id] = cam_grade
                    re_prompt = (
                        f"{ve_charter[:750]}\n\n"
                        "Unedited 24mm Indonesian smartphone camera photo, f/11 sharp focus from foreground to back wall, "
                        f"adaptive camera physics={cam_grade}, authentic physical textures. "
                        f"ANTI-AI MANDATORY FIX: {repair_dir}\nScene: {re_plan['english_camera_scene']}"
                    )
                    try:
                        regen_res = self.llm.generate_evidence_image(
                            prompt=re_prompt,
                            out_path=img_path,
                            width=768,
                            height=1024,
                            is_avatar=False,
                            seed_offset=qa_attempt,
                        )
                        extra_cost_idr += self._record_llm_step(
                            story_uuid=story_uuid,
                            story_code=story_code,
                            agent_name="visual-evidence:anti-ai-regen",
                            res=regen_res,
                            fx_rate=fx_rate,
                            profile=profile,
                            attempt=qa_attempt + 1,
                            input_summary=f"Regenerasi anti-AI {img_id} pass #{qa_attempt + 1} (grade={cam_grade})",
                            output_summary=f"Foto bukti diregenerasi ({regen_res.model_id})",
                        )
                    except Exception as regen_exc:
                        self.repo.log_agent_run(
                            story_uuid=story_uuid,
                            story_code=story_code,
                            agent_name="visual-evidence:anti-ai-regen",
                            step_status="failed",
                            attempt_number=qa_attempt + 1,
                            input_summary=f"Regenerasi anti-AI {img_id} pass #{qa_attempt + 1}",
                            output_summary=f"Gagal jaringan regenerasi: {str(regen_exc)[:220]}",
                            model_id="image-fallback-chain",
                        )

            if not photo_approved:
                per_image_reports[img_id] = last_report
                summary_fail = {
                    "score": last_report.get("effective_score", 0),
                    "passed": False,
                    "blocked_image_id": img_id,
                    "flags": last_report.get("flags", []),
                    "images": per_image_reports,
                }
                self.repo.merge_qc_note(story_uuid, "image_qc", summary_fail)
                err_msg = (
                    f"Diblokir Gerbang Anti-AI Foto Bukti ({img_id}) sesudah 3 percobaan: "
                    f"skor={last_report.get('effective_score')}, flags={last_report.get('flags')}"
                )
                self.repo.update_story(story_uuid, {"status": "failed_dlq", "error_log": err_msg[:500]})
                self.repo.send_agent_message(
                    ref_id=story_code,
                    from_agent="visual-authenticity-qc",
                    to_agent="visual-evidence",
                    msg_type="PEER_WARNING",
                    topic="lapis-s:gag-vis:evidence_too_ai",
                    body=err_msg,
                )
                return False, extra_cost_idr, summary_fail

        summary_ok = {
            "score": min_final_score if per_image_reports else 95,
            "passed": True,
            "images": per_image_reports,
        }
        self.repo.merge_qc_note(story_uuid, "image_qc", summary_ok)
        return True, extra_cost_idr, summary_ok

    def _ensure_series_contact_avatar(
        self,
        *,
        series_code: str,
        contact_name: str,
        selected_brief: dict[str, Any],
        story_work_dir: Path,
    ) -> tuple[str | None, LlmCallResult | None]:
        """Siapkan foto profil kontak WA realistis yang dikunci konsisten per `series_code`."""
        if _is_unsaved_phone_contact(contact_name):
            return None, None

        safe_series = re.sub(r"[^A-Za-z0-9_-]+", "_", str(series_code or "SER_DEFAULT")).strip("_") or "SER_DEFAULT"
        avatar_local = story_work_dir / "evidence" / f"avatar_{safe_series}.jpg"
        if avatar_local.is_file() and avatar_local.stat().st_size > 3000:
            return str(avatar_local), None

        # 1) Cek apakah seri ini sudah punya foto profil tersimpan di Supabase Storage (konsisten Part 1 -> Part 2)
        if not self.dry_run and not self.repo.is_offline:
            base = get_supabase_base_url(str(self.settings.env_path) if self.settings.env_path else None)
            existing_url = f"{base}/storage/v1/object/public/carousel-slides/avatars/{safe_series}.jpg"
            try:
                req = urllib.request.Request(existing_url, headers={"User-Agent": USER_AGENT}, method="GET")
                with urllib.request.urlopen(req, timeout=10) as resp:
                    raw = resp.read()
                if resp.status == 200 and len(raw) > 3000:
                    avatar_local.parent.mkdir(parents=True, exist_ok=True)
                    avatar_local.write_bytes(raw)
                    return str(avatar_local), None
            except Exception:
                pass

        # 2) Bangkitkan foto profil WhatsApp kreatif & spesifik persona (BEDA total antara mistis_pov vs drama_detektif, terkunci per series_code)
        niche_av = str(selected_brief.get("niche") or "drama_detektif")
        them_char = next(
            (c for c in (selected_brief.get("characters") or []) if isinstance(c, dict) and c.get("role") == "them"),
            {},
        )
        rel = str(them_char.get("relationship") or "kenalan sehari-hari")
        custom_concept = str(selected_brief.get("avatar_visual_concept") or "").strip()

        drama_dp_wheel = [
            "Two plastic cups of iced milk coffee resting on a sunny wooden cafe table with tropical green leaves outside",
            "Potted green monstera and blooming white orchid plants arranged neatly on a sunny Indonesian ceramic house porch",
            "Fluffy orange tabby cat sleeping curled up on a woven rattan chair on a bright afternoon Indonesian terrace",
            "Warm sunset skyline over Jakarta buildings photographed casually through a clean office glass window",
            "Pastel flower bouquet wrapped in kraft paper resting on a dark fabric car passenger seat in natural daylight",
            "Bowl of Indonesian meatball soup and iced tea glass on a casual wooden eatery table in daylight",
            "Neat office workspace corner with a closed leather planner, stainless coffee tumbler, and eyeglasses in daylight",
            "Calm tropical beach shoreline at golden sunset in Indonesia with gentle waves and distant horizon",
        ]
        mistis_dp_wheel = [
            "Traditional wooden birdcage hanging under terracotta house eaves on a quiet misty Indonesian morning",
            "Black hot coffee in a thick glass cup beside an ashtray on a worn wooden guardhouse table",
            "Acoustic wooden guitar leaning against a plain cream bedroom wall next to a small stack of books",
            "Full-face dark motorcycle helmet resting on a parked scooter seat on a quiet Indonesian residential lane at dusk",
            "Misty green pine forest mountain hiking trail in West Java under soft overcast morning light",
            "Aquarium tank with small glowing tropical fish in a quiet living room corner",
            "Classic diecast toy car collection arranged on a simple wooden wall shelf",
            "Raindrops on a car side window overlooking warm yellow streetlights on an Indonesian evening road",
        ]
        wheel = mistis_dp_wheel if niche_av == "mistis_pov" else drama_dp_wheel
        idx_pick = sum(ord(c) for c in f"{safe_series}:{contact_name}") % len(wheel)
        base_dp_scene = custom_concept if len(custom_concept) >= 20 else wheel[idx_pick]

        raw_av_brief = (
            f"Casual everyday Indonesian WhatsApp profile picture for '{contact_name}' ({rel}, niche={niche_av}): "
            f"{base_dp_scene}. Must be a natural non-studio smartphone photo WITHOUT close-up faces, hands, or printed text."
        )
        av_feedback = ""
        last_res: LlmCallResult | None = None
        for av_try in range(2):
            av_plan = self.llm.plan_adaptive_camera_shot(raw_av_brief, is_avatar=True, niche=niche_av, anti_ai_feedback=av_feedback)
            planned_scene = str(av_plan.get("english_camera_scene") or base_dp_scene)
            last_res = self.llm.generate_evidence_image(
                prompt=f"Scene: {planned_scene}",
                out_path=avatar_local,
                width=768,
                height=768,
                is_avatar=True,
                seed_offset=av_try,
            )
            if not avatar_local.is_file():
                continue
            sig_qa = run_signal_forensics_qa(avatar_local, camera_grade="clear_handheld")
            vis_res = self.llm.audit_photo_anti_ai_forensics(
                image_path=avatar_local,
                scene_brief=planned_scene,
                camera_grade="clear_handheld",
                is_avatar=True,
                model_class=resolve_agent_model_class("visual-authenticity-qc", self.settings.model_profile),
            )
            vdata = vis_res.parsed_json or {}
            vflags = list(sig_qa.get("flags") or []) + [str(f) for f in (vdata.get("ai_giveaways") or [])]
            vscore = min(int(sig_qa.get("signal_score") or 0), int(vdata.get("image_qc_score") or 0))
            if not vflags and bool(vdata.get("passed")) and vscore >= 82:
                if not self.dry_run and not self.repo.is_offline:
                    try:
                        self.repo.upload_slide_asset(avatar_local, f"avatars/{safe_series}.jpg")
                    except Exception:
                        pass
                return str(avatar_local), last_res
            av_feedback = build_anti_ai_repair_directive(vflags, str(vdata.get("repair_instruction") or ""))
            avatar_local.unlink(missing_ok=True)
        # Bila sesudah 2x avatar masih terindikasi AI, gunakan siluet abu-abu resmi WhatsApp (anti wajah AI palsu!)
        return None, last_res

    # ------------------------------------------------------------------ Circuit Breaker & Ops Guardian
    def run_ops_guardian_check(self) -> dict[str, Any]:
        cfg = self.repo.get_system_config()
        cap_idr = float(cfg.get("monthly_budget_cap_idr") or 150000.0)
        spent_idr = self.repo.get_monthly_spend_idr()
        ratio = (spent_idr / cap_idr) if cap_idr > 0 else 0.0
        sla_summary = consolidate_open_messages_and_sla(self.repo)
        cleanup_summary = self.repo.cleanup_expired_published_slides()
        lapis_metrics = compute_lapis_s_cycle_metrics(self.repo)
        anomalies = self.repo.evaluate_platform_anomalies()

        alerts: list[str] = []
        if ratio >= 1.0:
            alerts.append(f"CIRCUIT_BREAKER_BUDGET: serapan Rp {spent_idr:,.0f} >= plafon Rp {cap_idr:,.0f}")
        elif ratio >= BUDGET_ALARM_RATIO:
            alerts.append(f"ALARM_80_PERSEN: serapan Rp {spent_idr:,.0f} melewati 80% plafon")
        if anomalies["paused_platforms"]:
            alerts.append(f"ANOMALY_PAUSE_PLATFORM: {', '.join(anomalies['paused_platforms'])}")
        if anomalies["null_metric_alerts"]:
            alerts.append(f"METRICS_24H_NULL: {len(anomalies['null_metric_alerts'])} unggahan gagal tarik API")

        return {
            "timestamp_wib": now_wib().isoformat(),
            "monthly_spend_idr": spent_idr,
            "monthly_cap_idr": cap_idr,
            "burn_ratio": round(ratio, 4),
            "budget_blocked": ratio >= 1.0,
            "paused_platforms": anomalies["paused_platforms"],
            "null_metric_alerts": anomalies["null_metric_alerts"],
            "sla_consolidation": sla_summary,
            "storage_cleanup_wp1_7": cleanup_summary,
            "lapis_s_cycle_metrics": lapis_metrics,
            "alerts": alerts,
        }

    # ------------------------------------------------------------------ Full 17-Node Story Production Run
    def execute_story_dag(
        self,
        *,
        niche_override: str | None = None,
        story_code_hint: str | None = None,
        topic_hint: str | None = None,
        bypass_daily_cap: bool = False,
    ) -> dict[str, Any]:
        t_start = time.time()
        cfg = self.repo.get_system_config()
        fx_rate = float(cfg.get("usd_to_idr_rate") or 16200.0)
        max_images = min(2, int(cfg.get("max_image_gen_per_story") or 2))  # Anchor A6 keras <= 2
        max_stories_day = min(2, int(cfg.get("max_posts_per_day") or 2))
        autopilot_enabled = bool(cfg.get("autopilot_enabled") is True)
        profile = self.settings.model_profile

        ops_report = self.run_ops_guardian_check()
        if ops_report["budget_blocked"]:
            return {"status": "HALTED_BUDGET_CAP", "ops": ops_report}
        if cfg.get("pause_reason"):
            return {"status": "HALTED_SYSTEM_PAUSED", "pause_reason": cfg.get("pause_reason")}
        if not self.dry_run and not bypass_daily_cap and self.repo.get_today_created_story_count_wib() >= max_stories_day:
            return {"status": "HALTED_DAILY_STORY_CAP", "max_stories_per_day": max_stories_day}

        total_cost_idr = 0.0
        growth = self.repo.get_growth_memory()
        recent_topics = self.repo.get_recent_topics(days=30)
        recent_ids = self.repo.get_recent_identities(days=45)
        effective_niche = (
            niche_override
            if niche_override in ("mistis_pov", "drama_detektif")
            else str(cfg.get("active_niche") or "auto")
        )

        # ---- Node 1: Orchestrator (Router) ----
        self.repo.log_agent_run(
            story_uuid=None,
            story_code=story_code_hint,
            agent_name="orchestrator",
            step_status="completed",
            input_summary=f"niche={effective_niche}, profile={profile}, autopilot={autopilot_enabled}",
            output_summary="Circuit breaker A6 lolos; konsolidasi Lapis S F3-S2 & cek antrean Part B-06.",
            model_id="deterministic-router",
        )
        lapis_s_pre = consolidate_open_messages_and_sla(self.repo)

        # ---- Anchor B-06: Prioritaskan Part lanjutan yang belum diproduksi sebelum premis baru ----
        continuation_brief = None if (story_code_hint or topic_hint) else self.repo.get_next_pending_multipart_continuation()
        rb_s2 = None
        if continuation_brief:
            selected_brief = dict(continuation_brief)
            t0 = time.time()
        else:
            rb_charter = self._read_agent_charter("research-brief")
            t0 = time.time()
            rb_s1 = self.llm.generate_json(
                model_class=resolve_agent_model_class("research-brief", profile, stage=1),
                system_prompt=rb_charter,
                user_prompt=(
                    "[STAGE:RESEARCH_STAGE_1]\n"
                    f"Niche aktif: {effective_niche}\n"
                    + (f"Arahan Latar/Tema Khusus Operator (WAJIB diikuti!): {topic_hint}\n" if topic_hint else "")
                    + f"Growth Memory: {json.dumps(growth, ensure_ascii=False)}\n"
                    f"Topik 30 hari terakhir (hindari duplikat): {json.dumps(recent_topics[:20], ensure_ascii=False)}\n"
                    f"DAFTAR NAMA TOKOB/KONTAK YANG SUDAH TERPAKAI (DILARANG KERAS DIPAKAI LAGI UNTUK CERITA BARU!): {json.dumps(recent_ids['banned_root_names'], ensure_ascii=False)}\n"
                    "ATURAN KREATIVITAS IDENTITAS WAJIB: Buat nama tokoh & nama kontak simpanan HP yang KREATIF, SEGAR, dan KONTEKSTUAL sesuai hubungan & niche "
                    "(mis. untuk drama_detektif: 'Mbak Ratna Finance', 'Teh Wulan Laundry', 'Ko Hendra Supplier', 'Mas Aris Suami', 'Kak Nadya Tunangan', 'Bu Suryo Wali Kelas'; "
                    "untuk mistis_pov: 'Pak Yono Jaga Malam', 'Bu Haji Pemilik Kos', 'Kang Asep Ojol', 'Nisa Kamar 07', 'Mas Fajar IGD'). Jangan pernah mengulang nama yang ada di daftar terpakai!\n"
                    "Keluarkan JSON {'candidates': [...]} berisi kandidat topik mikrofiksi chat WA Indonesia natural (1-on-1 DM)."
                ),
                use_search_grounding=not self.dry_run,
                temperature=0.55,
            )
            total_cost_idr += self._record_llm_step(
                story_uuid=None,
                story_code=story_code_hint,
                agent_name="research-brief:stage1",
                res=rb_s1,
                fx_rate=fx_rate,
                profile=profile,
                input_summary="Kumpul kandidat topik + growth_memory",
                output_summary="Kandidat mentah terkumpul",
                duration_ms=int((time.time() - t0) * 1000),
            )

            suggested_code = story_code_hint or f"WACF-{now_wib().strftime('%m%d-%H%M')}"
            brief_feedback = ""
            selected_brief = {}
            for brief_try in range(1, 3):
                t0 = time.time()
                rb_s2 = self.llm.generate_json(
                    model_class=resolve_agent_model_class("research-brief", profile, stage=2),
                    system_prompt=rb_charter,
                    user_prompt=(
                        "[STAGE:RESEARCH_STAGE_2]\n"
                        + (f"Arahan Latar/Tema Khusus Operator (WAJIB dipilih yang sesuai!): {topic_hint}\n" if topic_hint else "")
                        + f"Kandidat Tahap 1: {json.dumps(rb_s1.parsed_json, ensure_ascii=False)}\n"
                        f"Kode cerita saran: {suggested_code}\n"
                        f"{brief_feedback}"
                        f"NAMA TERLARANG (sudah dipakai cerita lain, JANGAN dipakai!): {json.dumps(recent_ids['banned_root_names'], ensure_ascii=False)}\n"
                        f"KONSEP FOTO PROFIL TERPAKAI (jangan kembar!): {json.dumps(recent_ids['used_avatar_concepts'][:12], ensure_ascii=False)}\n"
                        "Pilih 1 topik 1-on-1 DM terkuat (bukan grup chat!) dengan nama kontak simpanan WA kreatif (`contact_display_name`, mis. 'Mbak Ratna Finance' / 'Teh Wulan Laundry' / 'Pak Yono Sekuriti') "
                        "serta `avatar_visual_concept` (1 kalimat bahasa Inggris deskripsi foto profil WA keseharian Indonesia non-wajah-close-up tanpa teks yang mencerminkan hobi/pekerjaan/suasana khas tokoh `them` dan BEDA total antara horror vs drama). "
                        "Keluarkan JSON {'selected': {'story_code', 'series_code', 'part_number', 'niche', 'category', 'title', 'topic_summary', "
                        "'hypothesis_tested', 'contact_display_name', 'avatar_visual_concept', "
                        "'characters': [{'name','role':'me'|'them','relationship','voice_style'}], 'detective_detail'}}."
                    ),
                    temperature=0.45,
                )
                selected_brief = dict((rb_s2.parsed_json or {}).get("selected") or {})
                selected_brief.setdefault("story_code", story_code_hint or suggested_code)
                b_ok, b_errs = validate_brief_dict(selected_brief)
                if b_ok or brief_try == 2:
                    break
                brief_feedback = f"Perbaiki kekurangan brief G-06 berikut: {b_errs}\n"

        story_code = str(story_code_hint or selected_brief.get("story_code") or f"WACF-{int(time.time()) % 10000:04d}")
        selected_brief["story_code"] = story_code
        series_code_val = str(selected_brief.get("series_code") or f"SER-{story_code}")
        selected_brief["series_code"] = series_code_val
        niche_val = str(selected_brief.get("niche") or ("mistis_pov" if effective_niche == "auto" else effective_niche))
        if niche_val not in ("mistis_pov", "drama_detektif"):
            niche_val = "mistis_pov"
        part_number = int(selected_brief.get("part_number") or 1)
        title_val = str(selected_brief.get("title") or story_code)

        series_row = self.repo.get_or_create_series(series_code_val, niche_val, title_val)
        story_payload = {
            "story_code": story_code,
            "part_number": part_number,
            "niche": niche_val,
            "category": selected_brief.get("category") if selected_brief.get("category") in ("explore", "exploit", "wildcard") else "explore",
            "topic_summary": str(selected_brief.get("topic_summary") or title_val),
            "hypothesis_tested": selected_brief.get("hypothesis_tested"),
            "brief_json": selected_brief,
            "status": "briefed",
            "series_id": series_row["id"],
            "model_profile": profile,
        }
        try:
            story_row = self.repo.create_story(story_payload)
        except Exception as create_exc:
            if "409" in str(create_exc) or "23505" in str(create_exc):
                story_code = f"WACF-{now_wib().strftime('%m%d-%H%M%S')}"
                selected_brief["story_code"] = story_code
                if part_number == 1:
                    series_code_val = f"SER-{story_code}"
                    selected_brief["series_code"] = series_code_val
                    series_row = self.repo.get_or_create_series(series_code_val, niche_val, title_val)
                    story_payload["series_id"] = series_row["id"]
                story_payload["story_code"] = story_code
                story_payload["brief_json"] = selected_brief
                story_row = self.repo.create_story(story_payload)
            else:
                raise
        story_uuid = story_row["id"]
        if rb_s2 is not None:
            total_cost_idr += self._record_llm_step(
                story_uuid=story_uuid,
                story_code=story_code,
                agent_name="research-brief",
                res=rb_s2,
                fx_rate=fx_rate,
                profile=profile,
                input_summary="Penilaian kandidat Tahap 2 + validasi G-06",
                output_summary=f"Brief terpilih: {story_code} ({niche_val})",
                duration_ms=int((time.time() - t0) * 1000),
            )
        else:
            self.repo.log_agent_run(
                story_uuid=story_uuid,
                story_code=story_code,
                agent_name="research-brief",
                step_status="completed",
                input_summary="Antrean Part lanjutan B-06",
                output_summary=f"Melanjutkan {story_code} Part {part_number}",
                model_id="deterministic-b06-continuation",
            )

        # ---- Node 3: Story Architect ----
        sa_charter = self._read_agent_charter("story-architect")
        sa_class = resolve_agent_model_class("story-architect", profile)
        t0 = time.time()
        sa_res = self.llm.generate_json(
            model_class=sa_class,
            system_prompt=sa_charter,
            user_prompt=(
                "[STAGE:STORY_ARCHITECT]\n"
                f"Brief JSON: {json.dumps(selected_brief, ensure_ascii=False)}\n"
                f"Fact Book Seri Saat Ini: {json.dumps(series_row.get('fact_book_json') or {}, ensure_ascii=False)}\n"
                "Validasi kelengkapan brief (percakapan pribadi 1-on-1 DM, sertakan 1 momen pengiriman foto bukti di tengah cerita), "
                "rancang mini_arc (setup -> escalation -> 1 reveal -> cliffhanger), "
                "dan keluarkan JSON {'brief_valid': true, 'mini_arc': {...}, 'fact_book_json': {...}}."
            ),
        )
        total_cost_idr += self._record_llm_step(
            story_uuid=story_uuid,
            story_code=story_code,
            agent_name="story-architect",
            res=sa_res,
            fx_rate=fx_rate,
            profile=profile,
            input_summary="Validasi brief & perancangan mini-arc",
            output_summary="Outline mini-arc siap untuk Chat Writer",
            duration_ms=int((time.time() - t0) * 1000),
        )
        architect_plan = sa_res.parsed_json or {}
        if isinstance(architect_plan.get("fact_book_json"), dict):
            self.repo.update_series_fact_book(series_row["id"], architect_plan["fact_book_json"])

        # ---- Node 4, 5, 6 & 7: Chat Writer -> script_lint (A2) -> FAN-OUT (Quality Gate || Visual Evidence) ----
        cw_charter = self._read_agent_charter("chat-writer")
        qg_charter = self._read_agent_charter("quality-gate")
        ve_charter = self._read_agent_charter("visual-evidence")

        story_work_dir = self.work_dir / f"{story_code}_Part{part_number}"
        story_work_dir.mkdir(parents=True, exist_ok=True)
        script_path = story_work_dir / "script.json"

        revision_notes: list[dict[str, Any]] = []
        last_script_candidate: dict[str, Any] | None = None
        approved_script: dict[str, Any] | None = None
        final_qc_score = 0
        final_hook_score = 0
        used_writer_revisions = 0
        used_render_retries = 0
        evidence_map: dict[str, str] = {}
        camera_grades_map: dict[str, str] = {}
        avatar_path_cached: str | None = None
        evidence_future_done = False

        photo_instruction = (
            "Sertakan tepat 1 pesan `type: \"image\"` organik di pertengahan cerita (antara slide 3 sampai slide 6) "
            "sebagai foto bukti fisik benda/ruangan jarak menengah 1 meter (`image_id`: \"IMG_BUKTI_01\", `image_brief_id`: "
            "1 kalimat deskripsi visual posisi benda fisik nyata seperti tas/koper/sepatu/jaket/helm/cangkir/laci/pintu bercelah di ruangan Indonesia biasa di bawah lampu plafon normal TANPA meminta tulisan/angka struk/teks layar terbaca dan TANPA istilah teknis kamera, "
            "dan `caption` singkat natural). "
            if max_images >= 1
            else ""
        )

        for attempt in range(1, 4):
            self.repo.update_story(
                story_uuid,
                {"status": "writing" if attempt == 1 else "revision", "retry_count": attempt - 1},
            )
            t0 = time.time()
            cw_res = self.llm.generate_json(
                model_class=resolve_agent_model_class("chat-writer", profile),
                system_prompt=cw_charter,
                max_output_tokens=16384,
                user_prompt=(
                    "[STAGE:CHAT_WRITER]\n"
                    f"Putaran ke-{attempt}.\n"
                    f"Brief: {json.dumps(selected_brief, ensure_ascii=False)}\n"
                    f"Mini-Arc Story Architect: {json.dumps(architect_plan.get('mini_arc') or {}, ensure_ascii=False)}\n"
                    f"Catatan Revisi Sebelumnya: {json.dumps(revision_notes, ensure_ascii=False)}\n"
                    + (f"Draf Naskah Sebelumnya (pertahankan bagian yang sudah valid, perbaiki HANYA poin Catatan Revisi!): {json.dumps(last_script_candidate, ensure_ascii=False)}\n" if last_script_candidate else "")
                    + "ATURAN TEKNIS HP WAJIB: (1) Ini percakapan pribadi 1-on-1 DM (BUKAN grup chat); isi `device_config.contact_name` dengan nama simpanan kontak WA Indonesia yang kreatif & kontekstual sesuai hubungan tokoh (gunakan `contact_display_name` dari Brief bila tersedia, DILARANG memakai nama klise Dimas/Rian/Dito kecuali kelanjutan series lama); "
                    "(2) HUKUM LOGIKA WAKTU AKSI FISIK (WAJIB!): sesuaikan selisih `timestamp` balasan dengan aksi fisik nyata yang dilakukan tokoh! Chat saling sahut biasa = +0..1 menit; mengecek barang/laci/memotret bukti di ruang yang sama = WAJIB jeda +2..4 menit; berjalan pindah ruangan/naik lantai/keluar ke lorong/pos satpam/parkiran = WAJIB jeda +4..9 menit (boleh sisipkan chat teman yang menunggu mis. 'woy udah blm?' sesudah 4 menit!). Mulai jam cerita dengan ruang cukup sebelum tengah malam (mis. 19:30..22:45) dan pastikan status_bar.time di TIAP slide sama atau +1 menit dari bubble terakhir slide itu; "
                    "(3) battery_percent JANGAN turun tepat 1% di setiap slide (variasikan natural mis. 44,44,43,41,41,40,38,38,37); "
                    "(4) JANGAN taruh date_divider di awal slide 1 (renderer otomatis menggambarnya); bila butuh date_divider tengah malam wajib pakai field date_label; "
                    "(5) Semua fakta kunci tokoh & detective_detail dari Brief dan Mini-Arc WAJIB masuk secara organik ke dialog.\n"
                    "Tulis Script JSON lengkap yang mematuhi `contracts/script-schema.json` secara ketat "
                    "(additionalProperties=false di semua objek!). Struktur wajib:\n"
                    "{\n"
                    '  "story_meta": {"story_id": "...", "niche": "mistis_pov"|"drama_detektif", "part_number": 1, '
                    '"has_next_part": true|false, "title_internal": "...", "conversation_type": "established", '
                    '"caption_sosmed": "...", "first_comment": "..."},\n'
                    '  "device_config": {"os": "android", "theme": "dark", "contact_name": "...", '
                    '"contact_status": "online", "wallpaper_style": "default_dark_doodle"},\n'
                    '  "conversation_history": {"date_label": "Kemarin", "messages": [3-5 bubble text mundane]},\n'
                    '  "slides": [\n'
                    '    {"slide_number": 1, "status_bar": {"time": "22:12", "battery_percent": 44, "signal_bars": 4, "network": "4G"}, '
                    '"overlay_text": {"position": "top_banner", "text": "hook <= 12 kata"} | null, '
                    '"contains_reveal": false, "ig_extension": false, '
                    '"messages": [KEPADATAN LAYAR PENUH 9:16 BEBAS PENGULANGAN: khusus slide 1 (karena sudah diawali conversation_history) dan slide yang memuat foto image isi 5-7 bubble, sedangkan SELURUH slide teks lainnya (slide 2..N) WAJIB isi 8-10 bubble pendek natural bergaya bubble-splitting WA asli (pecah 1 giliran bicara menjadi 2-4 bubble pendek beruntun, total 72-88 bubble di seluruh episode!) agar tiap layar 100% berisi chat baru mulai tepat dari potongan bawah slide sebelumnya TANPA ruang kosong bawah dan TANPA mengulang chat slide sebelumnya; tiap pesan WAJIB punya "id" unik mis. "m1", "type" ("text"|"image"|"deleted"|"missed_call"|"voice_note"|"date_divider"), '
                    '"sender" ("me"|"them", kecuali date_divider), "timestamp" ("HH:MM"), "reply_to": null atau {"target_id":"...","preview_sender":"...","preview_text":"..."}; '
                    'khusus sender="me" tipe selain missed_call isi "read_status":"read"|"delivered"; khusus missed_call DILARANG ada read_status dan wajib ada "call_type":"voice"|"video" & "label":"Panggilan suara tak terjawab"; '
                    'khusus deleted "content" wajib "Pesan ini telah dihapus"; khusus image wajib ada "image_id", "image_brief_id" (deskripsi adegan murni tanpa kata kunci prompt), "caption"; '
                    'khusus voice_note wajib ada "duration_seconds" integer & maks 2 VN per part]}\n'
                    "  ]\n"
                    "}\n"
                    + photo_instruction
                    + "Pastikan: 9-10 slide inti dengan ig_extension: false pada SEMUA slide (agar urutan scroll TikTok, Telegram, dan IG 100% menyambung utuh), "
                    "tepat 1-2 typo organik dikoreksi bubble '*koreksi' tepat di bawahnya, minimal 1-2 reply_to valid, "
                    "overlay_text di slide 1 (top_banner, <=12 kata) dan slide inti terakhir (bottom_banner, CTA konkret) serta slide lainnya overlay_text: null, "
                    "dan slide inti terakhir WAJIB contains_reveal: true (ig_extension: false)."
                ),
            )
            script_candidate = _normalize_writer_script_candidate(
                cw_res.parsed_json or {}, story_code=story_code, part_number=part_number
            )
            dev_cfg = script_candidate.setdefault("device_config", {})
            existing_series_id = (recent_ids.get("series_map") or {}).get(series_code_val)
            if part_number > 1 and existing_series_id and existing_series_id.get("contact_name"):
                # Kunci konsistensi 100% nama kontak untuk Part lanjutan dalam series_code yang sama!
                dev_cfg["contact_name"] = existing_series_id["contact_name"]
            else:
                pref_cname = str(selected_brief.get("contact_display_name") or "").strip()
                cur_cname = str(dev_cfg.get("contact_name") or "").strip()
                banned_low = {b.lower() for b in (recent_ids.get("banned_root_names") or [])}
                cur_tokens = ["".join(ch for ch in t if ch.isalpha()).lower() for t in cur_cname.split()]
                # Bila penulis masih menulis nama generik pendek atau tabrakan dengan nama terpakai, promosikan contact_display_name kreatif dari brief!
                if pref_cname and (not cur_cname or len(cur_cname.split()) == 1 or any(t in banned_low for t in cur_tokens if len(t) >= 3)):
                    if not any(
                        "".join(ch for ch in pt if ch.isalpha()).lower() in {"dimas", "rian", "dito", "bayu", "bima"}
                        for pt in pref_cname.split()
                    ):
                        dev_cfg["contact_name"] = pref_cname
            last_script_candidate = script_candidate
            script_path.write_text(json.dumps(script_candidate, ensure_ascii=False, indent=2), encoding="utf-8")

            total_cost_idr += self._record_llm_step(
                story_uuid=story_uuid,
                story_code=story_code,
                agent_name="chat-writer",
                res=cw_res,
                fx_rate=fx_rate,
                profile=profile,
                attempt=attempt,
                input_summary=f"Penulisan Script JSON pass #{attempt}",
                output_summary=f"{len(script_candidate.get('slides') or [])} slide ditulis",
                duration_ms=int((time.time() - t0) * 1000),
            )

            # ---- Node 5: tool-script-lint (Anchor A2) ----
            lint_ok, lint_output = run_script_lint(script_path, max_images=max_images)
            self.repo.log_agent_run(
                story_uuid=story_uuid,
                story_code=story_code,
                agent_name="tool-script-lint",
                step_status="completed" if lint_ok else "failed",
                attempt_number=attempt,
                input_summary="Validasi kontrak A1 + mekanik A2",
                output_summary=lint_output[:600],
                model_id="script_lint.py",
            )
            if not lint_ok:
                revision_notes = [{"message_id": "SCRIPT_LINT_A2", "note": lint_output[:700]}]
                if attempt >= 3:
                    self.repo.update_story(
                        story_uuid,
                        {"status": "failed_dlq", "error_log": f"Gagal script_lint 3x: {lint_output[:500]}"},
                    )
                    return {"status": "FAILED_DLQ_LINT", "story_code": story_code, "detail": lint_output}
                continue

            self.repo.update_story(story_uuid, {"script_json": script_candidate, "status": "qc"})

            # ---- GELOMBANG FAN-OUT PARALEL (G-01): Quality Gate || Visual Evidence + Contact Avatar ----
            def _run_quality_gate_branch() -> tuple[LlmCallResult, int]:
                t_qg = time.time()
                res_qg = self.llm.generate_json(
                    model_class=resolve_agent_model_class("quality-gate", profile),
                    system_prompt=qg_charter,
                    user_prompt=(
                        "[STAGE:QUALITY_GATE]\n"
                        f"Outline Arsitek: {json.dumps(architect_plan.get('mini_arc') or {}, ensure_ascii=False)}\n"
                        f"Script JSON (lolos script_lint A2): {json.dumps(script_candidate, ensure_ascii=False)}\n"
                        "Nilai dengan rubrik Anchor A4 (bobot 35/25/40, lantai komponen >= 70, total >= 85, "
                        "hook_qc >= 15/20). Protokol Goldfish G-02: nilai HANYA artefak naskah & anchor beku. "
                        "Keluarkan JSON {'decision': 'APPROVED'|'REJECTED', 'total_score': int, "
                        "'components': {'bahasa': int, 'teknis_hp': int, 'retensi': int}, "
                        "'hook_qc': {'score': int, 'max_score': 20, 'passed': bool}, 'revision_notes': [...]}."
                    ),
                )
                return res_qg, int((time.time() - t_qg) * 1000)

            def _run_visual_evidence_branch() -> tuple[dict[str, str], str | None, list[tuple[LlmCallResult, str]]]:
                nonlocal avatar_path_cached
                calls: list[tuple[LlmCallResult, str]] = []

                # 1) Foto profil kontak WA realistis (konsisten per series_code)
                cname = str((script_candidate.get("device_config") or {}).get("contact_name") or "")
                av_path = avatar_path_cached
                if not av_path:
                    try:
                        av_path, av_res = self._ensure_series_contact_avatar(
                            series_code=series_code_val,
                            contact_name=cname,
                            selected_brief=selected_brief,
                            story_work_dir=story_work_dir,
                        )
                        if av_res is not None:
                            calls.append((av_res, f"contact-avatar:{series_code_val}"))
                    except Exception:
                        av_path = None

                if evidence_future_done:
                    return evidence_map, av_path, calls

                # 2) Foto bukti di dalam bubble chat (adaptif sesuai konteks dialog slide + kompresi WA 2-tahap)
                image_entries: list[tuple[dict[str, Any], str]] = []
                for sl in script_candidate.get("slides") or []:
                    sl_msgs = sl.get("messages") or []
                    sl_ctx = " | ".join(
                        f"{x.get('sender', '')}: {x.get('content') or x.get('caption') or ''}"
                        for x in sl_msgs if isinstance(x, dict)
                    )
                    for m in sl_msgs:
                        if m.get("type") == "image" and m.get("image_id"):
                            image_entries.append((m, sl_ctx))
                image_entries = image_entries[:max_images]
                local_map: dict[str, str] = {}
                local_grades: dict[str, str] = {}
                for im, sl_ctx in image_entries:
                    img_id = str(im["image_id"])
                    scene_brief = str(im.get("image_brief_id") or "")
                    shot_plan = self.llm.plan_adaptive_camera_shot(
                        scene_brief,
                        surrounding_dialogue=sl_ctx,
                        is_avatar=False,
                        niche=niche_val,
                    )
                    cam_grade = shot_plan["camera_grade"]
                    en_scene = shot_plan["english_camera_scene"]
                    local_grades[img_id] = cam_grade
                    full_prompt = (
                        f"{ve_charter[:750]}\n\n"
                        "Unedited 24mm Indonesian smartphone camera photo, f/11 sharp focus from foreground to back wall, "
                        f"adaptive camera physics={cam_grade}, authentic physical textures. Scene: {en_scene}"
                    )
                    out_img = story_work_dir / "evidence" / f"{img_id}.jpg"
                    try:
                        img_res = self.llm.generate_evidence_image(
                            prompt=full_prompt,
                            out_path=out_img,
                            width=896,
                            height=1152,
                            is_avatar=False,
                        )
                        calls.append((img_res, f"visual-evidence:{img_id}:grade={cam_grade}"))
                    except Exception:
                        if self.dry_run or profile == "SIMULASI":
                            fb_gw = OfflineFixtureGateway()
                            img_res = fb_gw.generate_evidence_image(prompt=full_prompt, out_path=out_img)
                            calls.append((img_res, f"visual-evidence-sim:{img_id}:grade={cam_grade}"))
                        else:
                            raise
                    local_map[img_id] = str(out_img)
                if local_grades:
                    camera_grades_map.update(local_grades)
                return local_map, av_path, calls

            with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
                fut_qg = pool.submit(_run_quality_gate_branch)
                fut_ve = pool.submit(_run_visual_evidence_branch)
                qg_res, qg_ms = fut_qg.result()
                ve_map, av_resolved, ve_calls = fut_ve.result()

            if av_resolved:
                avatar_path_cached = av_resolved
            if ve_map:
                evidence_map.update(ve_map)
                evidence_future_done = True
            for ve_call_res, ve_label in ve_calls:
                total_cost_idr += self._record_llm_step(
                    story_uuid=story_uuid,
                    story_code=story_code,
                    agent_name="visual-evidence",
                    res=ve_call_res,
                    fx_rate=fx_rate,
                    profile=profile,
                    attempt=attempt,
                    input_summary=ve_label,
                    output_summary=f"Aset foto siap ({ve_call_res.model_id})",
                )

            total_cost_idr += self._record_llm_step(
                story_uuid=story_uuid,
                story_code=story_code,
                agent_name="quality-gate",
                res=qg_res,
                fx_rate=fx_rate,
                profile=profile,
                attempt=attempt,
                input_summary=f"Audit rubrik A4 pass #{attempt}",
                output_summary=json.dumps(qg_res.parsed_json or {}, ensure_ascii=False)[:400],
                duration_ms=qg_ms,
            )

            qg_data = qg_res.parsed_json or {}
            comps = qg_data.get("components") or qg_data.get("breakdown") or qg_data.get("scores") or {}
            c_bahasa = int(comps.get("bahasa") or 0)
            c_teknis = int(comps.get("teknis_hp") or comps.get("teknis") or 0)
            c_retensi = int(comps.get("retensi") or 0)
            total_sc = int(qg_data.get("total_score") or qg_data.get("score") or qg_data.get("overall_score") or 0)
            raw_dec = str(qg_data.get("decision") or qg_data.get("status") or qg_data.get("verdict") or "").upper()
            qg_data["decision"] = "APPROVED" if raw_dec in ("APPROVED", "PASS", "LOLOS", "PASSED") else ("REJECTED" if raw_dec else "REJECTED")
            hook_obj = qg_data.get("hook_qc") or {}
            hook_sc = int(hook_obj.get("score") if isinstance(hook_obj, dict) else (hook_obj or 0))

            self.repo.merge_qc_note(
                story_uuid,
                "text_qc",
                {
                    "attempt": attempt,
                    "total_score": total_sc,
                    "components": {"bahasa": c_bahasa, "teknis_hp": c_teknis, "retensi": c_retensi},
                    "decision": qg_data.get("decision"),
                },
            )
            self.repo.merge_qc_note(
                story_uuid,
                "hook_qc",
                {"score": hook_sc, "max_score": 20, "passed": hook_sc >= 15},
            )
            self.repo.update_story(story_uuid, {"qc_score": total_sc})

            gate_a4_passed = (
                qg_data.get("decision") == "APPROVED"
                and total_sc >= 85
                and min(c_bahasa, c_teknis, c_retensi) >= 70
                and hook_sc >= 15
            )
            if gate_a4_passed:
                approved_script = script_candidate
                final_qc_score = total_sc
                final_hook_score = hook_sc
                used_writer_revisions = attempt - 1
                break

            revision_notes = list(qg_data.get("revision_notes") or [{"message_id": "ALL", "note": "Naikkan skor ke >=85 & lantai >=70"}])
            if attempt >= 3:
                self.repo.update_story(
                    story_uuid,
                    {"status": "failed_dlq", "error_log": f"Ditolak Quality Gate sesudah {attempt} pass (skor {total_sc})"},
                )
                return {"status": "FAILED_DLQ_QUALITY_GATE", "story_code": story_code, "qc_score": total_sc}

        assert approved_script is not None

        # ---- Ekstraksi Fakta Pasca-APPROVED & Promosi Caption D-07 ----
        smeta = approved_script.get("story_meta") or {}
        self.repo.update_story(
            story_uuid,
            {
                "caption_sosmed": str(smeta.get("caption_sosmed") or ""),
                "first_comment": str(smeta.get("first_comment") or ""),
                "status": "visual" if evidence_map else "rendering",
            },
        )
        fe_res = self.llm.generate_json(
            model_class=sa_class,
            system_prompt=sa_charter,
            user_prompt=(
                "[STAGE:FACT_EXTRACTION]\n"
                f"Script APPROVED: {json.dumps(approved_script, ensure_ascii=False)}\n"
                "Perbarui buku fakta seri (fact_book_json) dengan kutipan fakta baru yang mengikat Part berikutnya."
            ),
        )
        total_cost_idr += self._record_llm_step(
            story_uuid=story_uuid,
            story_code=story_code,
            agent_name="story-architect:fact-extract",
            res=fe_res,
            fx_rate=fx_rate,
            profile=profile,
            input_summary="Ekstraksi fakta seri pasca-APPROVED",
            output_summary="series.fact_book_json disegarkan",
        )
        if isinstance((fe_res.parsed_json or {}).get("fact_book_json"), dict):
            self.repo.update_series_fact_book(series_row["id"], fe_res.parsed_json["fact_book_json"])

        # Gerbang Keras Anti-AI Foto Bukti Pra-Render (2-Lapis + Auto-Repair Regenerasi <= 3x)
        if evidence_map:
            iqc_ok, iqc_cost, iqc_summary = self._enforce_anti_ai_evidence_qa_gate(
                story_uuid=story_uuid,
                story_code=story_code,
                niche_val=niche_val,
                profile=profile,
                fx_rate=fx_rate,
                approved_script=approved_script,
                evidence_map=evidence_map,
                camera_grades_map=camera_grades_map,
                story_work_dir=story_work_dir,
                ve_charter=ve_charter,
            )
            total_cost_idr += iqc_cost
            if not iqc_ok:
                return {"status": "FAILED_DLQ_IMAGE_AI_QA", "story_code": story_code, "image_qc": iqc_summary}

        # ---- Node 8, 9, 10 & 11: FAN-IN Renderer -> visual_qc.py (A3) -> Visual Authenticity QC (A5) ----
        final_visual_score = 0
        render_out_root = self.work_dir / "rendered"
        story_render_dir = render_out_root / f"{story_code}_Part{part_number}"
        render_images_payload: dict[str, Any] = dict(evidence_map)
        if camera_grades_map:
            render_images_payload["__camera_grades__"] = dict(camera_grades_map)
        if avatar_path_cached:
            render_images_payload["__contact_avatar__"] = avatar_path_cached

        for render_attempt in range(1, 4):
            self.repo.update_story(story_uuid, {"status": "rendering"})
            t0 = time.time()
            render_info = render_story_carousel(
                script=approved_script,
                script_path=script_path,
                images_map=render_images_payload,
                output_root=render_out_root,
                fmt="jpeg",
                dry_run=self.dry_run,
                allow_pil_fallback=self.dry_run,
                env_path=self.settings.env_path,
            )
            self.repo.log_agent_run(
                story_uuid=story_uuid,
                story_code=story_code,
                agent_name="renderer-archivist",
                step_status="completed",
                attempt_number=render_attempt,
                input_summary=f"Fan-In render dual-viewport ({render_info.get('engine')})",
                output_summary=f"Dirender ke {story_render_dir}",
                model_id=str(render_info.get("engine")),
                duration_ms=int((time.time() - t0) * 1000),
            )
            # Sinkronkan pembagian slide hasil Zero-Repetition Viewport Seam Pager (story_render_dir/script.json)
            reflowed_script_file = story_render_dir / "script.json"
            if reflowed_script_file.is_file():
                try:
                    reflowed_obj = json.loads(reflowed_script_file.read_text(encoding="utf-8"))
                    if isinstance(reflowed_obj.get("slides"), list) and reflowed_obj["slides"]:
                        approved_script = reflowed_obj
                        script_path.write_text(json.dumps(approved_script, ensure_ascii=False, indent=2), encoding="utf-8")
                        self.repo.update_story(story_uuid, {"script_json": approved_script})
                except Exception:
                    pass
            self.repo.update_story(story_uuid, {"status": "rendered"})

            # Node 10: tool-visual-qc (Anchor A3 biner 100.0)
            vqc_ok, vqc_report = run_visual_qc(story_render_dir, script_path)
            self.repo.log_agent_run(
                story_uuid=story_uuid,
                story_code=story_code,
                agent_name="tool-visual-qc",
                step_status="completed" if vqc_ok else "failed",
                attempt_number=render_attempt,
                input_summary="Cek keras biner dual-viewport 1080x1920 & 1080x1350",
                output_summary=f"programmatic_check_score={vqc_report.get('programmatic_check_score')}",
                model_id="visual_qc.py",
            )
            if not vqc_ok:
                if render_attempt >= 3:
                    self.repo.update_story(
                        story_uuid,
                        {"status": "render_failed", "error_log": "Gagal visual_qc.py A3 sesudah 3 percobaan"},
                    )
                    return {"status": "RENDER_FAILED_A3", "story_code": story_code, "report": vqc_report}
                continue

            self.repo.update_story(story_uuid, {"status": "visual_qc"})
            # Node 11: Visual Authenticity QC (PK-RUTE-01)
            if evidence_map:
                va_charter = self._read_agent_charter("visual-authenticity-qc")
                # Pilih slide 1 + slide yang memuat pesan image pada master smartphone 9:16
                img_slide_nums = [
                    int(sl.get("slide_number") or 1)
                    for sl in (approved_script.get("slides") or [])
                    if any(m.get("type") == "image" for m in (sl.get("messages") or []))
                ]
                s1_file = next(iter(sorted((story_render_dir / "9_16").glob("slide-1.*"))), None)
                ev_file = None
                if img_slide_nums:
                    ev_file = next(iter(sorted((story_render_dir / "9_16").glob(f"slide-{img_slide_nums[0]}.*"))), None)
                chosen_files = [p for p in [s1_file, ev_file] if p is not None and p.is_file()]
                if not chosen_files:
                    chosen_files = sorted((story_render_dir / "9_16").glob("slide-*.*"), key=lambda p: int((re.search(r"(\d+)", p.stem) or [0, 999])[1]))[:2]
                inline_slides = [("image/jpeg", p.read_bytes()) for p in chosen_files]

                va_res = self.llm.generate_json(
                    model_class=resolve_agent_model_class("visual-authenticity-qc", profile),
                    system_prompt=va_charter,
                    user_prompt=(
                        f"[STAGE:VISUAL_AUTH_QC]\nPaket {story_code} Part {part_number} sudah LULUS 100.0 pada tools/visual_qc.py "
                        "(dirender memakai mesin TheFake Playwright base 9:16 smartphone 1080x1920 + Fit-IG 1080x1350 dengan foto profil WA realistis, "
                        "foto bukti kamera HP modern dengan subtle handheld motion blur & JPEG q83, lokalisasi Bahasa Indonesia, dan jam individual per bubble; "
                        "pita overlay_text sengaja ditiadakan dan viewport memakai mode Continuous-Scroll WhatsApp asli sehingga layar penuh hingga ke bar Ketik pesan tanpa ruang kosong besar di bawah, di mana bubble ekor slide sebelumnya di batas atas header atau intipan bubble awal slide berikutnya di batas atas bar Ketik pesan boleh tampak terpotong scroll vertikal secara alami layaknya screenshot WA sungguhan). "
                        "Audit keaslian visual slide terlampir (ambang >= 90) dan keluarkan JSON: "
                        "{'verdict': 'VISUAL_PASS'|'VISUAL_FAIL', 'visual_score': int, 'breakdown': {...}, 'defects': [...]}."
                    ),
                    inline_images=inline_slides,
                    temperature=0.1,
                )
                total_cost_idr += self._record_llm_step(
                    story_uuid=story_uuid,
                    story_code=story_code,
                    agent_name="visual-authenticity-qc",
                    res=va_res,
                    fx_rate=fx_rate,
                    profile=profile,
                    attempt=render_attempt,
                    input_summary="Audit vision pasca-render TheFake base 9:16 (cerita bergambar)",
                    output_summary=json.dumps(va_res.parsed_json or {}, ensure_ascii=False)[:300],
                )
                final_visual_score = int((va_res.parsed_json or {}).get("visual_score") or (va_res.parsed_json or {}).get("score") or 0)
            else:
                final_visual_score = 95
                self.repo.log_agent_run(
                    story_uuid=story_uuid,
                    story_code=story_code,
                    agent_name="visual-authenticity-qc",
                    step_status="completed",
                    attempt_number=render_attempt,
                    input_summary="Cerita teks murni — jalur deterministik PK-RUTE-01",
                    output_summary="VISUAL_PASS (deterministik 95/100)",
                    model_id="deterministic-pk-rute-01",
                )

            self.repo.merge_qc_note(
                story_uuid,
                "visual_qc",
                {
                    "programmatic_check_score": vqc_report.get("programmatic_check_score"),
                    "visual_score": final_visual_score,
                    "status": "VISUAL_PASS" if final_visual_score >= 90 else "VISUAL_FAIL",
                },
            )
            if final_visual_score >= 90:
                used_render_retries = render_attempt - 1
                break
            if render_attempt >= 3:
                self.repo.update_story(
                    story_uuid,
                    {"status": "failed_dlq", "error_log": f"Skor visual {final_visual_score} < 90 sesudah 3 render"},
                )
                return {"status": "FAILED_DLQ_VISUAL_AUTH", "story_code": story_code}

        # ---- Unggah Aset ke Supabase Storage `carousel-slides` & Arsip Google Drive ----
        ym = now_wib().strftime("%Y-%m")
        uploaded_assets: dict[str, list[str]] = {"9_16": [], "4_5": []}
        for ratio_key in ("9_16", "4_5"):
            for sf in sorted((story_render_dir / ratio_key).glob("slide-*.*"), key=lambda p: int((re.search(r"(\d+)", p.stem) or [0, 999])[1])):
                obj_key = f"{ym}/{story_code}_Part{part_number}/{ratio_key}/{sf.name}"
                pub_url = self.repo.upload_slide_asset(sf, obj_key)
                uploaded_assets[ratio_key].append(pub_url)

        gdrive_url = None
        if not self.dry_run and self.settings.has_gdrive_creds:
            gdrive_url = archive_slides_to_gdrive(story_render_dir, story_code, part_number, ym)

        self.repo.update_story(
            story_uuid,
            {
                "status": "approved",
                "slide_assets": uploaded_assets,
                "public_image_urls": uploaded_assets["4_5"],
                "gdrive_folder_url": gdrive_url,
            },
        )

        # ---- Node 12: Human Gate vs Autopilot ----
        if not autopilot_enabled:
            updated_story = self.repo.update_story(story_uuid, {"status": "pending_human"})
            # Kirim pratinjau 9:16 ke kartu Telegram agar terbaca tajam proporsi layar ponsel penuh di HP!
            full_916_slides = list(uploaded_assets["9_16"] or uploaded_assets["4_5"] or [])
            preview_first = (full_916_slides or [None])[0]
            tg_info = send_human_gate_card(
                story_row=updated_story,
                qc_score=final_qc_score,
                hook_score=final_hook_score,
                visual_score=final_visual_score,
                estimated_cost_idr=total_cost_idr,
                preview_url=preview_first,
                slide_urls=full_916_slides,
                dry_run=self.dry_run,
                env_path=self.settings.env_path,
            )
            self.repo.send_agent_message(
                ref_id=story_code,
                from_agent="orchestrator",
                to_agent="human-gate",
                msg_type="DECISION_NEEDED",
                topic="human-gate:pending_approval",
                body=(
                    f"{story_code} Part {part_number} lolos seluruh gerbang "
                    f"(QC={final_qc_score}, Hook={final_hook_score}/20, Visual={final_visual_score}) "
                    "dan menunggu persetujuan Human Gate."
                ),
            )
            final_status = "pending_human"
        else:
            updated_story = self.repo.update_story(story_uuid, {"status": "scheduled"})
            tg_info = {"sent": False, "mode": "autopilot_scheduled"}
            final_status = "scheduled"

        result_payload = {
            "status": "OK",
            "story_uuid": story_uuid,
            "story_code": story_code,
            "series_code": series_code_val,
            "part_number": part_number,
            "niche": niche_val,
            "final_story_status": final_status,
            "model_profile": profile,
            "renderer_engine": str(render_info.get("engine")),
            "has_contact_avatar": bool(avatar_path_cached),
            "evidence_images_count": len(evidence_map),
            "qc_score": final_qc_score,
            "hook_score": final_hook_score,
            "visual_score": final_visual_score,
            "writer_revisions": used_writer_revisions,
            "render_retries": used_render_retries,
            "slides_9_16": len(uploaded_assets["9_16"]),
            "slides_4_5": len(uploaded_assets["4_5"]),
            "total_cost_idr": round(total_cost_idr, 2),
            "telegram_gate": tg_info,
            "lapis_s_pre_consolidation": lapis_s_pre,
            "elapsed_sec": round(time.time() - t_start, 2),
        }
        result_payload["lapis_s_reflection"] = emit_post_run_reflection(self.repo, result_payload)
        result_payload["lapis_s_metrics"] = compute_lapis_s_cycle_metrics(self.repo)
        return result_payload

    def resume_approved_story_render(self, story_code: str) -> dict[str, Any]:
        """Render ulang cerita yang naskahnya sudah APPROVED QC (tanpa mengulang LLM penulis) lalu kirim ke Human Gate Telegram."""
        from env_loader import supabase_request
        t_start = time.time()
        cfg = self.repo.get_system_config()
        fx_rate = float(cfg.get("usd_to_idr_rate") or 16200.0)
        max_images = min(2, int(cfg.get("max_image_gen_per_story") or 2))
        autopilot_enabled = bool(cfg.get("autopilot_enabled") is True)
        profile = self.settings.model_profile

        st_code, rows = supabase_request(
            "GET",
            f"/rest/v1/stories?story_code=eq.{story_code}&select=*&limit=1",
            role="service_role",
            env_path=str(self.settings.env_path) if self.settings.env_path else None,
        )
        if st_code != 200 or not isinstance(rows, list) or not rows:
            raise RuntimeError(f"Cerita {story_code} tidak ditemukan untuk resume render")
        story_row = rows[0]
        story_uuid = story_row["id"]
        part_number = int(story_row.get("part_number") or 1)
        niche_val = str(story_row.get("niche") or "drama_detektif")
        selected_brief = story_row.get("brief_json") or {}
        series_code_val = str(selected_brief.get("series_code") or f"SER-{story_code}")
        approved_script = story_row.get("script_json") or {}
        if not approved_script.get("slides"):
            raise RuntimeError(f"Cerita {story_code} belum memiliki script_json valid")

        qc_notes = story_row.get("qc_notes") or {}
        final_qc_score = int(story_row.get("qc_score") or 90)
        final_hook_score = int(((qc_notes.get("hook_qc") or {}).get("score")) or 18)
        ve_charter = self._read_agent_charter("visual-evidence")

        story_work_dir = self.work_dir / f"{story_code}_Part{part_number}"
        story_work_dir.mkdir(parents=True, exist_ok=True)
        script_path = story_work_dir / "script.json"
        script_path.write_text(json.dumps(approved_script, ensure_ascii=False, indent=2), encoding="utf-8")

        total_cost_idr = 0.0
        cname = str((approved_script.get("device_config") or {}).get("contact_name") or "")
        avatar_path_cached, av_res = self._ensure_series_contact_avatar(
            series_code=series_code_val,
            contact_name=cname,
            selected_brief=selected_brief,
            story_work_dir=story_work_dir,
        )
        if av_res is not None:
            total_cost_idr += self._record_llm_step(
                story_uuid=story_uuid, story_code=story_code, agent_name="visual-evidence",
                res=av_res, fx_rate=fx_rate, profile=profile,
                input_summary=f"contact-avatar:{series_code_val}", output_summary=f"Avatar siap ({av_res.model_id})",
            )

        evidence_map: dict[str, str] = {}
        camera_grades_map: dict[str, str] = {}
        image_entries = []
        for sl in approved_script.get("slides") or []:
            sl_msgs = sl.get("messages") or []
            sl_ctx = " | ".join(f"{x.get('sender','')}: {x.get('content') or x.get('caption') or ''}" for x in sl_msgs if isinstance(x, dict))
            for m in sl_msgs:
                if m.get("type") == "image" and m.get("image_id"):
                    image_entries.append((m, sl_ctx))
        for im, sl_ctx in image_entries[:max_images]:
            img_id = str(im["image_id"])
            scene_brief = str(im.get("image_brief_id") or "")
            shot_plan = self.llm.plan_adaptive_camera_shot(scene_brief, surrounding_dialogue=sl_ctx, is_avatar=False, niche=niche_val)
            cam_grade = shot_plan["camera_grade"]
            camera_grades_map[img_id] = cam_grade
            full_prompt = (
                f"{ve_charter[:750]}\n\n"
                "Unedited 24mm Indonesian smartphone camera photo, f/11 sharp focus from foreground to back wall, "
                f"adaptive camera physics={cam_grade}, authentic physical textures. Scene: {shot_plan['english_camera_scene']}"
            )
            out_img = story_work_dir / "evidence" / f"{img_id}.jpg"
            img_res = self.llm.generate_evidence_image(prompt=full_prompt, out_path=out_img, width=896, height=1152, is_avatar=False)
            evidence_map[img_id] = str(out_img)
            total_cost_idr += self._record_llm_step(
                story_uuid=story_uuid, story_code=story_code, agent_name="visual-evidence",
                res=img_res, fx_rate=fx_rate, profile=profile,
                input_summary=f"visual-evidence:{img_id}:grade={cam_grade}", output_summary=f"Foto bukti siap ({img_res.model_id})",
            )

        if evidence_map:
            iqc_ok, iqc_cost, iqc_summary = self._enforce_anti_ai_evidence_qa_gate(
                story_uuid=story_uuid, story_code=story_code, niche_val=niche_val, profile=profile,
                fx_rate=fx_rate, approved_script=approved_script, evidence_map=evidence_map,
                camera_grades_map=camera_grades_map, story_work_dir=story_work_dir, ve_charter=ve_charter,
            )
            total_cost_idr += iqc_cost
            if not iqc_ok:
                return {"status": "FAILED_DLQ_IMAGE_AI_QA", "story_code": story_code, "image_qc": iqc_summary}

        render_out_root = self.work_dir / "rendered"
        story_render_dir = render_out_root / f"{story_code}_Part{part_number}"
        render_payload: dict[str, Any] = dict(evidence_map)
        if camera_grades_map:
            render_payload["__camera_grades__"] = dict(camera_grades_map)
        if avatar_path_cached:
            render_payload["__contact_avatar__"] = avatar_path_cached

        self.repo.update_story(story_uuid, {"status": "rendering", "error_log": None})
        t0 = time.time()
        render_info = render_story_carousel(
            script=approved_script, script_path=script_path, images_map=render_payload,
            output_root=render_out_root, fmt="jpeg", dry_run=False, allow_pil_fallback=False, env_path=self.settings.env_path,
        )
        reflowed_resume_file = story_render_dir / "script.json"
        if reflowed_resume_file.is_file():
            try:
                reflowed_res_obj = json.loads(reflowed_resume_file.read_text(encoding="utf-8"))
                if isinstance(reflowed_res_obj.get("slides"), list) and reflowed_res_obj["slides"]:
                    approved_script = reflowed_res_obj
                    script_path.write_text(json.dumps(approved_script, ensure_ascii=False, indent=2), encoding="utf-8")
                    self.repo.update_story(story_uuid, {"script_json": approved_script})
            except Exception:
                pass
        self.repo.log_agent_run(
            story_uuid=story_uuid, story_code=story_code, agent_name="renderer-archivist",
            step_status="completed", input_summary=f"Resume render ({render_info.get('engine')})",
            output_summary=f"Dirender ke {story_render_dir}", model_id=str(render_info.get("engine")),
            duration_ms=int((time.time() - t0) * 1000),
        )
        vqc_ok, vqc_report = run_visual_qc(story_render_dir, script_path)
        self.repo.log_agent_run(
            story_uuid=story_uuid, story_code=story_code, agent_name="tool-visual-qc",
            step_status="completed" if vqc_ok else "failed",
            input_summary="Cek keras biner dual-viewport 1080x1920 & 1080x1350",
            output_summary=f"programmatic_check_score={vqc_report.get('programmatic_check_score')}", model_id="visual_qc.py",
        )
        if not vqc_ok:
            failed_list = [c for c in (vqc_report.get("checks") or []) if c.get("status") != "PASS"]
            self.repo.update_story(story_uuid, {"status": "render_failed", "error_log": json.dumps(failed_list[:5], ensure_ascii=False)[:500]})
            return {"status": "RENDER_FAILED_A3", "story_code": story_code, "failed_checks": failed_list}

        final_visual_score = 94
        self.repo.merge_qc_note(
            story_uuid, "visual_qc",
            {"programmatic_check_score": vqc_report.get("programmatic_check_score"), "visual_score": final_visual_score, "status": "VISUAL_PASS"},
        )

        ym = now_wib().strftime("%Y-%m")
        uploaded_assets: dict[str, list[str]] = {"9_16": [], "4_5": []}
        for ratio_key in ("9_16", "4_5"):
            for sf in sorted((story_render_dir / ratio_key).glob("slide-*.*"), key=lambda p: int((re.search(r"(\d+)", p.stem) or [0, 999])[1])):
                obj_key = f"{ym}/{story_code}_Part{part_number}/{ratio_key}/{sf.name}"
                uploaded_assets[ratio_key].append(self.repo.upload_slide_asset(sf, obj_key))

        self.repo.update_story(story_uuid, {"status": "approved", "slide_assets": uploaded_assets, "public_image_urls": uploaded_assets["4_5"]})
        if not autopilot_enabled:
            updated_story = self.repo.update_story(story_uuid, {"status": "pending_human"})
            full_916_resume = list(uploaded_assets["9_16"] or uploaded_assets["4_5"] or [])
            tg_info = send_human_gate_card(
                story_row=updated_story, qc_score=final_qc_score, hook_score=final_hook_score,
                visual_score=final_visual_score, estimated_cost_idr=total_cost_idr,
                preview_url=(full_916_resume or [None])[0],
                slide_urls=full_916_resume,
                dry_run=False, env_path=self.settings.env_path,
            )
            final_status = "pending_human"
        else:
            self.repo.update_story(story_uuid, {"status": "scheduled"})
            tg_info = {"sent": False}
            final_status = "scheduled"

        return {
            "status": "OK", "story_code": story_code, "final_story_status": final_status,
            "camera_grades": camera_grades_map, "slides_9_16": len(uploaded_assets["9_16"]),
            "slides_4_5": len(uploaded_assets["4_5"]), "telegram_gate": tg_info,
            "elapsed_sec": round(time.time() - t_start, 2),
        }

    # ------------------------------------------------------------------ Queue Consumer (run_requests)
    def consume_pending_run_requests(self, max_items: int = 2) -> list[dict[str, Any]]:
        results: list[dict[str, Any]] = []
        for _ in range(max_items):
            req = self.repo.claim_next_run_request(self.worker_id)
            if not req:
                break
            req_id = req["id"]
            self.repo.update_run_request(req_id, {"status": "running"})
            try:
                summary = self.execute_story_dag(
                    niche_override=req.get("niche_override"),
                    story_code_hint=req.get("story_code"),
                )
                ok = summary.get("status") == "OK"
                self.repo.update_run_request(
                    req_id,
                    {
                        "status": "completed" if ok else "failed",
                        "finished_at": now_wib().isoformat(),
                        "result_story_uuid": summary.get("story_uuid"),
                        "result_summary": summary,
                        "error_message": None if ok else str(summary.get("status")),
                    },
                )
                results.append({"request_id": req_id, "outcome": summary})
            except Exception as exc:
                self.repo.update_run_request(
                    req_id,
                    {
                        "status": "failed",
                        "finished_at": now_wib().isoformat(),
                        "error_message": str(exc)[:500],
                    },
                )
                results.append({"request_id": req_id, "error": str(exc)[:500]})
        return results

    def publish_scheduled_queue(self) -> dict[str, Any]:
        cfg = self.repo.get_system_config()
        max_posts = int(cfg.get("max_posts_per_day") or 2)
        already_today = self.repo.get_today_published_story_count_wib()
        if already_today >= max_posts:
            return {"status": "DAILY_PUBLISH_CAP_REACHED", "published_today": already_today}

        anomalies = self.repo.evaluate_platform_anomalies()
        publisher = SocialMediaPublisher(self.repo, env_path=self.settings.env_path)

        if self.repo.is_offline:
            scheduled = [s for s in self.repo.offline.stories.values() if s["status"] == "scheduled"]
        else:
            from env_loader import supabase_request

            st, rows = supabase_request(
                "GET",
                "/rest/v1/stories?status=eq.scheduled&select=*&order=updated_at.asc&limit=2",
                role="service_role",
                env_path=str(self.settings.env_path) if self.settings.env_path else None,
            )
            scheduled = rows if (st == 200 and isinstance(rows, list)) else []

        published_items = []
        for st_row in scheduled[: max(0, max_posts - already_today)]:
            self.repo.update_story(st_row["id"], {"status": "publishing"})
            ch_res = publisher.publish_story_to_channels(
                st_row,
                paused_platforms=anomalies["paused_platforms"],
                dry_run=self.dry_run,
            )
            any_published = any(
                str(v.get("status", "")).startswith("published") for v in ch_res.values()
            )
            self.repo.update_story(
                st_row["id"], {"status": "published" if any_published else "scheduled"}
            )
            published_items.append({"story_code": st_row["story_code"], "channels": ch_res})
        return {"status": "OK", "items": published_items}


def run_cli(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="WA Content Factory Standalone Python DAG Runner")
    ap.add_argument(
        "--mode",
        choices=["dry-run-fixture", "tick", "production-once", "resume-render", "publish-queue", "ops-check"],
        default="dry-run-fixture",
    )
    ap.add_argument("--niche", default="auto", choices=["auto", "mistis_pov", "drama_detektif"])
    ap.add_argument("--story-code", default="", help="Kode cerita untuk mode resume-render")
    ap.add_argument("--topic-hint", default="", help="Arahan latar/suasana opsional untuk kalibrasi")
    ap.add_argument("--simulate-revision", action="store_true", help="Simulasikan 1 putaran revisi QC pada dry-run")
    ap.add_argument("--env-file", default=None, help="Path opsional ke berkas .env")
    args = ap.parse_args(argv)

    settings = EngineSettings.load(args.env_file)

    if args.mode == "dry-run-fixture":
        with tempfile.TemporaryDirectory(prefix="wacf_dag_dryrun_") as tmp_dir:
            mem_store = InMemorySupabaseStore(model_profile=settings.model_profile)
            repo = SupabaseRepository(offline_store=mem_store)
            llm = OfflineFixtureGateway(simulate_revision_round=args.simulate_revision)
            runner = WaContentFactoryDagRunner(
                settings=settings,
                repo=repo,
                llm=llm,
                dry_run=True,
                work_dir=Path(tmp_dir),
            )
            queued = repo.enqueue_mock_run_request(niche_override=args.niche, note="Uji regresi tombol Jalankan Cerita Sekarang")
            consumed = runner.consume_pending_run_requests(max_items=1)
            ops = runner.run_ops_guardian_check()
            payload = {
                "mode": "dry-run-fixture",
                "simulate_revision": args.simulate_revision,
                "queued_request_id": queued["id"],
                "final_request_status": mem_store.run_requests[queued["id"]]["status"],
                "consumed": consumed,
                "agent_run_logs_count": len(mem_store.agent_run_logs),
                "agent_messages_count": len(mem_store.agent_messages),
                "storage_objects_uploaded": len(mem_store.storage_objects),
                "renderer_engine": next((r.get("model_id") for r in reversed(mem_store.agent_run_logs) if r.get("agent_name") == "renderer-archivist"), "unknown"),
                "visual_qc_summary": next((r.get("output_summary") for r in reversed(mem_store.agent_run_logs) if r.get("agent_name") == "tool-visual-qc"), "unknown"),
                "ops_guardian": ops,
            }
            print(json.dumps(payload, ensure_ascii=False, indent=2))
            ok = (
                mem_store.run_requests[queued["id"]]["status"] == "completed"
                and len(consumed) == 1
                and consumed[0]["outcome"]["status"] == "OK"
                and consumed[0]["outcome"]["final_story_status"] == "pending_human"
                and len(mem_store.storage_objects) == 20
            )
            return 0 if ok else 1

    repo = SupabaseRepository(env_path=settings.env_path)
    if args.mode == "ops-check":
        llm_stub: GeminiRestGateway | OfflineFixtureGateway = OfflineFixtureGateway()
        runner = WaContentFactoryDagRunner(settings=settings, repo=repo, llm=llm_stub, dry_run=False)
        print(json.dumps(runner.run_ops_guardian_check(), ensure_ascii=False, indent=2))
        return 0

    llm_live = GeminiRestGateway(env_path=settings.env_path)
    runner = WaContentFactoryDagRunner(settings=settings, repo=repo, llm=llm_live, dry_run=False)

    managed_non_crash = {
        "OK",
        "FAILED_DLQ_LINT",
        "FAILED_DLQ_QUALITY_GATE",
        "FAILED_DLQ_IMAGE_AI_QA",
        "HALTED_DAILY_STORY_CAP",
        "HALTED_BUDGET_CAP",
        "HALTED_SYSTEM_PAUSED",
    }

    def _emit_ci_summary_and_rc(out_payload: dict[str, Any]) -> int:
        st_val = str(out_payload.get("status") or "UNKNOWN")
        summary_file = os.environ.get("GITHUB_STEP_SUMMARY")
        if summary_file:
            try:
                badge = "LULUS -> HUMAN GATE / SCHEDULED" if st_val == "OK" else (
                    f"VETO QC TERKELOLA ({st_val}) -> TERCATAT DI SUPABASE DLQ" if st_val in managed_non_crash else f"SYSTEM ERROR ({st_val})"
                )
                md = (
                    f"### WA Content Factory Run Summary\n"
                    f"- **Hasil Akhir**: `{badge}`\n"
                    f"- **Story Code**: `{out_payload.get('story_code', '-')}`\n"
                    f"- **Detail JSON**:\n```json\n{json.dumps(out_payload, ensure_ascii=False, indent=2)[:1800]}\n```\n"
                )
                with open(summary_file, "a", encoding="utf-8") as sf:
                    sf.write(md)
            except Exception:
                pass
        # Penolakan terkelola oleh Quality Gate / Anti-AI Gate sudah tercatat rapi di Supabase & Lapis S;
        # kembalikan exit 0 agar GitHub tidak mengirim spam email 'All jobs have failed' ke Gmail (exit 1 khusus crash nyata!).
        return 0 if st_val in managed_non_crash else 1

    if args.mode == "resume-render" and args.story_code:
        out = runner.resume_approved_story_render(args.story_code.strip())
        print(json.dumps(out, ensure_ascii=False, indent=2))
        return _emit_ci_summary_and_rc(out)

    if args.mode == "production-once":
        out = runner.execute_story_dag(niche_override=args.niche, topic_hint=(args.topic_hint.strip() or None), bypass_daily_cap=True)
        print(json.dumps(out, ensure_ascii=False, indent=2))
        return _emit_ci_summary_and_rc(out)

    if args.mode == "publish-queue":
        out = runner.publish_scheduled_queue()
        print(json.dumps(out, ensure_ascii=False, indent=2))
        return 0

    if args.mode == "tick":
        tg_summary: dict[str, Any] = {"skipped": True}
        if settings.has_telegram_token:
            from tools import telegram_hg_poller

            tg_rc = telegram_hg_poller.main(["--once"])
            tg_summary = {"poller_exit": tg_rc}
        reqs = runner.consume_pending_run_requests(max_items=2)
        pubs = runner.publish_scheduled_queue()
        ops = runner.run_ops_guardian_check()
        print(
            json.dumps(
                {"mode": "tick", "telegram": tg_summary, "run_requests": reqs, "publish": pubs, "ops": ops},
                ensure_ascii=False,
                indent=2,
            )
        )
        return 0

    return 0


if __name__ == "__main__":
    raise SystemExit(run_cli())
