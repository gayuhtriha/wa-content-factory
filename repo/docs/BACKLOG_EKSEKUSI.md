# BACKLOG EKSEKUSI — Audit Gabungan Fase 1 + Komunikasi Antar Agen

**Tanggal eksekusi:** 1 Desember 2026
**Dasar perintah:** user memerintahkan semua temuan diberi tingkat
kegentingan **berdasarkan flow sistem**, lalu perbaikannya **dieksekusi
langsung** (izin eksekusi di dalam repo: dokumen, kontrak, skema SQL,
kode, samples).
**Sumber temuan:** `docs/AUDIT_FASE1.md` (42 temuan A/B/C/D + 19 item
"Perlu Keputusan"), `docs/SISTEM_KOMUNIKASI_AGEN.md` (12 flaw K-01..K-12
+ 4 item Perlu Keputusan), `docs/research/IDE_BANK.md` (6 ide).

**Flow acuan penjenjangan:**
Research Brief → Chat Writer → Quality Gate (teks) → Visual Evidence →
Renderer → Visual Authenticity QC → Social Media Officer → Growth
Analyst → kembali ke Research Brief. Agen pendukung (R&D, QA Frontend)
dan Orchestrator menopang seluruh flow.

## Definisi Tier

- **Tier 0 — Kritis-Flow:** menghentikan flow, mengorupsi data/status,
  berisiko publikasi salah/ganda, atau membuat output *pasti* gagal
  gerbang di hilir.
- **Tier 1 — Tinggi-Flow:** melemahkan gerbang kualitas atau loop umpan
  balik; cacat bisa lolos ke publikasi atau pembelajaran sistem macet.
- **Tier 2 — Sedang:** inkonsistensi antar dokumen/enum/skor, efisiensi,
  pengetahuan tersilo — tidak menghentikan flow hari ini, tetapi
  menimbulkan cacat berulang.
- **Tier 3 — Rendah:** kosmetik/dokumentasi.

Status: **DITERAPKAN** (perbaikan terpasang & terverifikasi) ·
**DITERAPKAN-AUDIT** (sudah diterapkan pada audit Fase 1, level
dokumen) · **TERTUNDA-Fase 3** (murni runtime/infrastruktur Fase 3,
tidak dipaksakan) · **GAGAL-BUTUH-KEPUTUSAN** (dikembalikan ke keadaan
semula setelah verifikasi gagal).

---

## Tier 0 — Kritis-Flow

| ID | Item | Status | Bukti eksekusi |
|----|------|--------|----------------|
| B-01 | Jalur render kanonis tunggal: **TheFake = utama** (otomasi browser per slide), HeyFake teks-murni, **microservice Node = renderer internal v2 = cadangan offline**, Zeoob dilarang — klaim disamakan di renderer-archivist, orchestrator, renderer/README, README, agents.json | DITERAPKAN | grep silang "mesin render UTAMA" hanya menunjuk TheFake; microservice selalu disebut "cadangan offline" |
| C-01 | Arah penyatuan renderer internal: microservice Node (template.js) adalah renderer internal kanonis; `tools/dry_render.py` dinyatakan harness dry-run lokal Fase 1 yang wajib mengikuti kontrak field yang sama (bukan jalur produksi) | DITERAPKAN | README renderer + renderer-archivist; field kedua renderer disamakan (D-01/D-02) |
| D-01 | Field durasi VN disatukan ke **`duration_seconds`** (integer); tampilan "M:SS" diturunkan kode. template.js + dry_render.py diubah; `duration` dihapus dari KAS-001 & contoh renderer/README | DITERAPKAN | grep `msg.duration`/`get("duration"` = 0 hasil di kode |
| D-02 | Field divider disatukan ke **`date_label`**; template.js & dry_render.py diubah; jalur mati `slide.date_label` dihapus dari template.js | DITERAPKAN | grep jalur lama = 0 hasil di kode |
| B-02 | template.js merender `conversation_history` di slide 1 (divider label riwayat + ekor riwayat + divider "Hari ini"), setara dry_render.py; indeks `reply_to` mencakup pesan riwayat; render.js menyembunyikan bubble riwayat terawal satu per satu bila meluber (divider ganda selalu dipertahankan) | DITERAPKAN | kode template.js/render.js; uji unit node pada buildSlideHtml KAS-001 |
| B-11 | Publikasi idempoten: `UNIQUE (story_uuid, platform)` di publish_logs + status klaim **`publishing`** pada stories + prosedur klaim & rekonsiliasi di social-media-officer | DITERAPKAN | schema.sql; dokumen Social Officer |
| A-05 (kontrak) | Schema: `content` pesan `deleted` hanya boleh `"Pesan ini telah dihapus"` atau kosong — isi asli terlarang di level kontrak | DITERAPKAN | script-schema.json (if/then deleted); uji negatif schema |

