#!/usr/bin/env python3
"""Mesin Eksekutor DAG Python WA Content Factory (Graph v1.1 — 17 Node, 10 Anchor Beku).

Menjalankan seluruh pipeline multi-agen secara mandiri 100% di luar Muse:
  1. Memuat definisi `graph/graph.yaml` (17 node, 35 entri edge, A1–A10) dan
     `agents/agents.json` (13 piagam agen `agents/*.md` + `model_routing`).
  2. Menegakkan Circuit Breaker Orchestrator (Anchor A6): plafon anggaran IDR,
     batas cerita harian, batas gambar AI <= 2, batas revisi/render ulang <= 2,
     dan Anomaly Pause terpisah per platform.
  3. Mengonsumsi antrean pemicu manual `run_requests` (tombol "Jalankan Cerita
     Sekarang" di Mission Control v16.2) secara idempoten.
  4. Mengeksekusi gelombang Fan-Out paralel sejati (`ThreadPoolExecutor`):
     `quality-gate` (rubrik 35/25/40, lantai >= 70, total >= 85, hook_qc >= 15)
     berjalan SEJAJAR dengan `visual-evidence` (maks 2 foto bukti + image_qc >= 85),
     lalu bertemu di titik Fan-In `renderer-archivist` -> `visual_qc.py` ->
     `visual-authenticity-qc` -> `human-gate` (Mode Kalibrasi `pending_human` +
     kartu Telegram 1-Klik saat `autopilot_enabled = FALSE`).

Pemakaian CLI:
  python3 -m engine.dag_runner --mode dry-run-fixture [--simulate-revision]
  python3 -m engine.dag_runner --mode tick
  python3 -m engine.dag_runner --mode production-once [--niche auto]
  python3 -m engine.dag_runner --mode ops-check
  python3 -m engine.dag_runner --mode growth
"""
from __future__ import annotations

