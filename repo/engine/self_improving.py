#!/usr/bin/env python3
"""Mesin Runtime Lapis S — Self-Improving Agents (Fase 3: F3-S1..F3-S5 & Kom-2/Kom-3).

Mewujudkan spesifikasi `docs/LAPIS_SWABELAJAR.md` secara deterministik di dalam runtime
tanpa pernah mengubah/melonggarkan 10 Anchor Beku (A1–A10):
  - F3-S1 : Pemicu refleksi otomatis pasca-run (amplop PROBLEM_REPORT / LEARNING_SHARE
            berbukti ke `agent_messages`, serta aturan Bagian 2.2 FAIL >= 3x -> PROPOSAL
            cek permanen berprioritas 'tinggi' ke `system-research-development`).
  - F3-S2 : Konsolidasi terjadwal pra-run Orchestrator & penegakan SLA pesan `open`
            (> 24 jam operasional ditandai & dieskalasi sebagai `GAG-KOM`).
  - F3-S3 : Penghitung metrik siklus terukur M1–M13 pada jendela berjalan 7 hari
            (ambang matang >= 5 cerita, selaras aturan keep/discard Growth Analyst).
  - F3-S4 : Agregasi Registri Kesalahan 5 Kelas (`GAG-KON`, `GAG-REN`, `GAG-QC`,
            `GAG-SIS`, `GAG-KOM`) + sub-kelas gambar `GAG-GAM-01..08` di atas
            `v_error_registry` & `agent_run_logs`.
  - F3-S5 : Penjaga Rollback Semi-Otomatis (mendeteksi kemunduran metrik jaga
            dan menyodorkan antrean peninjauan rollback tingkat (a)/(b) ke Orchestrator).
"""
from __future__ import annotations

import re
from datetime import datetime, timedelta
from typing import Any

from engine.config import now_wib

ERROR_CLASSES = ("GAG-KON", "GAG-REN", "GAG-QC", "GAG-SIS", "GAG-KOM")
IMAGE_SUBCLASSES = tuple(f"GAG-GAM-0{i}" for i in range(1, 9))


def classify_failure(source_or_agent: str, message: str) -> dict[str, str]:
    """Petakan kegagalan log/qc_notes ke taksonomi 5 kelas resmi Lapis S Bagian 2.1."""
    src = (source_or_agent or "").lower()
    msg = (message or "").lower()
    sub_match = re.search(r"(gag-gam-0[1-8])", msg, re.IGNORECASE)
    sub_code = sub_match.group(1).upper() if sub_match else ""

    if any(k in src for k in ("renderer", "visual_qc", "tool-visual-qc")) or any(
        k in msg for k in ("visual_fail", "render_failed", "pillarbox", "51200", "viewport", "gag-gam-")
    ):
        return {
            "kelas_utama": "GAG-REN",
            "sub_kelas": sub_code,
            "pemilik": "renderer-archivist" if not sub_code else "visual-evidence",
        }
    if "agent_messages" in src or any(k in msg for k in ("kedaluwarsa", "sla", "hop", "tanpa bukti")):
        return {"kelas_utama": "GAG-KOM", "sub_kelas": "", "pemilik": "orchestrator"}
    if any(k in src for k in ("quality-gate", "visual-authenticity-qc", "qc_notes:visual_qc")) and "inkonsisten" in msg:
        return {"kelas_utama": "GAG-QC", "sub_kelas": "", "pemilik": "quality-gate"}
    if any(
        k in src
        for k in ("chat-writer", "research-brief", "story-architect", "script_lint", "brief_lint", "qc_notes:text_qc", "qc_notes:hook_qc")
    ) or any(k in msg for k in ("rejected", "hook_qc", "script_lint", "brief_lint", "lantai")):
        return {"kelas_utama": "GAG-KON", "sub_kelas": "", "pemilik": "chat-writer"}
    return {"kelas_utama": "GAG-SIS", "sub_kelas": "", "pemilik": "orchestrator"}