## Tier 1 — Tinggi-Flow

| ID | Item | Status | Bukti eksekusi |
|----|------|--------|----------------|
| B-03 | Validator deterministik di jalur render: render.js memvalidasi field wajib sebelum render (tanpa dependensi baru); template.js tidak lagi memakai default diam-diam untuk field wajib status bar / `duration_seconds` / `date_label` (melempar error → RENDER_FAILED) | DITERAPKAN | render.js `validateScriptBasics`; template.js throw pada field wajib hilang |
| C-02 + Ide 1 | **Lint pra-render deterministik** `tools/script_lint.py`: validasi JSON Schema + cek mekanis (timestamp monoton & bungkus tengah malam, status bar vs bubble terakhir, baterai tak naik & anti pola mekanis, bubble/slide 4–7 & slide 6–8, bubble image ≤ budget, kuota typo 1–2 + koreksi `*` berurutan, `reply_to` ada & target valid, hukum centang monoton, frasa daftar hitam harfiah, hook ≤ 12 kata, riwayat established, `image_brief_id` bebas kata kunci wajib) | DITERAPKAN | `python3 tools/script_lint.py` pada KAS-001: LULUS (lihat ringkasan verifikasi) |
| B-04 (lanjutan) | Rubrik jangkar sub-skor Quality Gate (deskripsi perilaku 50/70/85/95 per komponen bahasa/teknis/retensi) | DITERAPKAN | quality-gate.md bagian "Rubrik Jangkar Sub-Skor" |
| B-07 + D-05 | Model status lengkap & satu ejaan: enum status kanonis 15 nilai (tambah `visual_qc`, `approved`, `publishing`; status cerita `render_failed` huruf kecil — `RENDER_FAILED` hanya kode respons API renderer) + CHECK constraint status/niche/category/platform/step_status di SQL | DITERAPKAN | schema.sql; orchestrator/social/renderer/visual-qc/quality-gate/agents.json disamakan |
| B-12 | Jalur baca Space live diputuskan: **policy SELECT khusus peran `authenticated`** (read-only) untuk stories/system_config/growth_memory/agent_run_logs + Supabase Auth admin; semua tulis tetap backend service_role; `SUPABASE_ANON_KEY` ditambahkan ke checklist Fase 2 | DITERAPKAN | schema.sql (4 CREATE POLICY); docs/FASE2_CHECKLIST.md |
| B-13 (kode) | Placeholder foto bukti = **RENDER_FAILED** di kode renderer, kecuali mode dry-run eksplisit (`dry_run: true` pada payload / env `ALLOW_PLACEHOLDER_EVIDENCE=1`) | DITERAPKAN | render.js prepareEvidence/renderCarousel; server.js meneruskan flag |
| B-14 | Struktur `stories.qc_notes = { "text_qc": {...}, "visual_qc": {...} }` + aturan merge: tiap agen hanya menulis kuncinya | DITERAPKAN | quality-gate.md, visual-authenticity-qc.md, agents.json, komentar schema.sql |
| B-05 | Satuan cap publikasi disatukan: `max_posts_per_day` = **cerita terbit per hari**, dihitung `COUNT(DISTINCT story_uuid)` dari publish_logs hari berjalan (WIB) | DITERAPKAN | social-media-officer.md aturan 1; orchestrator.md; komentar schema.sql |
| A-09 (kontrak) | Schema: `missed_call` dilarang membawa `read_status`; `voice_note` WAJIB `duration_seconds` | DITERAPKAN | script-schema.json; uji negatif schema |
| A-01 | Hukum centang monoton (dokumen + KAS-001) | DITERAPKAN-AUDIT | juga ditegakkan script_lint.py |
| A-02 | Aturan lewat tengah malam (dokumen) | DITERAPKAN-AUDIT | juga ditegakkan script_lint.py |
| B-06 | Antrean Part lanjutan wajib sebelum premis baru (dokumen orchestrator) | DITERAPKAN-AUDIT | — |
| B-15 | Cek jumlah bubble image di Quality Gate (dokumen) | DITERAPKAN-AUDIT | juga ditegakkan script_lint.py |
| C-01 (ikon) | Centang template.js diganti glyph `✓✓` → SVG inline; pratinjau quote bebas emoji (📷/🎤/📞 → label teks) — menutup kontradiksi klaim "semua ikon SVG" & cek keras visual #8 | DITERAPKAN | template.js ticksHtml/previewOfMessage |
| K-01/K-02/K-03/K-09/K-11/K-12 | Protokol komunikasi sebaya: amplop standar, matriks routing, aturan anti-chaos (sudah diterapkan pada dokumen komunikasi) | DITERAPKAN-AUDIT | docs/SISTEM_KOMUNIKASI_AGEN.md |
| K-04/K-08 (prosedural) | Kewajiban baca-di-awal-run & penanda kedaluwarsa prosedural: Orchestrator membaca log komunikasi di awal run terjadwal; pesan melewati BATAS TANGGAPAN ditandai KEDALUWARSA pada tinjauan berikutnya dan dieskalasi | DITERAPKAN | orchestrator.md; SISTEM_KOMUNIKASI_AGEN.md B.5/B.6 |
| Kom-1 | Tabel **`agent_messages`** di schema.sql sesuai desain dokumen komunikasi (kolom amplop + status pesan + CHECK + index + RLS) | DITERAPKAN | schema.sql tabel 6 |
| Kom-2/Kom-3 | Otomasi penjadwalan & pembacaan pesan oleh runtime; penegakan SLA terprogram | TERTUNDA-Fase 3 | murni runtime Fase 3; sisi proseduralnya diterapkan (K-04/K-08) |
| Kom-4 | Tampilan percakapan agen di Mission Control | TERTUNDA-Fase 3 | domain Agen QA Frontend; menunggu tabel agent_messages live |