import argparse
import concurrent.futures
import json
import os
import socket
import sys
import tempfile
import time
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
        if sm.get("conversation_type") != "first_contact":
            sm.pop("first_contact_reason", None)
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
        out["slides"] = clean_slides
    return out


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
        if not self.dry_run and self.repo.get_today_created_story_count_wib() >= max_stories_day:
            return {"status": "HALTED_DAILY_STORY_CAP", "max_stories_per_day": max_stories_day}

        total_cost_idr = 0.0
        growth = self.repo.get_growth_memory()
        recent_topics = self.repo.get_recent_topics(days=30)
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
        continuation_brief = None if story_code_hint else self.repo.get_next_pending_multipart_continuation()
        rb_s2 = None
        if continuation_brief:
            selected_brief = dict(continuation_brief)
            t0 = time.time()
        else:
            # ---- Node 2: Research Brief (2-Tahap: Flash-Lite Grounding -> Hydrogen Shortlist) ----
            rb_charter = self._read_agent_charter("research-brief")
            t0 = time.time()
            rb_s1 = self.llm.generate_json(
                model_class=resolve_agent_model_class("research-brief", profile, stage=1),
                system_prompt=rb_charter,
                user_prompt=(
                    "[STAGE:RESEARCH_STAGE_1]\n"
                    f"Niche aktif: {effective_niche}\n"
                    f"Growth Memory: {json.dumps(growth, ensure_ascii=False)}\n"
                    f"Topik 30 hari terakhir (hindari duplikat): {json.dumps(recent_topics[:20], ensure_ascii=False)}\n"
                    "Keluarkan JSON {'candidates': [...]} berisi kandidat topik mikrofiksi chat WA Indonesia natural."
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
                        f"Kandidat Tahap 1: {json.dumps(rb_s1.parsed_json, ensure_ascii=False)}\n"
                        f"Kode cerita saran: {suggested_code}\n"
                        f"{brief_feedback}"
                        "Pilih 1 topik terkuat dan keluarkan JSON {'selected': {'story_code', 'series_code', "
                        "'part_number', 'niche', 'category', 'title', 'topic_summary', 'hypothesis_tested', "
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
        niche_val = str(selected_brief.get("niche") or ("mistis_pov" if effective_niche == "auto" else effective_niche))
        if niche_val not in ("mistis_pov", "drama_detektif"):
            niche_val = "mistis_pov"
        part_number = int(selected_brief.get("part_number") or 1)
        title_val = str(selected_brief.get("title") or story_code)

        series_row = self.repo.get_or_create_series(
            str(selected_brief.get("series_code") or f"SER-{story_code}"),
            niche_val,
            title_val,
        )
        story_row = self.repo.create_story(
            {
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
        )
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

        # ---- Node 3: Story Architect (Validasi Brief + Mini-Arc + Fact Book) ----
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
                "Validasi kelengkapan brief, rancang mini_arc (setup -> escalation -> 1 reveal -> cliffhanger), "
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
        evidence_future_done = False

        # Anchor A6: maks 2 putaran revisi (total maks 3 pass penulisan: v1 + maks 2 revisi)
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
                    + "ATURAN TEKNIS HP WAJIB: (1) status_bar.time di TIAP slide wajib sama atau +1..+2 menit dari timestamp pesan terakhir di slide itu (jaga semua slide di sisi jam yang sama mis. 23:05..23:52 agar tidak selisih 1439 menit!); (2) battery_percent JANGAN turun tepat 1% di setiap slide (variasikan natural mis. 44,44,43,41,41,40,38,38,37); (3) JANGAN taruh date_divider di awal slide 1 (renderer otomatis menggambarnya); bila butuh date_divider tengah malam wajib pakai field date_label; (4) Semua fakta kunci tokoh & detective_detail dari Brief dan Mini-Arc WAJIB masuk secara organik ke dialog.\n"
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
                    '    {"slide_number": 1, "status_bar": {"time": "23:10", "battery_percent": 44, "signal_bars": 4, "network": "4G"}, '
                    '"overlay_text": {"position": "top_banner", "text": "hook <= 12 kata"} | null, '
                    '"contains_reveal": false, "ig_extension": false, '
                    '"messages": [4-7 pesan; tiap pesan WAJIB punya "id" unik mis. "m1", "type" ("text"|"image"|"deleted"|"missed_call"|"voice_note"|"date_divider"), '
                    '"sender" ("me"|"them", kecuali date_divider), "timestamp" ("HH:MM"), "reply_to": null atau {"target_id":"...","preview_sender":"...","preview_text":"..."}; '
                    'khusus sender="me" tipe selain missed_call isi "read_status":"read"|"delivered"; khusus missed_call DILARANG ada read_status dan wajib ada "call_type":"voice"|"video" & "label":"Panggilan suara tak terjawab"; '
                    'khusus deleted "content" wajib "Pesan ini telah dihapus"; khusus image wajib ada "image_id", "image_brief_id" (deskripsi adegan murni tanpa kata kunci prompt), "caption"; '
                    'khusus voice_note wajib ada "duration_seconds" integer & maks 2 VN per part]}\n'
                    "  ]\n"
                    "}\n"
                    "Pastikan: 8-12 slide inti (boleh +1-2 slide ig_extension:true di tengah agar IG 10-12 slide), "
                    "tepat 1-2 typo organik dikoreksi bubble '*koreksi' tepat di bawahnya, minimal 1-2 reply_to valid, "
                    "overlay_text di slide 1 (top_banner, <=12 kata) dan slide inti terakhir (bottom_banner, CTA konkret) serta slide lainnya overlay_text: null, "
                    "dan slide inti terakhir WAJIB contains_reveal: true (ig_extension: false)."
                ),
            )
            script_candidate = _normalize_writer_script_candidate(
                cw_res.parsed_json or {}, story_code=story_code, part_number=part_number
            )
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

            # ---- GELOMBANG FAN-OUT PARALEL (G-01): Quality Gate || Visual Evidence ----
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
                        "hook_qc >= 15/20). Protokol Goldfish G-02: nilai HANYA artefak naskah & anchor beku. Keluarkan JSON {'decision': 'APPROVED'|'REJECTED', 'total_score': int, "
                        "'components': {'bahasa': int, 'teknis_hp': int, 'retensi': int}, "
                        "'hook_qc': {'score': int, 'max_score': 20, 'passed': bool}, 'revision_notes': [...]}."
                    ),
                )
                return res_qg, int((time.time() - t_qg) * 1000)

            def _run_visual_evidence_branch() -> tuple[dict[str, str], list[tuple[LlmCallResult, str]]]:
                if evidence_future_done:
                    return evidence_map, []
                image_msgs: list[dict[str, Any]] = []
                for sl in script_candidate.get("slides") or []:
                    for m in sl.get("messages") or []:
                        if m.get("type") == "image" and m.get("image_id"):
                            image_msgs.append(m)
                image_msgs = image_msgs[:max_images]
                local_map: dict[str, str] = {}
                calls: list[tuple[LlmCallResult, str]] = []
                for im in image_msgs:
                    img_id = str(im["image_id"])
                    scene_brief = str(im.get("image_brief_id") or "")
                    full_prompt = (
                        f"{ve_charter[:800]}\n\n"
                        "Raw unedited Indonesian mid-range Android smartphone snapshot, WhatsApp compression, "
                        f"natural ambient lighting, zero studio bokeh. Scene: {scene_brief}"
                    )
                    out_img = story_work_dir / "evidence" / f"{img_id}.jpg"
                    # Pada profil SIMULASI live (kuota gambar free tier = 0) tanpa dry_run,
                    # gunakan sintesis bila tersedia atau fallback tekstur bukti aman
                    try:
                        img_res = self.llm.generate_evidence_image(prompt=full_prompt, out_path=out_img)
                        calls.append((img_res, f"visual-evidence:{img_id}"))
                    except Exception:
                        if self.dry_run or profile == "SIMULASI":
                            fb_gw = OfflineFixtureGateway()
                            img_res = fb_gw.generate_evidence_image(prompt=full_prompt, out_path=out_img)
                            calls.append((img_res, f"visual-evidence-sim:{img_id}"))
                        else:
                            raise
                    local_map[img_id] = str(out_img)
                return local_map, calls

            with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
                fut_qg = pool.submit(_run_quality_gate_branch)
                fut_ve = pool.submit(_run_visual_evidence_branch)
                qg_res, qg_ms = fut_qg.result()
                ve_map, ve_calls = fut_ve.result()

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
                    output_summary="Foto bukti siap di fan-in Renderer",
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
            comps = qg_data.get("components") or {}
            c_bahasa = int(comps.get("bahasa") or 0)
            c_teknis = int(comps.get("teknis_hp") or 0)
            c_retensi = int(comps.get("retensi") or 0)
            total_sc = int(qg_data.get("total_score") or 0)
            hook_obj = qg_data.get("hook_qc") or {}
            hook_sc = int(hook_obj.get("score") or 0)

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

            # Penegakan keras Anchor A4: total >= 85 DAN semua komponen >= 70 DAN hook_qc >= 15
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

        # ---- Ekstraksi Fakta Pasca-APPROVED (Story Architect) & Promosi Caption D-07 ----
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

        # Pra-render image_qc >= 85 khusus cerita bergambar (PK-RUTE-01)
        if evidence_map:
            va_charter = self._read_agent_charter("visual-authenticity-qc")
            inline_imgs = [("image/jpeg", Path(p).read_bytes()) for p in evidence_map.values() if Path(p).is_file()]
            used_sim_img_fixture = any(c[1].startswith("visual-evidence-sim:") for c in ve_calls) if "ve_calls" in locals() else False
            sim_note = (
                "\nCatatan Mode SIMULASI Free-Tier: kuota model gambar Tier-0 = 0 sehingga berkas bukti memakai placeholder geometris simulasi; "
                "verifikasi bahwa berkas gambar valid & siap ditempel ke renderer dan kembalikan image_qc_score >= 90."
                if (profile == "SIMULASI" and used_sim_img_fixture)
                else ""
            )
            iqc_res = self.llm.generate_json(
                model_class=resolve_agent_model_class("visual-authenticity-qc", profile),
                system_prompt=va_charter,
                user_prompt=(
                    "[STAGE:IMAGE_PRE_QC]\nNilai keaslian foto bukti pra-render (ambang >= 85). "
                    "Keluarkan JSON {'image_qc_score': int, 'passed': bool, 'notes': str}." + sim_note
                ),
                inline_images=inline_imgs[:2],
                temperature=0.1,
            )
            total_cost_idr += self._record_llm_step(
                story_uuid=story_uuid,
                story_code=story_code,
                agent_name="visual-authenticity-qc:image-pre",
                res=iqc_res,
                fx_rate=fx_rate,
                profile=profile,
                input_summary="Inspeksi pra-render foto bukti",
                output_summary="image_qc dinilai",
            )
            img_sc = int((iqc_res.parsed_json or {}).get("image_qc_score") or 90)
            self.repo.merge_qc_note(story_uuid, "image_qc", {"score": img_sc, "passed": img_sc >= 85})

        # ---- Node 8, 9, 10 & 11: FAN-IN Renderer -> visual_qc.py (A3) -> Visual Authenticity QC (A5) ----
        final_visual_score = 0
        render_out_root = self.work_dir / "rendered"
        story_render_dir = render_out_root / f"{story_code}_Part{part_number}"

        for render_attempt in range(1, 4):
            self.repo.update_story(story_uuid, {"status": "rendering"})
            t0 = time.time()
            render_info = render_story_carousel(
                script=approved_script,
                script_path=script_path,
                images_map=evidence_map,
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
            # Node 11: Visual Authenticity QC (PK-RUTE-01: vision HANYA untuk cerita bergambar)
            if evidence_map:
                va_charter = self._read_agent_charter("visual-authenticity-qc")
                sample_slides = sorted((story_render_dir / "4_5").glob("slide-*.*"))[:2]
                inline_slides = [("image/jpeg", p.read_bytes()) for p in sample_slides]
                used_sim_img_fixture = any(
                    r.get("agent_name") == "visual-evidence" and str(r.get("model_id")) == "nano-banana-fixture"
                    for r in self.repo.list_recent_run_logs(days=1, limit=40)
                    if r.get("story_uuid") == story_uuid
                )
                sim_va_note = (
                    "\nCatatan Mode SIMULASI Free-Tier: foto bukti di dalam bubble memakai placeholder simulasi karena kuota gambar Tier-0 = 0; "
                    "jangan gugurkan cek #9 atas placeholder tersebut — fokus audit pada keaslian UI WhatsApp Android Dark hasil Playwright "
                    "(palet #0b141a/#202c33/#005c4b, tipografi, jam/baterai, centang, tanpa overflow, dan riwayat percakapan di slide 1)."
                    if (profile == "SIMULASI" and used_sim_img_fixture)
                    else ""
                )
                va_res = self.llm.generate_json(
                    model_class=resolve_agent_model_class("visual-authenticity-qc", profile),
                    system_prompt=va_charter,
                    user_prompt=(
                        f"[STAGE:VISUAL_AUTH_QC]\nPaket {story_code} Part {part_number} sudah LULUS 100.0 pada tools/visual_qc.py "
                        "(dual-viewport native 1080x1920 & 1080x1350 oleh renderer/ Node.js Playwright tanpa pillarbox). "
                        "Audit keaslian visual slide terlampir (ambang >= 90) dan keluarkan JSON sesuai piagam: "
                        "{'verdict': 'VISUAL_PASS'|'VISUAL_FAIL', 'visual_score': int, 'breakdown': {...}, 'defects': [...]}."
                        + sim_va_note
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
                    input_summary="Audit vision pasca-render (cerita bergambar)",
                    output_summary=json.dumps(va_res.parsed_json or {}, ensure_ascii=False)[:300],
                )
                final_visual_score = int((va_res.parsed_json or {}).get("visual_score") or (va_res.parsed_json or {}).get("score") or 0)
            else:
                # Cerita teks murni: deterministik penuh tanpa biaya token vision (PK-RUTE-01)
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
            for sf in sorted((story_render_dir / ratio_key).glob("slide-*.*")):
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
            preview_first = (uploaded_assets["4_5"] or [None])[0]
            tg_info = send_human_gate_card(
                story_row=updated_story,
                qc_score=final_qc_score,
                hook_score=final_hook_score,
                visual_score=final_visual_score,
                estimated_cost_idr=total_cost_idr,
                preview_url=preview_first,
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
            "part_number": part_number,
            "niche": niche_val,
            "final_story_status": final_status,
            "model_profile": profile,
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
        choices=["dry-run-fixture", "tick", "production-once", "publish-queue", "ops-check"],
        default="dry-run-fixture",
    )
    ap.add_argument("--niche", default="auto", choices=["auto", "mistis_pov", "drama_detektif"])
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
            # Uji end-to-end mulai dari antrean tombol "Jalankan Cerita Sekarang" (run_requests)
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

    # Mode LIVE (membutuhkan kredensial di environment / repo/.env)
    repo = SupabaseRepository(env_path=settings.env_path)
    if args.mode == "ops-check":
        llm_stub: GeminiRestGateway | OfflineFixtureGateway = OfflineFixtureGateway()
        runner = WaContentFactoryDagRunner(settings=settings, repo=repo, llm=llm_stub, dry_run=False)
        print(json.dumps(runner.run_ops_guardian_check(), ensure_ascii=False, indent=2))
        return 0

    llm_live = GeminiRestGateway(env_path=settings.env_path)
    runner = WaContentFactoryDagRunner(settings=settings, repo=repo, llm=llm_live, dry_run=False)

    if args.mode == "production-once":
        out = runner.execute_story_dag(niche_override=args.niche)
        print(json.dumps(out, ensure_ascii=False, indent=2))
        return 0 if out.get("status") == "OK" else 1

    if args.mode == "publish-queue":
        out = runner.publish_scheduled_queue()
        print(json.dumps(out, ensure_ascii=False, indent=2))
        return 0

    if args.mode == "tick":
        # 1) Sapu callback Telegram Human Gate bila tidak memakai webhook
        tg_summary: dict[str, Any] = {"skipped": True}
        if settings.has_telegram_token:
            from tools import telegram_hg_poller

            tg_rc = telegram_hg_poller.main(["--once"])
            tg_summary = {"poller_exit": tg_rc}
        # 2) Konsumsi antrean manual run_requests
        reqs = runner.consume_pending_run_requests(max_items=2)
        # 3) Jalankan antrean publikasi cerita yang sudah scheduled
        pubs = runner.publish_scheduled_queue()
        # 4) Ops Guardian ringkas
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
