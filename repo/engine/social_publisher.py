#!/usr/bin/env python3
"""Penerbit Idempoten Multi-Platform (Instagram, Threads, TikTok) — Anchor A7 & B-11.

Menegakkan:
  - Klaim idempoten `UNIQUE (story_uuid, platform)` dengan `publish_status = 'claimed'`
    sebelum panggilan API keluar agar tidak pernah ada publikasi ganda.
  - Sumber kebenaran caption dari kolom `stories.caption_sosmed` & `stories.first_comment` (D-07).
  - Penahanan aman bila kanal sedang kena Anomaly Pause (Anchor A6) atau kredensial
    Gelombang 3C belum dipasang.
"""
from __future__ import annotations

import json
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parent.parent
TOOLS_DIR = REPO_ROOT / "tools"
if str(TOOLS_DIR) not in sys.path:
    sys.path.insert(0, str(TOOLS_DIR))

from env_loader import NoRedirect, USER_AGENT, get_env, supabase_request  # noqa: E402
from engine.supabase_db import SupabaseRepository  # noqa: E402


class SocialMediaPublisher:
    """Agen 7a: Social Media Officer — eksekutor publikasi idempoten 3 kanal."""

    def __init__(self, repo: SupabaseRepository, env_path: str | Path | None = None) -> None:
        self.repo = repo
        self.env_path = str(env_path) if env_path else None

    def _has_channel_credentials(self, platform: str) -> bool:
        if platform == "instagram":
            return bool(
                get_env("IG_ACCESS_TOKEN", "", env_path=self.env_path)
                and get_env("IG_USER_ID", "", env_path=self.env_path)
            )
        if platform == "threads":
            return bool(
                get_env("THREADS_ACCESS_TOKEN", "", env_path=self.env_path)
                and get_env("THREADS_USER_ID", "", env_path=self.env_path)
            )
        if platform == "tiktok":
            return bool(get_env("TIKTOK_ACCESS_TOKEN", "", env_path=self.env_path))
        return False

    def _claim_publish_slot(self, story_uuid: str, platform: str) -> tuple[bool, dict[str, Any] | None]:
        """Klaim baris publish_logs (story_uuid, platform) secara idempoten."""
        if self.repo.is_offline:
            for r in self.repo.offline.publish_logs:
                if r["story_uuid"] == story_uuid and r["platform"] == platform:
                    if r["publish_status"] in ("claimed", "published"):
                        return False, r
            row = {
                "story_uuid": story_uuid,
                "platform": platform,
                "publish_status": "claimed",
                "post_id": None,
                "permalink": None,
            }
            self.repo.offline.publish_logs.append(row)
            return True, row

        st, existing = supabase_request(
            "GET",
            f"/rest/v1/publish_logs?story_uuid=eq.{story_uuid}&platform=eq.{platform}&select=*&limit=1",
            role="service_role",
            env_path=self.env_path,
        )
        if st == 200 and isinstance(existing, list) and existing:
            row = existing[0]
            if row.get("publish_status") in ("published", "claimed", "failed_permanent"):
                return False, row
            # Rekonsiliasi retryable
            st_upd, upd = supabase_request(
                "PATCH",
                f"/rest/v1/publish_logs?id=eq.{row['id']}&publish_status=eq.failed_retryable",
                role="service_role",
                body={"publish_status": "claimed"},
                prefer="return=representation",
                env_path=self.env_path,
            )
            return (st_upd == 200 and bool(upd)), (upd[0] if isinstance(upd, list) and upd else row)

        st_ins, created = supabase_request(
            "POST",
            "/rest/v1/publish_logs",
            role="service_role",
            body={"story_uuid": story_uuid, "platform": platform, "publish_status": "claimed"},
            prefer="return=representation",
            env_path=self.env_path,
        )
        if st_ins in (200, 201) and isinstance(created, list) and created:
            return True, created[0]
        return False, None

    def _post_json(self, url: str, body: dict[str, Any], headers: dict[str, str]) -> dict[str, Any]:
        req = urllib.request.Request(
            url,
            data=json.dumps(body, ensure_ascii=False).encode("utf-8"),
            headers={**headers, "Content-Type": "application/json", "User-Agent": USER_AGENT},
            method="POST",
        )
        with urllib.request.build_opener(NoRedirect()).open(req, timeout=60) as resp:
            return json.loads(resp.read().decode("utf-8"))

    def publish_story_to_channels(
        self,
        story: dict[str, Any],
        *,
        paused_platforms: list[str] | None = None,
        dry_run: bool = False,
    ) -> dict[str, Any]:
        paused = set(paused_platforms or [])
        story_uuid = story["id"]
        caption = str(story.get("caption_sosmed") or "")
        first_comment = str(story.get("first_comment") or "")
        assets = story.get("slide_assets") or {}
        urls_4_5 = list(assets.get("4_5") or story.get("public_image_urls") or [])
        urls_9_16 = list(assets.get("9_16") or urls_4_5)

        outcomes: dict[str, Any] = {}
        for platform in ("instagram", "threads", "tiktok"):
            if platform in paused:
                outcomes[platform] = {"status": "skipped_anomaly_pause"}
                continue
            if not dry_run and not self._has_channel_credentials(platform):
                outcomes[platform] = {"status": "held_awaiting_wave_3c_credentials"}
                continue

            claimed, slot = self._claim_publish_slot(story_uuid, platform)
            if not claimed:
                outcomes[platform] = {
                    "status": "skipped_idempotent",
                    "existing_status": (slot or {}).get("publish_status"),
                }
                continue

            if dry_run:
                if slot is not None:
                    slot["publish_status"] = "published"
                    slot["post_id"] = f"DRY-{platform.upper()}-{story['story_code']}"
                outcomes[platform] = {
                    "status": "published_dry_run",
                    "slides_count": len(urls_9_16 if platform == "tiktok" else urls_4_5),
                }
                continue

            try:
                post_id = self._execute_live_publish(
                    platform=platform,
                    caption=caption,
                    first_comment=first_comment,
                    slide_urls=(urls_9_16 if platform == "tiktok" else urls_4_5),
                )
                if slot and slot.get("id"):
                    supabase_request(
                        "PATCH",
                        f"/rest/v1/publish_logs?id=eq.{slot['id']}",
                        role="service_role",
                        body={"publish_status": "published", "post_id": post_id},
                        env_path=self.env_path,
                    )
                outcomes[platform] = {"status": "published", "post_id": post_id}
            except Exception as exc:
                if slot and slot.get("id"):
                    supabase_request(
                        "PATCH",
                        f"/rest/v1/publish_logs?id=eq.{slot['id']}",
                        role="service_role",
                        body={"publish_status": "failed_retryable", "last_error": str(exc)[:400]},
                        env_path=self.env_path,
                    )
                outcomes[platform] = {"status": "failed_retryable", "error": str(exc)[:240]}
        return outcomes

    def _execute_live_publish(
        self,
        *,
        platform: str,
        caption: str,
        first_comment: str,
        slide_urls: list[str],
    ) -> str:
        if not slide_urls:
            raise RuntimeError(f"Daftar URL slide kosong untuk {platform}")

        if platform == "instagram":
            token = get_env("IG_ACCESS_TOKEN", "", env_path=self.env_path)
            uid = get_env("IG_USER_ID", "", env_path=self.env_path)
            host = get_env("IG_GRAPH_HOST", "https://graph.instagram.com/v21.0", env_path=self.env_path).rstrip("/")
            auth_h = {"Authorization": f"Bearer {token}"}
            child_ids: list[str] = []
            for u in slide_urls[:14]:
                res = self._post_json(f"{host}/{uid}/media", {"image_url": u, "is_carousel_item": True}, auth_h)
                child_ids.append(str(res["id"]))
            parent = self._post_json(
                f"{host}/{uid}/media",
                {"media_type": "CAROUSEL", "children": ",".join(child_ids), "caption": caption},
                auth_h,
            )
            published = self._post_json(
                f"{host}/{uid}/media_publish", {"creation_id": str(parent["id"])}, auth_h
            )
            media_id = str(published["id"])
            if first_comment.strip():
                try:
                    self._post_json(f"{host}/{media_id}/comments", {"message": first_comment}, auth_h)
                except Exception:
                    pass
            return media_id

        if platform == "threads":
            token = get_env("THREADS_ACCESS_TOKEN", "", env_path=self.env_path)
            uid = get_env("THREADS_USER_ID", "", env_path=self.env_path)
            host = "https://graph.threads.net/v1.0"
            auth_h = {"Authorization": f"Bearer {token}"}
            child_ids = []
            for u in slide_urls[:14]:
                res = self._post_json(
                    f"{host}/{uid}/threads",
                    {"media_type": "IMAGE", "image_url": u, "is_carousel_item": True},
                    auth_h,
                )
                child_ids.append(str(res["id"]))
            parent = self._post_json(
                f"{host}/{uid}/threads",
                {"media_type": "CAROUSEL", "children": ",".join(child_ids), "text": caption[:500]},
                auth_h,
            )
            published = self._post_json(
                f"{host}/{uid}/threads_publish", {"creation_id": str(parent["id"])}, auth_h
            )
            return str(published["id"])

        if platform == "tiktok":
            token = get_env("TIKTOK_ACCESS_TOKEN", "", env_path=self.env_path)
            res = self._post_json(
                "https://open.tiktokapis.com/v2/post/publish/content/init/",
                {
                    "post_info": {
                        "title": caption[:90],
                        "description": caption[:2000],
                        "privacy_level": "SELF_ONLY",
                        "auto_add_music": True,
                    },
                    "source_info": {
                        "source": "PULL_FROM_URL",
                        "photo_cover_index": 0,
                        "photo_images": slide_urls[:13],
                    },
                    "post_mode": "MEDIA_UPLOAD",
                    "media_type": "PHOTO",
                },
                {"Authorization": f"Bearer {token}"},
            )
            return str(((res.get("data") or {}).get("publish_id")) or "tiktok-init-ok")

        raise ValueError(f"Platform tidak didukung: {platform}")