## Tier 2 — Sedang

| ID | Item | Status | Bukti eksekusi |
|----|------|--------|----------------|
| A-03 | Aturan anti pola mekanis (dokumen) | DITERAPKAN-AUDIT | peringatan anti-mekanis juga di script_lint.py |
| A-04 | Uji pantulan pemotret (dokumen visual-evidence) | DITERAPKAN-AUDIT | — |
| A-06 | Patokan isi VN ±2–3 kata/detik (dokumen writer) | DITERAPKAN-AUDIT | — |
| A-10 | Seed wallpaper dry_render dikunci **per cerita** (`story_id`), bukan per slide | DITERAPKAN | tools/dry_render.py render_slide |
| B-08 | Prosedur reaktivasi DLQ manual (dokumen) | DITERAPKAN-AUDIT | — |
| B-09 | Definisi anomaly 0-view pada metrics_24h jatuh tempo (dokumen) | DITERAPKAN-AUDIT | — |
| B-09 (lanjutan) | Metrik dini (< 24 jam) khusus deteksi anomaly | TERTUNDA-Fase 3 | butuh runtime penarikan metrik platform |
| B-10 | Penegakan portofolio terhitung 7 hari/14 cerita (dokumen) | DITERAPKAN-AUDIT | — |
| B-16 | Klasifikasi cacat visual: deterministik-platform (tanpa retry, eskalasi perbaikan template) vs stokastik-render (layak retry maks 2) | DITERAPKAN | visual-authenticity-qc.md bagian klasifikasi cacat |
| C-03 (sebagian) | Mode audit-delta Quality Gate untuk putaran revisi (nilai delta + regresi tetangga saja) | DITERAPKAN | quality-gate.md |
| C-03 (sisa) | Ekstraksi blok logging bersama saat prompt dirakit | TERTUNDA-Fase 3 | menyentuh perakitan runtime prompt |
| D-03 | `image_brief_id` = deskripsi adegan saja; prompt final + daftar terlarang milik tunggal Visual Evidence; KAS-001 m15 dibersihkan dari kata kunci wajib | DITERAPKAN | schema (deskripsi), chat-writer.md, visual-evidence.md, KAS-001 |
| D-04 | Skor visual disamakan maknanya: alat terprogram (visual_qc.py) pemilik cek keras terprogram & melaporkan `programmatic_check_score` (persentase cek lolos, prasyarat biner); `visual_score` agen tetap berbobot 30/25/20/25 ambang 90 — dua angka, dua nama, tidak tertukar. Alat ditambah cek data riwayat slide 1 & kesesuaian jumlah slide | DITERAPKAN | tools/visual_qc.py; visual-authenticity-qc.md |
| D-06 | Jumlah slide 6–8 ditegakkan validator terprogram (bukan LLM) | DITERAPKAN | script_lint.py (via C-02) |
| D-07 | Sumber kebenaran caption: kolom `stories.caption_sosmed`/`first_comment` (disalin dari script saat teks APPROVED); script = arsip | DITERAPKAN | quality-gate.md; social-media-officer.md; komentar schema.sql |
| D-08 | Model niche: Research Brief memilih niche **per cerita** mengikuti portofolio; `system_config.active_niche` menjadi override manual (`'auto'` = bebas memilih; nilai niche = paksa niche itu) | DITERAPKAN | schema.sql (default 'auto' + CHECK); research-brief.md; orchestrator.md |
| D-09 | Schema `signal_bars` maximum 5 → **4** | DITERAPKAN | script-schema.json |
| D-10 | Jam tayang default mistis_pov digeser ke **23:10 / 23:55 WIB** (≥ jam cerita terakhir KAS-001 23:50 untuk slot kedua; tidak lagi "dari masa depan"); Growth Analyst boleh menggeser lagi hanya dengan bukti ≥ 5 post | DITERAPKAN | schema.sql seed growth_memory; social-media-officer.md |
| A-08 | Field `relationship` pada format brief (characters[]) + aturan Writer: panggilan/sebutan konsisten dengan relasi itu | DITERAPKAN | research-brief.md; chat-writer.md |
| K-05/K-06/K-07/K-10 | Pembelajaran & umpan balik sebaya (LEARNING_SHARE broadcast, jalur langsung Growth → Writer/Brief, agregasi pola di R&D) — protokol sudah diterapkan; penegakan runtime-nya Fase 3 | DITERAPKAN-AUDIT | docs/SISTEM_KOMUNIKASI_AGEN.md |
| Ide 2 | Perencana kepadatan slide otomatis | TERTUNDA | butuh tabel tinggi bubble terukur per renderer kanonis; lint sudah menolak slide di luar 4–7 bubble sebagai pengaman awal |
| Ide 3 | Set regresi emas | DITERAPKAN (sebagian) | KAS-001 dibekukan sebagai fixture: script_lint + validasi schema + dry render + visual_qc wajib lolos setiap perubahan kontrak/renderer (dicatat di IDE_BANK) |
| Ide 5 | Bible kontinuitas serial | DITERAPKAN (sebagian) | field `relationship` + voice_style per tokoh di brief (A-08); kartu tokoh lintas episode penuh = pengembangan lanjutan R&D |
| Ide 4 / Ide 6 | Panen komentar sebagai QC; uji A/B hook slide 1 | TERTUNDA-Fase 4 | butuh data publikasi & komentar nyata |

