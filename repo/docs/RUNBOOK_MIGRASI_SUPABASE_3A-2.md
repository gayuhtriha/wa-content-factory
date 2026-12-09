# Runbook Migrasi Supabase — WP-3A-2 (untuk browser task)

**Tujuan:** menjalankan `supabase/schema.sql` (91 statement) ke proyek Supabase
live `kjnjwgteeubcljjcjbiw` lewat SQL Editor dashboard. Jalur ini dipilih
karena PostgREST tidak bisa menjalankan DDL, endpoint `/pg/query` sudah
tidak ada (404, diverifikasi 2026-12-05), Management API butuh PAT yang
tidak ada di serah terima, dan psql butuh database password yang belum
diserahkan.

## Berkas

- Sumber: `supabase/schema.sql` — 870 baris, 91 statement (pglast PARSE OK),
  MD5 `fa2c7a93a157f7a13b1eb6b698fad80e` (cocok dengan WP-IDR-1).
- Isi: 7 tabel, 9 index, 7 policy RLS (SELECT-only untuk `authenticated`),
  4 trigger `set_updated_at`, 6 fungsi (set_updated_at,
  fn_carousel_cleanup_candidates, 4× `rpc_*`), 2 view
  (`v_error_registry`, `v_token_cost_summary_idr`), 2 baris seed,
  publikasi Realtime (stories, system_config, agent_run_logs).
- Sifat: **idempoten** — aman dijalankan ulang (IF NOT EXISTS,
  DROP IF EXISTS + buat ulang, CREATE OR REPLACE, ON CONFLICT DO NOTHING).

## Prasyarat

- User sudah login ke Supabase Dashboard di browser yang dipakai task.
- Jangan menjalankan berkas lain, jangan mengubah isi `schema.sql`.

## Langkah (browser task)

1. Buka SQL Editor proyek:
   `https://supabase.com/dashboard/project/kjnjwgteeubcljjcjbiw/sql/new`
2. Klik **New query** (bila belum terbuka editor kosong).
3. Tempel SELURUH isi `supabase/schema.sql` ke editor.
   (Salin dari berkas di disk — jangan mengetik ulang, jangan meringkas.)
4. Klik **Run** (atau Ctrl+Enter). Tunggu sampai selesai — 91 statement
   biasanya selesai dalam beberapa detik.
5. Catat hasil yang tampil: pesan sukses (`Success. No rows returned`
   atau sejenisnya) ATAU pesan error apa pun **verbatim** (salin lengkap).

## Bila error

- Berhenti. Jangan mengulang buta dan jangan menjalankan sebagian berkas.
- Laporkan pesan error lengkap ke koordinator. Berkas ini idempotent,
  jadi perbaikan + jalankan ulang adalah jalur yang aman.

## Verifikasi sesudah migrasi (koordinator, bukan browser task)

Jalankan dari repo (butuh konektor custom.supabase + custom.supabase-anon
yang sudah terverifikasi):

```bash
python3 tools/test_supabase_security.py
```

Harapan: keluar dari prasyarat BLOCKED; bagian seed + anon + RPC
service-role lulus. Bagian authenticated tetap BLOCKED sampai JWT admin
tersedia (lihat state WP-3A-2).

Verifikasi tambahan (service-role):

```bash
python3 ~/workspace/custom-connectors/custom.supabase/bin/supabase.py rest-get "system_config?select=*"
# Harus 200 dengan 1 baris: autopilot_enabled=false,
# usd_to_idr_rate=16200.00, monthly_budget_cap_idr=150000.00
python3 ~/workspace/custom-connectors/custom.supabase/bin/supabase.py rest-get "stories?select=id&limit=1"
# Harus 200 dengan [] (tabel ada, masih kosong)
python3 ~/workspace/custom-connectors/custom.supabase/bin/supabase.py storage-buckets
# Harus memuat bucket carousel-slides (sudah dibuat WP-3A-2)
```

## Yang sudah selesai di WP-3A-2 (tidak perlu diulang)

- Bucket `carousel-slides` dibuat via Storage API (public, 5 MB,
  MIME image/jpeg + image/png) — terverifikasi 2026-12-05 16:56 WIB.
- Uji unggah: `slide-1.jpg` KAS-001 (1080×1350, 348.282 byte) → URL
  publik HTTP 200, MD5 unduhan sama dengan sumber → berkas uji dihapus
  (URL sesudah hapus 400). Bucket tetap ada.
- Skrip uji `tools/test_supabase_security.py` siap; jalan pra-migrasi
  keluar 2 (BLOCKED prasyarat) sesuai rancangan.