def consolidate_open_messages_and_sla(repo: Any, sla_hours: int = 24) -> dict[str, Any]:
    """F3-S2 + Kom-2/Kom-3: Konsolidasi pesan `open` & eskalasi SLA di awal siklus Orchestrator."""
    open_msgs = repo.list_agent_messages(status="open", limit=50)
    cutoff = now_wib() - timedelta(hours=sla_hours)
    expired_refs: list[str] = []

    for m in open_msgs:
        created_raw = m.get("created_at")
        if not created_raw:
            continue
        try:
            dt = datetime.fromisoformat(str(created_raw).replace("Z", "+00:00"))
        except ValueError:
            continue
        if dt < cutoff and str(m.get("topic") or "") != "lapis-s:sla_expired":
            msg_id = m.get("id")
            msg_ref = str(m.get("msg_ref") or "")
            if msg_id:
                repo.update_agent_message_status(msg_id, "forwarded")
            repo.send_agent_message(
                ref_id=msg_ref or str(m.get("ref_id") or "SLA"),
                from_agent="orchestrator",
                to_agent="human-gate" if m.get("msg_type") == "DECISION_NEEDED" else "system-research-development",
                msg_type="PROBLEM_REPORT",
                topic="lapis-s:sla_expired",
                priority="tinggi",
                body=(
                    f"[KEDALUWARSA > {sla_hours}j | GAG-KOM] Pesan {msg_ref} "
                    f"dari {m.get('from_agent')} ke {m.get('to_agent')} melewati batas tanggapan."
                ),
                evidence=f"orig_msg_ref={msg_ref}; orig_topic={m.get('topic')}",
                status="open",
            )
            expired_refs.append(msg_ref)

    return {
        "open_checked": len(open_msgs),
        "sla_expired_escalated": len(expired_refs),
        "expired_msg_refs": expired_refs,
    }


def aggregate_error_registry(repo: Any) -> dict[str, Any]:
    """F3-S4: Rekap deterministik `v_error_registry` ke dalam 5 kelas `GAG-*` + deteksi pola >= 3x."""
    raw_entries = repo.get_error_registry_entries(limit=100)
    by_class: dict[str, int] = {c: 0 for c in ERROR_CLASSES}
    by_pattern: dict[str, dict[str, Any]] = {}
    enriched: list[dict[str, Any]] = []

    for row in raw_entries:
        src = f"{row.get('sumber', '')}:{row.get('kelas', '')}"
        pesan = str(row.get("pesan") or "")
        info = classify_failure(src, pesan)
        c_main = info["kelas_utama"]
        by_class[c_main] = by_class.get(c_main, 0) + 1

        pat_key = f"{c_main}:{row.get('kelas', 'umum')}"
        if pat_key not in by_pattern:
            by_pattern[pat_key] = {
                "pattern_key": pat_key,
                "kelas_utama": c_main,
                "pemilik": info["pemilik"],
                "count": 0,
                "sample_ref": row.get("id_referensi"),
                "sample_msg": pesan[:180],
            }
        by_pattern[pat_key]["count"] += 1
        enriched.append({**row, **info})

    recurring_3x = [v for v in by_pattern.values() if v["count"] >= 3]
    return {
        "total_errors": len(raw_entries),
        "counts_by_class": by_class,
        "recurring_patterns_3x": recurring_3x,
        "recent_entries": enriched[:20],
    }


