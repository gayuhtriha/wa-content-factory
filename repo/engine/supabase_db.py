#!/usr/bin/env python3
"""Lapisan Database & Storage Supabase untuk DAG Engine WA Content Factory.

Menyediakan antarmuka bebas-Muse untuk:
  - Pembacaan system_config, growth_memory, v_token_cost_summary_idr, v_error_registry
  - Klaim atomik idempoten antrean pemicu manual `run_requests`
  - Manajemen siklus hidup `stories` & `series` (termasuk merge 4-kunci `qc_notes`)
  - Pencatatan `agent_run_logs` (akuntansi token & Rupiah) dan `agent_messages`
  - Deteksi Anomaly Pause per-platform (Anchor A6)
  - Unggah slide ke bucket publik `carousel-slides` & pembersihan kandidat > 7 hari
  - Mode In-Memory State Store untuk verifikasi regresi offline (`--dry-run-fixture`)
"""
from __future__ import annotations

import time

import mimetypes
import re
import sys
import uuid
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parent.parent
TOOLS_DIR = REPO_ROOT / "tools"
if str(TOOLS_DIR) not in sys.path:
    sys.path.insert(0, str(TOOLS_DIR))

from env_loader import get_supabase_base_url, supabase_request  # noqa: E402
from engine.config import DEFAULT_MONTHLY_BUDGET_CAP_IDR, DEFAULT_USD_TO_IDR_RATE, now_wib  # noqa: E402

ALLOWED_QC_NOTE_KEYS = frozenset({"text_qc", "hook_qc", "image_qc", "visual_qc"})


class InMemorySupabaseStore:
    """Store in-memory yang meniru kontrak 8 tabel Supabase untuk dry-run lokal."""

    def __init__(self, model_profile: str = "SIMULASI") -> None:
        self.system_config: dict[str, Any] = {
            "id": 1,
            "autopilot_enabled": False,
            "max_posts_per_day": 2,
            "max_image_gen_per_story": 2,
            "active_niche": "auto",
            "min_part_gap_hours": 10,
            "pause_reason": None,
            "usd_to_idr_rate": DEFAULT_USD_TO_IDR_RATE,
            "monthly_budget_cap_idr": DEFAULT_MONTHLY_BUDGET_CAP_IDR,
        }
        self.growth_memory: dict[str, Any] = {
            "id": 1,
            "portfolio_ratio": {"explore": 70, "exploit": 20, "wildcard": 10},
            "optimal_posting_hours": {
                "mistis_pov": ["23:10", "23:55"],
                "drama_detektif": ["12:15", "19:00"],
            },
            "winning_hypotheses": [
                "Hook kontradiksi waktu di slide 1 + bukti pantulan samar di slide tengah"
            ],
            "kill_list": ["Dialog sinetron formal 'apakah kamu serius?'"],
        }
        self.series: dict[str, dict[str, Any]] = {}
        self.stories: dict[str, dict[str, Any]] = {}
        self.publish_logs: list[dict[str, Any]] = []
        self.agent_run_logs: list[dict[str, Any]] = []
        self.agent_messages: list[dict[str, Any]] = []
        self.run_requests: dict[str, dict[str, Any]] = {}
        self.storage_objects: dict[str, int] = {}
        self.default_profile = model_profile