## Tier 3 — Rendah

| ID | Item | Status | Bukti eksekusi |
|----|------|--------|----------------|
| A-07 | Cek akurasi hook di QC (dokumen) | DITERAPKAN-AUDIT | — |
| C-04 | Prosedur TheFake satu sesi untuk semua slide (dokumen) | DITERAPKAN-AUDIT | — |
| D-11 | Visual Authenticity QC masuk tabel agen README (audit) + kini juga masuk diagram arsitektur | DITERAPKAN | README.md |
| D-12 | Wording jeda Part 8–18 jam diperjelas (dokumen) | DITERAPKAN-AUDIT | — |
| DOC-1 | README: jumlah tabel 5 → 6 (agent_messages), daftar file struktur repo dilengkapi (semua agen, docs, tools) | DITERAPKAN | README.md |

---

## Ringkasan Verifikasi (Langkah 3) — dijalankan pada keadaan repo final

| # | Verifikasi | Hasil persis |
|---|-----------|--------------|
| 1 | `agents/agents.json` parse JSON | valid (11 agen) |
| 2 | KAS-001 vs `script-schema.json` baru (jsonschema Draft 2020-12) | **0 error** |
| 3 | Uji negatif schema (6 skenario) | masing-masing tepat **1 error**: first_contact tanpa reason; established tanpa history; voice_note tanpa duration_seconds; missed_call dengan read_status; deleted berisi isi asli; signal_bars = 5 |
| 4 | `node --check` template.js, render.js, server.js | **3/3 OK** |
| 5 | Uji unit template.js (buildSlideHtml atas KAS-001) | **8/8 PASS**: divider "Kemarin", divider "Hari ini", bubble riwayat tampil, kelas hist-msg, hook overlay, durasi VN "0:07" dari duration_seconds, centang SVG tanpa glyph, 3 uji negatif melempar error |
| 6 | `python3 -m py_compile` dry_render.py, visual_qc.py, script_lint.py | **3/3 OK** |
| 7 | `tools/script_lint.py` pada KAS-001 | **LULUS — 0 error, 0 peringatan** (exit 0); uji negatif lint (baterai naik + centang mundur): GAGAL dengan tepat 2 error (exit 1) |
| 8 | `tools/dry_render.py` render ulang KAS-001 | **12/12 file LOLOS** (6 master 1080x1920, 723.939–802.971 byte; 6 IG 1080x1350, 298.777–348.282 byte) |
| 9 | `tools/visual_qc.py` | **PASS — 56/56 cek, programmatic_check_score 100,0** (54 cek piksel + 2 cek data baru) |
| 10 | Grep silang konvensi lama | `msg.duration`, `get("duration"`, `slide.date_label` di kode: **0 temuan**; `"duration":` di KAS-001 & renderer/README: **0**; frasa jalur lama microservice-utama: **0**; `RENDER_FAILED` tersisa hanya dalam konteks kode respons API (dinyatakan eksplisit) |
| 11 | Konsistensi statis schema.sql | enum status **15 nilai identik** dengan orchestrator.md (0 hilang); `UNIQUE (story_uuid, platform)` ada; tabel `agent_messages` ada; **4** policy SELECT `authenticated`; default mistis 23:10/23:55 terpasang; `active_niche` default `'auto'` |