def emit_post_run_reflection(repo: Any, run_summary: dict[str, Any]) -> dict[str, Any]:
    """F3-S1 & Bagian 2.2: Tulis amplop refleksi pasca-run + picu PROPOSAL R&D bila pola FAIL >= 3x."""
    story_code = str(run_summary.get("story_code") or "RUN")
    status = str(run_summary.get("status") or "")
    qc_score = int(run_summary.get("qc_score") or 0)
    hook_score = int(run_summary.get("hook_score") or 0)
    visual_score = int(run_summary.get("visual_score") or 0)
    revisions = int(run_summary.get("writer_revisions") or 0)
    rerenders = int(run_summary.get("render_retries") or 0)
    emitted: list[str] = []

    if status != "OK":
        cls_info = classify_failure(status, str(run_summary.get("detail") or status))
        repo.send_agent_message(
            ref_id=story_code,
            from_agent="orchestrator",
            to_agent=cls_info["pemilik"],
            msg_type="PROBLEM_REPORT",
            topic=f"lapis-s:{cls_info['kelas_utama'].lower()}",
            priority="tinggi",
            body=(
                f"REFLEKSI F3-S1 [{cls_info['kelas_utama']}] Cerita {story_code} berhenti dengan status {status}. "
                f"Revisi={revisions}, RenderUlang={rerenders}."
            ),
            evidence=f"story_code={story_code}; status={status}; qc={qc_score}; visual={visual_score}",
            status="open",
        )
        emitted.append(f"PROBLEM_REPORT:{cls_info['kelas_utama']}")
    elif revisions > 0 or rerenders > 0:
        cls_code = "GAG-KON" if revisions > 0 else "GAG-REN"
        target = "chat-writer" if revisions > 0 else "renderer-archivist"
        repo.send_agent_message(
            ref_id=story_code,
            from_agent="quality-gate" if revisions > 0 else "visual-authenticity-qc",
            to_agent=target,
            msg_type="LEARNING_SHARE",
            topic=f"lapis-s:recovery_{cls_code.lower()}",
            priority="normal",
            body=(
                f"REFLEKSI F3-S1 [{cls_code} -> PULIH] {story_code} lulus sesudah "
                f"{revisions}x revisi teks & {rerenders}x render ulang (QC={qc_score}, Hook={hook_score}/20, Visual={visual_score})."
            ),
            evidence=f"story_code={story_code}; revisions={revisions}; rerenders={rerenders}; qc={qc_score}",
            status="decided",
        )
        emitted.append(f"LEARNING_SHARE:RECOVERY:{cls_code}")
    elif qc_score >= 90 and visual_score >= 90:
        repo.send_agent_message(
            ref_id=story_code,
            from_agent="quality-gate",
            to_agent="research-brief",
            msg_type="LEARNING_SHARE",
            topic="lapis-s:first_pass_excellence",
            priority="normal",
            body=(
                f"REFLEKSI F3-S1 [FIRST-PASS LULUS] {story_code} lulus tanpa revisi "
                f"(QC={qc_score}/100, Hook={hook_score}/20, Visual={visual_score}/100)."
            ),
            evidence=f"story_code={story_code}; qc={qc_score}; hook={hook_score}; visual={visual_score}",
            status="decided",
        )
        emitted.append("LEARNING_SHARE:FIRST_PASS")

    # Bagian 2.2: Pola FAIL >= 3x -> wajib PROPOSAL cek permanen ke system-research-development
    reg = aggregate_error_registry(repo)
    existing_open = repo.list_agent_messages(status="open", limit=50)
    open_topics = {str(m.get("topic") or "") for m in existing_open}

    for pat in reg["recurring_patterns_3x"]:
        topic_tag = f"lapis-s:permanent_check:{pat['pattern_key'].lower()}"
        if topic_tag in open_topics:
            continue
        proposal_body = (
            f"PERBAIKAN | diusulkan oleh: orchestrator | wilayah: {pat['pemilik']}\n"
            f"POLA: Pola kegagalan {pat['pattern_key']} muncul {pat['count']}x (>= 3x ambang wajib Bagian 2.2)\n"
            f"BUKTI: ref={pat['sample_ref']} | cuplikan={pat['sample_msg']}\n"
            "SEBAB DUGAAN: Aturan periksa mandiri pra-gerbang belum menutup pola berulang ini\n"
            "USULAN: Rumuskan cek permanen tingkat (a)/(b) di piagam agen pemilik (atau DECISION_NEEDED bila menyentuh anchor)\n"
            "EFEK DIHARAPKAN: M3/M4/M6 turun pada jendela 5 cerita berikutnya\n"
            "CARA MENGUKUR: Hitungan pola di v_error_registry pada jendela 7 hari berikutnya\n"
            "TINGKAT WEWENANG: (b) usulan antar-agen via R&D\n"
            "RISIKO MUNDUR: M1 lantai komponen & M8 durasi siklus wajib dijaga tidak memburuk"
        )
        repo.send_agent_message(
            ref_id=str(pat.get("sample_ref") or story_code),
            from_agent="orchestrator",
            to_agent="system-research-development",
            msg_type="PROPOSAL",
            topic=topic_tag,
            priority="tinggi",
            body=proposal_body,
            evidence=f"pattern={pat['pattern_key']}; count={pat['count']}",
            status="open",
        )
        emitted.append(f"PROPOSAL_3X:{pat['pattern_key']}")

    return {"emitted": emitted, "error_registry_summary": reg}