class SupabaseRepository:
    """Repositori data pipeline yang mendukung mode Live HTTPS maupun Dry-Run In-Memory."""

    def __init__(
        self,
        *,
        env_path: str | Path | None = None,
        offline_store: InMemorySupabaseStore | None = None,
    ) -> None:
        self.env_path = str(env_path) if env_path else None
        self.offline = offline_store

    @property
    def is_offline(self) -> bool:
        return self.offline is not None

    # ------------------------------------------------------------------ Config & Memory
    def get_system_config(self) -> dict[str, Any]:
        if self.offline:
            return dict(self.offline.system_config)
        st, rows = supabase_request(
            "GET", "/rest/v1/system_config?id=eq.1&select=*", role="service_role", env_path=self.env_path
        )
        if st != 200 or not isinstance(rows, list) or not rows:
            raise RuntimeError(f"Gagal membaca system_config: HTTP {st}")
        return rows[0]

    def get_growth_memory(self) -> dict[str, Any]:
        if self.offline:
            return dict(self.offline.growth_memory)
        st, rows = supabase_request(
            "GET", "/rest/v1/growth_memory?id=eq.1&select=*", role="service_role", env_path=self.env_path
        )
        if st != 200 or not isinstance(rows, list):
            raise RuntimeError(f"Gagal membaca growth_memory: HTTP {st}")
        return rows[0] if rows else {}

    def get_monthly_spend_idr(self) -> float:
        if self.offline:
            return round(
                sum(float(r.get("cost_estimate_idr") or 0.0) for r in self.offline.agent_run_logs),
                2,
            )
        st, rows = supabase_request(
            "GET",
            "/rest/v1/v_token_cost_summary_idr?window_label=eq.last_30d&select=total_cost_idr",
            role="service_role",
            env_path=self.env_path,
        )
        if st != 200 or not isinstance(rows, list):
            return 0.0
        return round(sum(float(r.get("total_cost_idr") or 0.0) for r in rows), 2)

    def get_today_published_story_count_wib(self) -> int:
        """Anchor B-05: COUNT(DISTINCT story_uuid) di publish_logs pada hari berjalan WIB."""
        today_start_wib = now_wib().replace(hour=0, minute=0, second=0, microsecond=0)
        if self.offline:
            seen = {
                r["story_uuid"]
                for r in self.offline.publish_logs
                if r.get("publish_status") == "published"
            }
            return len(seen)
        iso_start = today_start_wib.isoformat()
        st, rows = supabase_request(
            "GET",
            f"/rest/v1/publish_logs?select=story_uuid&publish_status=eq.published&published_at=gte.{iso_start}",
            role="service_role",
            env_path=self.env_path,
        )
        if st != 200 or not isinstance(rows, list):
            return 0
        return len({r.get("story_uuid") for r in rows if r.get("story_uuid")})

    def get_today_created_story_count_wib(self) -> int:
        today_start_wib = now_wib().replace(hour=0, minute=0, second=0, microsecond=0)
        if self.offline:
            return sum(1 for s in self.offline.stories.values() if s.get("status") not in ("failed_dlq", "render_failed"))
        iso_start = today_start_wib.isoformat()
        st, rows = supabase_request(
            "GET",
            f"/rest/v1/stories?select=id,status&created_at=gte.{iso_start}",
            role="service_role",
            env_path=self.env_path,
        )
        if st != 200 or not isinstance(rows, list):
            return 0
        return sum(1 for r in rows if r.get("status") not in ("failed_dlq", "render_failed"))

    def get_recent_topics(self, days: int = 30) -> list[dict[str, Any]]:
        if self.offline:
            return [
                {"story_code": s["story_code"], "niche": s["niche"], "topic_summary": s["topic_summary"]}
                for s in self.offline.stories.values()
            ]
        cutoff = (now_wib() - timedelta(days=days)).isoformat()
        st, rows = supabase_request(
            "GET",
            f"/rest/v1/stories?select=story_code,part_number,niche,topic_summary,status&created_at=gte.{cutoff}&order=created_at.desc&limit=60",
            role="service_role",
            env_path=self.env_path,
        )
        return rows if (st == 200 and isinstance(rows, list)) else []

    def get_recent_identities(self, days: int = 45) -> dict[str, Any]:
        """Ambil daftar nama kontak, nama tokoh, dan konsep foto profil yang sudah dipakai agar cerita baru selalu segar & beda antar-niche (kecuali kelanjutan series_code yang sama)."""
        honorifics = {
            "pak", "bu", "ibu", "bapak", "mas", "mbak", "mba", "bang", "teh", "kang", "ko", "koh",
            "ci", "cik", "kak", "dr", "dok", "admin", "pos", "satpam", "sekuriti", "penjaga", "kos",
            "kamar", "lantai", "lt", "hrd", "finance", "legal", "ojol", "kurir", "driver", "suami", "istri",
        }
        if self.offline:
            raw_rows = list(self.offline.stories.values())
        else:
            cutoff = (now_wib() - timedelta(days=days)).isoformat()
            st, data = supabase_request(
                "GET",
                f"/rest/v1/stories?select=story_code,part_number,niche,brief_json,script_json,status&created_at=gte.{cutoff}&order=created_at.desc&limit=60",
                role="service_role",
                env_path=self.env_path,
            )
            raw_rows = data if (st == 200 and isinstance(data, list)) else []

        used_full_contacts: list[str] = []
        used_root_names: set[str] = {"Dimas", "Rian", "Dito", "Bayu", "Bima"}
        used_avatars: list[str] = []
        series_map: dict[str, dict[str, Any]] = {}

        for r in raw_rows:
            bjson = r.get("brief_json") or {}
            sjson = r.get("script_json") or {}
            if not isinstance(bjson, dict):
                bjson = {}
            if not isinstance(sjson, dict):
                sjson = {}
            scode = str(bjson.get("series_code") or "").strip()
            cname = str(((sjson.get("device_config") or {}).get("contact_name")) or bjson.get("contact_display_name") or "").strip()
            av_c = str(bjson.get("avatar_visual_concept") or "").strip()
            if cname and cname not in used_full_contacts:
                used_full_contacts.append(cname)
            if av_c and av_c not in used_avatars:
                used_avatars.append(av_c)
            for ch in (bjson.get("characters") or []):
                if isinstance(ch, dict) and ch.get("name"):
                    nm = str(ch["name"]).strip()
                    if nm and nm not in used_full_contacts:
                        used_full_contacts.append(nm)
            for text_nm in [cname] + [str((c or {}).get("name") or "") for c in (bjson.get("characters") or []) if isinstance(c, dict)]:
                for tok in text_nm.replace(".", " ").replace("-", " ").split():
                    clean_tok = "".join(ch_c for ch_c in tok if ch_c.isalpha())
                    if len(clean_tok) >= 3 and clean_tok.lower() not in honorifics:
                        used_root_names.add(clean_tok.capitalize())
            if scode and cname and scode not in series_map:
                series_map[scode] = {
                    "contact_name": cname,
                    "avatar_visual_concept": av_c,
                    "characters": bjson.get("characters") or [],
                }
        return {
            "used_contact_names": used_full_contacts[:35],
            "banned_root_names": sorted(used_root_names)[:45],
            "used_avatar_concepts": used_avatars[:25],
            "series_map": series_map,
        }

    # ------------------------------------------------------------------ Anomaly Pause (Anchor A6)
    def evaluate_platform_anomalies(self) -> dict[str, Any]:
        """Anchor A6 dua kasus terpisah:
        (a) metrics_24h IS NULL pada unggahan jatuh tempo (>26 jam) -> sinyal ke ops-guardian saja.
        (b) views < 30 pada 3 unggahan beruntun PER PLATFORM SPESIFIK -> jeda kanal itu saja.
        """
        paused_platforms: set[str] = set()
        null_metric_alerts: list[str] = []
        if self.offline:
            rows = list(self.offline.publish_logs)
        else:
            st, data = supabase_request(
                "GET",
                "/rest/v1/publish_logs?select=id,platform,published_at,metrics_24h,publish_status&publish_status=eq.published&order=published_at.desc&limit=30",
                role="service_role",
                env_path=self.env_path,
            )
            rows = data if (st == 200 and isinstance(data, list)) else []

        cutoff_26h = now_wib() - timedelta(hours=26)
        by_platform: dict[str, list[dict[str, Any]]] = {"instagram": [], "threads": [], "tiktok": []}
        for r in rows:
            plat = str(r.get("platform") or "")
            if plat in by_platform:
                by_platform[plat].append(r)

        for plat, items in by_platform.items():
            scored_views: list[int] = []
            for item in items:
                m24 = item.get("metrics_24h")
                pub_raw = item.get("published_at")
                if m24 is None:
                    if pub_raw:
                        try:
                            dt = datetime.fromisoformat(str(pub_raw).replace("Z", "+00:00"))
                            if dt < cutoff_26h:
                                null_metric_alerts.append(f"{plat}:{item.get('id')}")
                        except ValueError:
                            pass
                    continue
                if isinstance(m24, dict) and "views" in m24:
                    scored_views.append(int(m24.get("views") or 0))
            if len(scored_views) >= 3 and all(v < 30 for v in scored_views[:3]):
                paused_platforms.add(plat)

        return {
            "paused_platforms": sorted(paused_platforms),
            "null_metric_alerts": null_metric_alerts,
        }

    # ------------------------------------------------------------------ run_requests Queue
    def enqueue_mock_run_request(self, niche_override: str = "auto", note: str = "uji lokal") -> dict[str, Any]:
        if not self.offline:
            raise RuntimeError("enqueue_mock_run_request hanya untuk mode offline")
        rid = str(uuid.uuid4())
        row = {
            "id": rid,
            "story_code": None,
            "niche_override": niche_override,
            "requested_by": "gayuh3@gmail.com",
            "note": note,
            "status": "pending",
            "worker_id": None,
            "claimed_at": None,
            "finished_at": None,
            "result_story_uuid": None,
            "result_summary": None,
            "error_message": None,
            "created_at": now_wib().isoformat(),
            "updated_at": now_wib().isoformat(),
        }
        self.offline.run_requests[rid] = row
        return dict(row)

    def claim_next_run_request(self, worker_id: str) -> dict[str, Any] | None:
        """Klaim atomik satu baris run_requests berstatus pending (bebas race condition)."""
        now_iso = now_wib().isoformat()
        if self.offline:
            for rid, row in self.offline.run_requests.items():
                if row["status"] == "pending":
                    row["status"] = "claimed"
                    row["worker_id"] = worker_id
                    row["claimed_at"] = now_iso
                    row["updated_at"] = now_iso
                    return dict(row)
            return None

        st, candidates = supabase_request(
            "GET",
            "/rest/v1/run_requests?status=eq.pending&select=*&order=created_at.asc&limit=1",
            role="service_role",
            env_path=self.env_path,
        )
        if st != 200 or not isinstance(candidates, list) or not candidates:
            return None
        cand_id = candidates[0]["id"]
        st_patch, claimed = supabase_request(
            "PATCH",
            f"/rest/v1/run_requests?id=eq.{cand_id}&status=eq.pending",
            role="service_role",
            body={"status": "claimed", "worker_id": worker_id, "claimed_at": now_iso},
            prefer="return=representation",
            env_path=self.env_path,
        )
        if st_patch == 200 and isinstance(claimed, list) and claimed:
            return claimed[0]
        return None

    def update_run_request(self, req_id: str, patch: dict[str, Any]) -> dict[str, Any]:
        if self.offline:
            row = self.offline.run_requests[req_id]
            row.update(patch)
            row["updated_at"] = now_wib().isoformat()
            return dict(row)
        st, rows = supabase_request(
            "PATCH",
            f"/rest/v1/run_requests?id=eq.{req_id}",
            role="service_role",
            body=patch,
            prefer="return=representation",
            env_path=self.env_path,
        )
        if st not in (200, 204):
            raise RuntimeError(f"Gagal memperbarui run_requests {req_id}: HTTP {st}")
        return rows[0] if isinstance(rows, list) and rows else {}

    # ------------------------------------------------------------------ Series & Stories
    def get_or_create_series(self, series_code: str, niche: str, title: str) -> dict[str, Any]:
        if self.offline:
            if series_code not in self.offline.series:
                self.offline.series[series_code] = {
                    "id": str(uuid.uuid4()),
                    "series_code": series_code,
                    "niche": niche,
                    "title": title,
                    "fact_book_json": {},
                    "canonical_avatars_json": {},
                }
            return dict(self.offline.series[series_code])

        st, rows = supabase_request(
            "GET",
            f"/rest/v1/series?series_code=eq.{series_code}&select=*&limit=1",
            role="service_role",
            env_path=self.env_path,
        )
        if st == 200 and isinstance(rows, list) and rows:
            return rows[0]
        st, created = supabase_request(
            "POST",
            "/rest/v1/series",
            role="service_role",
            body={"series_code": series_code, "niche": niche, "title": title},
            prefer="return=representation",
            env_path=self.env_path,
        )
        if st not in (200, 201) or not isinstance(created, list) or not created:
            raise RuntimeError(f"Gagal membuat series {series_code}: HTTP {st}")
        return created[0]

    def update_series_fact_book(self, series_id: str, fact_book: dict[str, Any]) -> None:
        if self.offline:
            for s in self.offline.series.values():
                if s["id"] == series_id:
                    s["fact_book_json"] = dict(fact_book)
            return
        st, _ = supabase_request(
            "PATCH",
            f"/rest/v1/series?id=eq.{series_id}",
            role="service_role",
            body={"fact_book_json": fact_book},
            env_path=self.env_path,
        )
        if st not in (200, 204):
            raise RuntimeError(f"Gagal memperbarui series.fact_book_json: HTTP {st}")

    def create_story(self, payload: dict[str, Any]) -> dict[str, Any]:
        if self.offline:
            sid = str(uuid.uuid4())
            row = {
                "id": sid,
                "story_code": payload["story_code"],
                "part_number": int(payload.get("part_number", 1)),
                "niche": payload["niche"],
                "category": payload.get("category", "explore"),
                "topic_summary": payload["topic_summary"],
                "hypothesis_tested": payload.get("hypothesis_tested"),
                "brief_json": payload.get("brief_json"),
                "script_json": None,
                "qc_score": None,
                "qc_notes": {},
                "retry_count": 0,
                "public_image_urls": [],
                "gdrive_folder_url": None,
                "caption_sosmed": None,
                "first_comment": None,
                "status": payload.get("status", "briefed"),
                "error_log": None,
                "series_id": payload.get("series_id"),
                "slide_assets": {"9_16": [], "4_5": []},
                "model_profile": payload.get("model_profile", self.offline.default_profile),
                "created_at": now_wib().isoformat(),
                "updated_at": now_wib().isoformat(),
            }
            self.offline.stories[sid] = row
            return dict(row)

        st, created = supabase_request(
            "POST",
            "/rest/v1/stories",
            role="service_role",
            body=payload,
            prefer="return=representation",
            env_path=self.env_path,
        )
        if st not in (200, 201) or not isinstance(created, list) or not created:
            raise RuntimeError(f"Gagal menyisipkan baris stories: HTTP {st}: {created}")
        return created[0]

    def update_story(self, story_uuid: str, patch: dict[str, Any]) -> dict[str, Any]:
        if self.offline:
            row = self.offline.stories[story_uuid]
            row.update(patch)
            row["updated_at"] = now_wib().isoformat()
            return dict(row)

        st, rows = supabase_request(
            "PATCH",
            f"/rest/v1/stories?id=eq.{story_uuid}",
            role="service_role",
            body=patch,
            prefer="return=representation",
            env_path=self.env_path,
        )
        if st not in (200, 204):
            raise RuntimeError(f"Gagal memperbarui stories {story_uuid}: HTTP {st}: {rows}")
        return rows[0] if isinstance(rows, list) and rows else {}

    def merge_qc_note(self, story_uuid: str, gate_key: str, note_value: dict[str, Any]) -> dict[str, Any]:
        """Anchor B-14 & WP-1: merge per kunci standar (text_qc, hook_qc, image_qc, visual_qc)."""
        if gate_key not in ALLOWED_QC_NOTE_KEYS:
            raise ValueError(f"Kunci qc_notes ilegal '{gate_key}'; wajib salah satu {sorted(ALLOWED_QC_NOTE_KEYS)}")
        if self.offline:
            current = dict(self.offline.stories[story_uuid].get("qc_notes") or {})
        else:
            st, rows = supabase_request(
                "GET",
                f"/rest/v1/stories?id=eq.{story_uuid}&select=qc_notes",
                role="service_role",
                env_path=self.env_path,
            )
            current = dict((rows[0].get("qc_notes") or {}) if (st == 200 and isinstance(rows, list) and rows) else {})
        current[gate_key] = note_value
        return self.update_story(story_uuid, {"qc_notes": current})

    # ------------------------------------------------------------------ Logs & Agent Bus
    def log_agent_run(
        self,
        *,
        story_uuid: str | None,
        story_code: str | None,
        agent_name: str,
        step_status: str,
        attempt_number: int = 1,
        input_summary: str = "",
        output_summary: str = "",
        model_id: str | None = None,
        input_tokens: int = 0,
        output_tokens: int = 0,
        cost_estimate_idr: float = 0.0,
        duration_ms: int | None = None,
    ) -> None:
        entry: dict[str, Any] = {
            "story_uuid": story_uuid,
            "story_code": story_code,
            "agent_name": agent_name,
            "step_status": step_status,
            "attempt_number": attempt_number,
            "input_summary": input_summary[:1500] if input_summary else None,
            "output_summary": output_summary[:1500] if output_summary else None,
            "model_id": model_id,
            "input_tokens": int(input_tokens),
            "output_tokens": int(output_tokens),
            "cost_estimate_idr": round(float(cost_estimate_idr), 2),
        }
        if duration_ms is not None:
            entry["duration_ms"] = int(duration_ms)
        if self.offline:
            entry["id"] = str(uuid.uuid4())
            entry["created_at"] = now_wib().isoformat()
            self.offline.agent_run_logs.append(entry)
            return
        supabase_request("POST", "/rest/v1/agent_run_logs", role="service_role", body=entry, env_path=self.env_path)

    def send_agent_message(
        self,
        *,
        ref_id: str,
        from_agent: str,
        to_agent: str,
        msg_type: str,
        topic: str,
        body: str,
        priority: str = "normal",
        evidence: str | None = None,
        status: str = "open",
    ) -> None:
        msg_ref = f"MSG-{now_wib().strftime('%Y%m%d')}-{uuid.uuid4().hex[:8].upper()}"
        norm_prio = "tinggi" if str(priority).lower() in ("high", "tinggi") else "normal"
        row = {
            "id": str(uuid.uuid4()),
            "msg_ref": msg_ref,
            "ref_id": ref_id,
            "from_agent": from_agent,
            "to_agent": to_agent,
            "msg_type": msg_type,
            "topic": topic,
            "priority": norm_prio,
            "body": body[:2000],
            "evidence": evidence,
            "status": status,
        }
        if self.offline:
            row["created_at"] = now_wib().isoformat()
            self.offline.agent_messages.append(row)
            return
        live_row = {k: v for k, v in row.items() if k != "id"}
        supabase_request("POST", "/rest/v1/agent_messages", role="service_role", body=live_row, env_path=self.env_path)

    # ------------------------------------------------------------------ Storage carousel-slides
    def upload_slide_asset(self, local_file: Path, object_key: str) -> str:
        """Unggah berkas slide ke bucket publik carousel-slides dan kembalikan URL publik."""
        raw = local_file.read_bytes()
        clean_key = object_key.lstrip("/")
        if self.offline:
            self.offline.storage_objects[clean_key] = len(raw)
            return f"https://kjnjwgteeubcljjcjbiw.supabase.co/storage/v1/object/public/carousel-slides/{clean_key}"

        mime, _ = mimetypes.guess_type(local_file.name)
        st, body = supabase_request(
            "POST",
            f"/storage/v1/object/carousel-slides/{clean_key}",
            role="service_role",
            raw_bytes=raw,
            content_type=mime or "image/jpeg",
            extra_headers={"x-upsert": "true"},
            timeout=60,
            env_path=self.env_path,
        )
        if st not in (200, 201):
            raise RuntimeError(f"Unggah Storage gagal untuk {clean_key}: HTTP {st}: {body}")
        base = get_supabase_base_url(self.env_path)
        return f"{base}/storage/v1/object/public/carousel-slides/{clean_key}?v={int(time.time())}"

    def list_agent_messages(self, status: str | None = "open", limit: int = 50) -> list[dict[str, Any]]:
        if self.offline:
            items = list(reversed(self.offline.agent_messages))
            if status:
                items = [m for m in items if m.get("status") == status]
            return items[:limit]
        flt = f"&status=eq.{status}" if status else ""
        st, rows = supabase_request(
            "GET",
            f"/rest/v1/agent_messages?select=*{flt}&order=created_at.desc&limit={int(limit)}",
            role="service_role",
            env_path=self.env_path,
        )
        return rows if (st == 200 and isinstance(rows, list)) else []

    def update_agent_message_status(self, msg_id: str, new_status: str) -> None:
        now_iso = now_wib().isoformat()
        if self.offline:
            for m in self.offline.agent_messages:
                if m.get("id") == msg_id or m.get("msg_ref") == msg_id:
                    m["status"] = new_status
                    m["responded_at"] = now_iso
            return
        supabase_request(
            "PATCH",
            f"/rest/v1/agent_messages?id=eq.{msg_id}",
            role="service_role",
            body={"status": new_status, "responded_at": now_iso},
            env_path=self.env_path,
        )

    def get_error_registry_entries(self, limit: int = 100) -> list[dict[str, Any]]:
        if self.offline:
            out: list[dict[str, Any]] = []
            for r in reversed(self.offline.agent_run_logs):
                if r.get("step_status") == "failed":
                    out.append({
                        "sumber": "agent_run_logs",
                        "id_referensi": r.get("id") or r.get("story_code"),
                        "kelas": "agent_run:failed",
                        "pesan": r.get("output_summary") or r.get("input_summary") or f"{r.get('agent_name')} gagal",
                        "waktu": r.get("created_at"),
                    })
            for s in self.offline.stories.values():
                for k, v in (s.get("qc_notes") or {}).items():
                    v_txt = str(v)
                    if re.search(r"(reject|fail|error|gagal|visual_fail)", v_txt, re.IGNORECASE):
                        out.append({
                            "sumber": "stories.qc_notes",
                            "id_referensi": s.get("id"),
                            "kelas": f"qc_notes:{k}",
                            "pesan": v_txt,
                            "waktu": s.get("updated_at"),
                        })
            return out[:limit]
        st, rows = supabase_request(
            "GET",
            f"/rest/v1/v_error_registry?select=*&order=waktu.desc&limit={int(limit)}",
            role="service_role",
            env_path=self.env_path,
        )
        return rows if (st == 200 and isinstance(rows, list)) else []

    def list_recent_stories_full(self, days: int = 7, limit: int = 50) -> list[dict[str, Any]]:
        if self.offline:
            return list(self.offline.stories.values())[-limit:]
        cutoff = (now_wib() - timedelta(days=days)).isoformat()
        st, rows = supabase_request(
            "GET",
            f"/rest/v1/stories?select=id,story_code,part_number,niche,status,qc_score,qc_notes,retry_count,brief_json,series_id,created_at,updated_at&created_at=gte.{cutoff}&order=created_at.desc&limit={int(limit)}",
            role="service_role",
            env_path=self.env_path,
        )
        return rows if (st == 200 and isinstance(rows, list)) else []

    def list_recent_run_logs(self, days: int = 7, limit: int = 300) -> list[dict[str, Any]]:
        if self.offline:
            return list(self.offline.agent_run_logs)[-limit:]
        cutoff = (now_wib() - timedelta(days=days)).isoformat()
        st, rows = supabase_request(
            "GET",
            f"/rest/v1/agent_run_logs?select=*&created_at=gte.{cutoff}&order=created_at.desc&limit={int(limit)}",
            role="service_role",
            env_path=self.env_path,
        )
        return rows if (st == 200 and isinstance(rows, list)) else []

    def get_next_pending_multipart_continuation(self) -> dict[str, Any] | None:
        """Anchor B-06: Cari cerita multi-part yang Part berikutnya belum diproduksi (prioritas di atas premis baru)."""
        candidates = self.list_recent_stories_full(days=30, limit=60)
        qualified_statuses = {"approved", "pending_human", "scheduled", "publishing", "published"}
        existing_pairs = {(str(s.get("story_code")), int(s.get("part_number") or 1)) for s in candidates}

        for st_row in sorted(candidates, key=lambda x: str(x.get("created_at") or "")):
            if str(st_row.get("status") or "") not in qualified_statuses:
                continue
            brief = st_row.get("brief_json") or {}
            if not isinstance(brief, dict):
                continue
            cur_part = int(st_row.get("part_number") or 1)
            total_parts = int(brief.get("total_parts") or cur_part)
            has_next = bool(brief.get("has_next_part") or (total_parts > cur_part))
            next_part = cur_part + 1
            scode = str(st_row.get("story_code") or "")
            if scode and has_next and (scode, next_part) not in existing_pairs:
                next_brief = dict(brief)
                next_brief["story_code"] = scode
                next_brief["part_number"] = next_part
                next_brief["has_next_part"] = next_part < total_parts
                return next_brief
        return None

    def cleanup_expired_published_slides(self) -> dict[str, Any]:
        """WP-1 #7: Bersihkan objek Storage HANYA dari fn_carousel_cleanup_candidates() (published > 7 hari)."""
        if self.offline:
            return {"candidates": 0, "deleted_objects": 0}
        st, rows = supabase_request(
            "POST",
            "/rest/v1/rpc/fn_carousel_cleanup_candidates",
            role="service_role",
            body={},
            env_path=self.env_path,
        )
        if st != 200 or not isinstance(rows, list) or not rows:
            return {"candidates": 0, "deleted_objects": 0}
        deleted = 0
        base_prefix = f"{get_supabase_base_url(self.env_path)}/storage/v1/object/public/carousel-slides/"
        for s_row in rows:
            assets = s_row.get("slide_assets") or {}
            prefixes: list[str] = []
            for r_key in ("9_16", "4_5"):
                for u in (assets.get(r_key) or []):
                    if isinstance(u, str) and u.startswith(base_prefix):
                        prefixes.append(u[len(base_prefix):])
            if prefixes:
                dc, _ = supabase_request(
                    "DELETE",
                    "/storage/v1/object/carousel-slides",
                    role="service_role",
                    body={"prefixes": prefixes},
                    env_path=self.env_path,
                )
                if dc in (200, 204):
                    deleted += len(prefixes)
        return {"candidates": len(rows), "deleted_objects": deleted}