Catatan batas verifikasi (jujur): render end-to-end microservice Node
(Playwright + Sharp) TIDAK dijalankan — `renderer/` tidak memiliki
`node_modules` di mesin ini (keadaan sejak Fase 1, bukan akibat
eksekusi ini). Yang terverifikasi untuk jalur Node adalah sintaks
(`node --check`), logika template murni (uji unit 8/8), dan aturan
validasi deterministik yang sama dengan lint yang lulus. Render nyata
yang terverifikasi penuh adalah harness dry-run PIL + visual_qc.

Perubahan data contoh yang menyertai eksekusi: KAS-001 — m15
`image_brief_id` ditulis ulang menjadi deskripsi adegan (D-03); m27
field ganda `duration` dihapus; baterai divariasikan 42/41/41/39/38/36
mengikuti aturan anti pola mekanis A-03 (agar lulus peringatan
lint-nya sendiri). Backup pra-eksekusi: `/tmp/wacf_backup_pre_exec`.

## Rekap Status

Total **55 baris backlog** (Tier 0: 7, Tier 1: 19, Tier 2: 24,
Tier 3: 5):

- **47 DITERAPKAN** (termasuk yang sudah diterapkan saat audit dan
  dikonfirmasi ulang di sini),
- **2 DITERAPKAN-SEBAGIAN** (Ide 3 set regresi emas — fixture KAS-001;
  Ide 5 bible kontinuitas — fondasi `relationship`),
- **6 TERTUNDA** dengan alasan fase/bukti, bukan kegagalan: Kom-2/Kom-3
  & Kom-4 (runtime & tampilan Fase 3), B-09 lanjutan & C-03 sisa
  (ekstraksi mekanis Fase 3), Ide 2 (butuh tabel tinggi terukur
  renderer produksi), Ide 4 & Ide 6 (butuh publikasi nyata Fase 4),
- **0 GAGAL-BUTUH-KEPUTUSAN** — tidak ada item yang dikembalikan ke
  keadaan semula; semua verifikasi lulus.

---

## Adendum Audit Sistem Penuh (2026-12-02) — status yang berubah SESUDAH backlog ini

Catatan audit (dokumen induk: `docs/AUDIT_SISTEM_PENUH_2026-12-02.md`).
Baris-baris di atas adalah catatan historis per 1 Desember 2026 dan
**tidak ditulis ulang**; yang berubah sejak itu:

- **Ide 2 (perencana kepadatan slide) kini DITERAPKAN** (2026-12-02):
  `tools/slide_planner.mjs` dibangun dan terverifikasi — alasan
  TERTUNDA-nya ("butuh tabel tinggi terukur") gugur karena planner
  mengukur tinggi teks langsung via Satori. Rekap TERTUNDA efektif
  turun 6 → 5.
- **Angka verifikasi di backlog ini adalah potret 1 Desember:**
  `visual_qc` kini **PASS 92/92** (dulu 56/56), KAS-001 kini
  **10 slide inti / 56 pesan** (dulu 6 slide), dry render kini
  20 berkas (dulu 12/12). Angka lama tetap benar untuk tanggalnya.
- **Deskripsi rentang slide pada baris C-02 dan D-06 sudah tersusul**
  riset jumlah slide 2026-12-02: lint kini menegakkan inti 8–12
  slide + ekstensi IG 10–14 (bukan lagi bubble/slide 4–7 dan
  6–8 slide).