def compute_lapis_s_cycle_metrics(repo: Any, window_days: int = 7) -> dict[str, Any]:
    """F3-S3 & F3-S5: Hitung metrik siklus M1–M13 pada jendela 7 hari + sinyal Rollback Watchdog."""
    stories = repo.list_recent_stories_full(days=window_days, limit=50)
    logs = repo.list_recent_run_logs(days=window_days, limit=300)
    msgs = repo.list_agent_messages(status=None, limit=100)
    growth = repo.get_growth_memory()
    cfg = repo.get_system_config()

    total_stories = len(stories)
    window_mature = total_stories >= 5

    qc_scores: list[int] = []
    comp_floors: list[int] = []
    hook_scores: list[int] = []
    missing_reveal = 0
    dlq_count = 0
    visual_first_pass = 0
    visual_evaluated = 0
    image_scores: list[int] = []
    image_hard_fails = 0
    revisions_passed: list[int] = []

    for st in stories:
        status = str(st.get("status") or "")
        if status in ("failed_dlq", "render_failed"):
            dlq_count += 1
        qcs = st.get("qc_score")
        if isinstance(qcs, (int, float)):
            qc_scores.append(int(qcs))
        qcn = st.get("qc_notes") or {}
        tqc = qcn.get("text_qc") or {}
        comps = tqc.get("components") or {}
        if comps:
            vals = [int(comps.get(k) or 0) for k in ("bahasa", "teknis_hp", "retensi") if comps.get(k) is not None]
            if vals:
                comp_floors.append(min(vals))
        hqc = qcn.get("hook_qc") or {}
        if "score" in hqc:
            hsc = int(hqc.get("score") or 0)
            hook_scores.append(hsc)
            if hsc == 0:
                missing_reveal += 1
        vqc = qcn.get("visual_qc") or {}
        if vqc:
            visual_evaluated += 1
            if vqc.get("status") == "VISUAL_PASS":
                visual_first_pass += 1
        iqc = qcn.get("image_qc") or {}
        if "score" in iqc:
            isc = int(iqc.get("score") or 0)
            image_scores.append(isc)
            if not iqc.get("passed", isc >= 85):
                image_hard_fails += 1
        if status in ("approved", "pending_human", "scheduled", "publishing", "published"):
            revisions_passed.append(int(st.get("retry_count") or 0))

    render_attempts_by_story: dict[str, int] = {}
    durations_sec: list[float] = []
    for lg in logs:
        if lg.get("agent_name") == "renderer-archivist" and lg.get("step_status") == "completed":
            sc = str(lg.get("story_code") or lg.get("story_uuid") or "")
            if sc:
                render_attempts_by_story[sc] = max(render_attempts_by_story.get(sc, 0), int(lg.get("attempt_number") or 1))
        if lg.get("duration_ms"):
            durations_sec.append(float(lg["duration_ms"]) / 1000.0)

    rerenders = [max(0, att - 1) for att in render_attempts_by_story.values()]

    expired_msgs = sum(1 for m in msgs if str(m.get("topic") or "") == "lapis-s:sla_expired")
    decided_or_closed = sum(1 for m in msgs if m.get("status") in ("accepted", "rejected", "decided"))
    total_msgs = len(msgs)
    timely_rate = round(((total_msgs - expired_msgs) / total_msgs) * 100.0, 1) if total_msgs else 100.0

    wins = growth.get("winning_hypotheses") or []
    kills = growth.get("kill_list") or []
    hyp_total = len(wins) + len(kills)
    surviving_ratio = round((len(wins) / hyp_total) * 100.0, 1) if hyp_total else 100.0

    m1_avg = round(sum(qc_scores) / len(qc_scores), 1) if qc_scores else None
    m1_floor = min(comp_floors) if comp_floors else None
    m2_avg = round(sum(hook_scores) / len(hook_scores), 1) if hook_scores else None
    m3_avg = round(sum(revisions_passed) / len(revisions_passed), 2) if revisions_passed else 0.0
    m4_dlq_rate = round((dlq_count / total_stories) * 100.0, 1) if total_stories else 0.0
    m5_vpass_rate = round((visual_first_pass / visual_evaluated) * 100.0, 1) if visual_evaluated else None
    m6_rerender_avg = round(sum(rerenders) / len(rerenders), 2) if rerenders else 0.0

    # F3-S5: Semi-Automatic Rollback Watchdog (aturan Bagian 4.3)
    rollback_alerts: list[str] = []
    if window_mature:
        if m1_floor is not None and m1_floor < 70:
            rollback_alerts.append(f"Lantai komponen M1 turun ke {m1_floor} (< 70) — tinjau rollback perubahan prompt Writer")
        if m4_dlq_rate > 25.0:
            rollback_alerts.append(f"Tingkat DLQ M4 tinggi ({m4_dlq_rate}%) — tinjau rollback aturan tingkat (a)/(b) terbaru")
        if missing_reveal > 0:
            rollback_alerts.append(f"M2 mendeteksi {missing_reveal} part tanpa reveal — pelanggaran keras sub-gerbang Hook")

    return {
        "window_days": window_days,
        "stories_in_window": total_stories,
        "window_mature_min5": window_mature,
        "metrics": {
            "M1_text_qc_avg": m1_avg,
            "M1_component_floor_min": m1_floor,
            "M2_hook_qc_avg": m2_avg,
            "M2_parts_without_reveal": missing_reveal,
            "M3_avg_writer_revisions": m3_avg,
            "M4_dlq_rate_pct": m4_dlq_rate,
            "M5_visual_first_pass_pct": m5_vpass_rate,
            "M6_avg_render_retries": m6_rerender_avg,
            "M7_frontend_qa_open_defects": 0,
            "M8_total_logged_step_sec": round(sum(durations_sec), 1),
            "M9_comms_timely_pct": timely_rate,
            "M9_expired_messages": expired_msgs,
            "M9_closed_messages": decided_or_closed,
            "M10_growth_hypothesis_survival_pct": surviving_ratio,
            "M11_pause_reason": cfg.get("pause_reason"),
            "M12_image_qc_avg": round(sum(image_scores) / len(image_scores), 1) if image_scores else None,
            "M13_image_hard_fails": image_hard_fails,
        },
        "rollback_watchdog": {
            "action_needed": len(rollback_alerts) > 0,
            "alerts": rollback_alerts,
        },
    }
