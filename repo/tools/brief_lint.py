#!/usr/bin/env python3
"""Validator Deterministik Kelengkapan Brief Pra-Writer (Menutup Temuan G-06, Fase 3).

Memastikan `brief_json` dari `research-brief` memenuhi seluruh kontrak wajib
sebelum diteruskan ke `story-architect` dan `chat-writer`, sehingga tidak ada
siklus penulisan + QC yang terbuang akibat brief cacat:
  1. Field identitas & klasifikasi: `story_code`, `niche` (`mistis_pov` | `drama_detektif`),
     `category` (`explore` | `exploit` | `wildcard`), `title`, `topic_summary` (>= 20 karakter).
  2. Anchor A-08 (Bible Kontinuitas Tokoh): `characters` minimal 2 tokoh, wajib memuat
     peran `me` dan `them`, masing-masing wajib memiliki `name` dan `relationship`.
  3. Detail Detektif (`detective_detail` >= 10 karakter) sebagai jangkar bukti cerita.
  4. Konsistensi multi-part (`B-06`): bila `total_parts > part_number` atau
     `has_next_part == True`, pastikan `part_number >= 1` dan `series_code` tersedia.
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any

VALID_NICHES = frozenset({"mistis_pov", "drama_detektif"})
VALID_CATEGORIES = frozenset({"explore", "exploit", "wildcard"})


def validate_brief_dict(brief: Any) -> tuple[bool, list[str]]:
    """Validasi struktur `brief_json` secara deterministik; kembalikan (lolos, daftar_galat)."""
    errors: list[str] = []
    if not isinstance(brief, dict):
        return False, ["brief_json bukan objek JSON (dict)"]

    story_code = str(brief.get("story_code") or "").strip()
    if not story_code:
        errors.append("story_code kosong")

    niche = str(brief.get("niche") or "").strip()
    if niche not in VALID_NICHES:
        errors.append(f"niche '{niche}' tidak sah (wajib salah satu {sorted(VALID_NICHES)})")

    category = str(brief.get("category") or "explore").strip()
    if category not in VALID_CATEGORIES:
        errors.append(f"category '{category}' tidak sah (wajib salah satu {sorted(VALID_CATEGORIES)})")

    title = str(brief.get("title") or "").strip()
    if len(title) < 3:
        errors.append("title terlalu pendek (minimal 3 karakter)")

    summary = str(brief.get("topic_summary") or "").strip()
    if len(summary) < 20:
        errors.append("topic_summary terlalu pendek (minimal 20 karakter)")

    det_detail = str(brief.get("detective_detail") or "").strip()
    if len(det_detail) < 10:
        errors.append("detective_detail kosong/terlalu pendek (minimal 10 karakter)")

    chars = brief.get("characters")
    if not isinstance(chars, list) or len(chars) < 2:
        errors.append("characters wajib berupa array minimal 2 tokoh (me & them)")
    else:
        roles_seen: set[str] = set()
        for idx, ch in enumerate(chars):
            if not isinstance(ch, dict):
                errors.append(f"characters[{idx}] bukan objek")
                continue
            cname = str(ch.get("name") or "").strip()
            crole = str(ch.get("role") or "").strip()
            crel = str(ch.get("relationship") or "").strip()
            if not cname:
                errors.append(f"characters[{idx}].name kosong")
            if crole in ("me", "them"):
                roles_seen.add(crole)
            else:
                errors.append(f"characters[{idx}].role '{crole}' wajib 'me' atau 'them'")
            if not crel:
                errors.append(f"characters[{idx}].relationship wajib diisi (Anchor A-08)")
        if "me" not in roles_seen or "them" not in roles_seen:
            errors.append("characters wajib memiliki minimal satu peran 'me' dan satu peran 'them'")

    part_num = int(brief.get("part_number") or 1)
    total_parts = int(brief.get("total_parts") or part_num)
    has_next = bool(brief.get("has_next_part") or (total_parts > part_num))
    if part_num < 1:
        errors.append("part_number wajib >= 1")
    if has_next and not str(brief.get("series_code") or "").strip():
        errors.append("cerita multi-part (has_next_part=true) wajib memiliki series_code")

    return len(errors) == 0, errors


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Validator deterministik brief_json (G-06)")
    parser.add_argument("--brief", required=True, help="Path ke berkas JSON brief")
    args = parser.parse_args(argv)

    p = Path(args.brief)
    if not p.is_file():
        print(f"BERKAS TIDAK DITEMUKAN: {p}", file=sys.stderr)
        return 2
    try:
        data = json.loads(p.read_text(encoding="utf-8"))
    except Exception as exc:
        print(f"JSON TIDAK VALID: {exc}", file=sys.stderr)
        return 2

    ok, errs = validate_brief_dict(data)
    if ok:
        print("BRIEF_LINT PASS: 0 error")
        return 0
    print(f"BRIEF_LINT FAIL ({len(errs)} error):")
    for e in errs:
        print(f" - {e}")
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
