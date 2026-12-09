# WA Content Factory — Autonomous Closed-Loop WhatsApp Storytelling

Sistem multi-agen 100% otomatis untuk memproduksi, merender, mengarsipkan,
mempublikasikan, dan mengoptimalkan konten carousel storytelling berformat
tangkapan layar chat WhatsApp (Bahasa Indonesia natural) untuk:

- **TikTok Photo Mode** — 1080x1920 (9:16)
- **Instagram Carousel** — 1080x1350 (4:5)

Dilengkapi Interactive Mission Control Space untuk pemantauan real-time dan
kendali autopilot.

**Niche utama**

1. **Mistis POV Real-Time** (`mistis_pov`) — horor *found-footage*, percakapan
   seolah terjadi langsung pukul 23.00–03.00 WIB.
2. **Drama Detektif / Curhat Bukti Chat** (`drama_detektif`) — konflik
   sehari-hari yang terbongkar lewat detail kecil realistis (struk, refleksi,
   foto diam-diam, riwayat lokasi), bukan dialog klise sinetron.

## Prinsip Operasional (Tetap)

Prinsip dari pemilik proyek — berlaku permanen untuk semua agen dan semua
keputusan teknis di repo ini:

1. **Standar kualitas terus dinaikkan.** Setiap temuan cacat baru dari uji
   lapangan atau QC menjadi **cek permanen** di Quality Gate / Visual
   Authenticity QC — bukan perbaikan sekali jalan yang hilang di cerita
   berikutnya.
2. **Di antara opsi yang lolos standar kualitas tertinggi, selalu pilih
   yang TERMURAH, lalu yang TERCEPAT.** Jalur gratis adalah default untuk
   render, alat bantu, dan eksekusi.
3. **Eskalasi berbayar hanya sebagai jalan terakhir yang terbukti.** Naik
   ke opsi berbayar hanya bila jalur gratis/termurah **gagal gerbang
   kualitas** dan manfaat berbayarnya **terbukti terukur**; setiap
   keputusan seperti itu wajib dicatat alasannya di dokumen/log terkait.
4. **Semua pembelajaran ditulis kembali.** Setiap uji alat baru —
   kelebihan, jebakan prosedural, dan batasnya — dicatat ke dokumen agen
   yang terkait, agar pengetahuan tidak hilang antar sesi dan standar
   berikutnya selalu mulai dari titik tertinggi yang pernah dicapai.

## Arsitektur

```
                 ┌─────────────────────────────────────────────┐
                 │            Supabase (Shared Memory)          │
                 │  system_config · growth_memory · stories     │
                 │  publish_logs · agent_run_logs · Storage     │
                 │  agent_messages (pesan antar-agen)           │
                 └───────────────▲───────────────▲─────────────┘
                                 │               │
   06:00 WIB produksi            │               │  23:00 WIB + mingguan
   ┌─────────────────────────────┴───┐       ┌───┴──────────────────┐
   │  1 Orchestrator                │       │  7b Growth Analyst    │
   │    └─ 2 Research Brief         │       │     (metrik 24h/72h,  │
   │    └─ 3 Chat Writer → Lint     │       │      update memory)   │
   │       (script_lint.py) ⇄ 4 QC  │       └───────────▲──────────┘
   │    └─ 5 Visual Evidence        │                   │ publish_logs
   │    └─ 6 Renderer & Archivist   │
   │       → 4b Visual QC (sub-gate)│
   └────────────────┬───────────────┘       ┌───────────┴──────────┐
                    │ tiap 3 jam cek        │  7a Social Media      │
                    └──────────────────────▶│     Officer (IG/TikTok)│
                                            └──────────────────────┘
                              Closed-loop: Growth Analyst memperbarui
                              growth_memory → dibaca Research Brief
                              pada siklus berikutnya.
```

- **Database & Storage:** Supabase (PostgreSQL + Storage bucket publik
  `carousel-slides`, Realtime untuk `stories`, `system_config`,
  `agent_run_logs`).
- **Mesin Render (jalur kanonis, B-01):** TheFake adalah mesin UTAMA
  (otomasi browser per slide; Android asli, tanpa watermark, gratis);
  HeyFake alternatif khusus cerita teks-murni; **Renderer Microservice
  (`renderer/`: Node.js 20+ + Express + Playwright Chromium + Sharp,
  endpoint `POST /render-carousel` berproteksi header `X-API-Key`)
  adalah renderer internal v2 — CADANGAN OFFLINE**, bukan jalur utama.
  Zeoob dilarang. UI chat WhatsApp tidak pernah dibuat dengan Image AI.
- **Model AI:** Gemini API (riset + penulisan + QC + Growth Analyst) dan
  Nano Banana Pro via Gemini API (foto bukti `Visual Evidence` saja).
- **Arsip:** Google Drive `/Content_Factory/Assets/{YYYY-MM}/...` dan
  laporan di `/Content_Factory/Reports/`.
- **Notifikasi & Approval:** Telegram (preview + tombol Approval 1-Klik
  selama mode kalibrasi).
- **Dashboard:** Mission Control Space (HTML + Tailwind, satu berkas) — 4 tab:
  Live Workflow, Pipeline & Preview, Growth Brain, System Control.

## Agen — 9 Pipeline + 2 Pendukung

| # | Agen | File Prompt | Peran ringkas |
|---|------|-------------|---------------|
| 1 | Orchestrator | `agents/orchestrator.md` | Jadwal cron, routing, retry, circuit breaker, notifikasi Telegram |
| 2 | Research Brief | `agents/research-brief.md` | Riset premis dari `growth_memory`, rasio 70/20/10, output JSON Brief |
| 3 | Chat Writer | `agents/chat-writer.md` | Mengubah Brief → Script JSON chat WA natural, inti 8–12 slide + ekstensi IG (riset 2026-12-02) |
| 4 | Quality Gate | `agents/quality-gate.md` | Audit anti-AI, skor 35/25/40, lulus >= 85 |
| 4b | Visual Authenticity QC | `agents/visual-authenticity-qc.md` | Sub-gate visual WAJIB pasca-render: 11 cek keras (1 khusus paket HeyFake) + skor >= 90; APPROVED akhir = teks + VISUAL_PASS |
| 5 | Visual Evidence | `agents/visual-evidence.md` | Prompt foto bukti amatir HP Indonesia via Nano Banana Pro |
| 6 | Renderer & Archivist | `agents/renderer-archivist.md` | Render via jalur kanonis (TheFake utama; microservice internal = cadangan offline) → JPG 2 ukuran, arsip Drive + Supabase Storage |
| 7a | Social Media Officer | `agents/social-media-officer.md` | Publikasi IG/TikTok, jeda part, `first_comment`, `publish_logs` |
| 7b | Growth Analyst | `agents/growth-analyst.md` | Metrik 24h/72h, update `growth_memory`, laporan mingguan |

**Agen pendukung (di luar pipeline produksi per cerita)**

| # | Agen | File Prompt | Peran ringkas |
|---|------|-------------|---------------|
| 10 | System Research & Development | `agents/system-research-development.md` | Riset alat/cara terbaru & termurah (protokol uji head-to-head wajib + biaya rupiah/cerita), audit sistem berkala (ringan mingguan, penuh bulanan), analisis pola kegagalan → cek/aturan permanen, menulis balik pembelajaran ke dokumen agen lain |
| 11 | Frontend QA & UI/UX | `agents/frontend-qa-uiux.md` | QA tester & developer frontend Space Mission Control: uji fungsional menyeluruh semua elemen interaktif (protokol tertulis + cross-check `data-action`, nol `onclick` inline), optimasi UI/UX standar user (calm, simple, terstruktur, engaging, tanpa emoji), eksekusi langsung masukan frontend terbukti dari agen lain, uji regresi wajib tiap perubahan |

Manifest orkestrasi mesin: `agents/agents.json`.
Kontrak Script JSON: `contracts/script-schema.json`.

**Komunikasi antar agen:** selain alur hub-and-spoke lewat Orchestrator
di atas, semua agen juga terhubung sebaya lewat protokol resmi di
`docs/SISTEM_KOMUNIKASI_AGEN.md` — satu amplop pesan standar
(PROPOSAL / PROBLEM_REPORT / SOLUTION_OFFER / RECOMMENDATION /
HELP_REQUEST / LEARNING_SHARE / DECISION_NEEDED), matriks routing per
spesialisasi, kewajiban menanggapi, dan aturan anti-chaos (maks. 2
hop; kontrak/skema/aturan bisnis selalu naik ke user). Semua pesan
tercatat di satu log bersama: `docs/research/KOMUNIKASI_LOG.md`.
Metadata jalurnya juga ada di kunci `comms` tiap agen di
`agents/agents.json`.

**Aturan logging wajib:** setiap agen mencatat ke `agent_run_logs` pada
status `started`, `completed`, `retrying`, dan `failed` (dengan
`agent_name`, `story_code`/`story_uuid`, `attempt_number`, ringkasan
input/output, `duration_ms`, `cost_estimate_usd`).

## Cara Jalan Fase 1 (Tanpa API Key)

Fase 1 tidak membutuhkan kredensial apa pun:

1. **Struktur repo & kontrak** — folder ini: `supabase/schema.sql`,
   `agents/` (prompt + `agents.json`), `contracts/script-schema.json`,
   `.env.example` (nama variabel saja, tanpa nilai asli).
2. **Schema siap migrasi** — `supabase/schema.sql` berisi 6 tabel, index,
   seed, RLS (policy SELECT-only untuk peran `authenticated` pada tabel
   baca dashboard; tulis hanya service_role), dan pernyataan Realtime.
   Bucket `carousel-slides` dibuat pada Fase 3 via Storage API /
   Dashboard (spesifikasinya terdokumentasi sebagai komentar di
   `schema.sql`).
3. **Renderer Microservice** — lihat folder `renderer/` (bagian terpisah):
   jalankan lokal/Docker, panggil `POST /render-carousel` dengan header
   `X-API-Key` dan body Script JSON sesuai `contracts/script-schema.json`.
4. **Mission Control Space — Mode Simulasi/Mock** — dashboard berfungsi
   penuh dengan data mock; tombol **[Simulate KAS-001 Run]** di tab
   Live Workflow menjalankan animasi alur antar-agen langkah demi langkah,
   termasuk 1x simulasi revisi QC (Writer ⇄ Quality Gate).
5. **Dry-Run Render Nyata KAS-001** — episode contoh `mistis_pov`, 10 slide inti (diperpanjang dari 6 mengikuti riset 2026-12-02),
   foto bukti placeholder buram (karena Gemini API belum ada), menghasilkan
   `.jpg` nyata 1080x1350 dan 1080x1920 yang bisa di-swipe di Simulator HP
   pada tab Pipeline & Preview.

Fase berikutnya: Fase 2 = serah terima SATU checklist kredensial terpadu;
Fase 3 = migrasi Supabase + integrasi live + 1x end-to-end live test;
Fase 4 = kalibrasi 7 hari (`autopilot_enabled = false`, semua cerita
`pending_human`) sebelum autopilot penuh dinyalakan.

## Keamanan

- **Tidak ada secret di frontend.** `SUPABASE_SERVICE_ROLE_KEY`,
  `GEMINI_API_KEY`, token Telegram, dan token API sosmed TIDAK PERNAH
  ditaruh di kode frontend browser, bundle Space, log, atau output render.
- Semua akses data backend memakai `service_role` key dari server saja;
  RLS aktif di keenam tabel; satu-satunya policy adalah SELECT untuk
  peran `authenticated` (Supabase Auth admin) pada tabel baca dashboard
  — tidak ada policy tulis dan tidak ada akses anon (B-12).
- Semua mutasi dari dashboard (ubah `system_config`, Approve, Reject,
  Trigger Run) wajib melewati backend API terproteksi; Mission Control
  Space memiliki gerbang login admin sederhana (`ADMIN_PIN` / Supabase Auth).
- Endpoint renderer berproteksi header `X-API-Key` (`RENDERER_API_KEY`).
- File `.env` asli tidak pernah di-commit (lihat `.gitignore`); repo hanya
  menyimpan `.env.example` berisi nama variabel tanpa nilai.
- Tidak ada publikasi ke akun sosmed publik sebelum fase kalibrasi selesai
  dan user memberi persetujuan akhir.

## Struktur Repo

```
wa-content-factory/
├── README.md
├── .env.example
├── .gitignore
├── supabase/
│   └── schema.sql            # 6 tabel + index + seed + RLS + Realtime
├── agents/
│   ├── agents.json           # manifest orkestrasi 11 agen + protokol koms
│   ├── orchestrator.md
│   ├── research-brief.md
│   ├── chat-writer.md
│   ├── quality-gate.md
│   ├── visual-authenticity-qc.md
│   ├── visual-evidence.md
│   ├── renderer-archivist.md
│   ├── social-media-officer.md
│   ├── growth-analyst.md
│   ├── system-research-development.md
│   └── frontend-qa-uiux.md
├── contracts/
│   └── script-schema.json    # JSON Schema Script JSON
├── renderer/                 # renderer internal v2 (cadangan offline)
├── tools/
│   ├── dry_render.py         # harness dry-run lokal Fase 1 (PIL)
│   ├── visual_qc.py          # cek visual terprogram (prasyarat biner)
│   ├── script_lint.py        # validator deterministik pra-QC
│   └── slide_planner.mjs     # perencana kepadatan slide (Satori)
├── docs/
│   ├── AUDIT_FASE1.md        # audit penuh Fase 1 (42 temuan)
│   ├── BACKLOG_EKSEKUSI.md   # backlog tier flow + status eksekusi
│   ├── SISTEM_KOMUNIKASI_AGEN.md
│   ├── FASE2_CHECKLIST.md
│   └── research/             # IDE_BANK, KOMUNIKASI_LOG, laporan R&D
├── samples/                  # episode contoh KAS-001 (bagian terpisah)
└── output/                   # hasil render dry-run (bagian terpisah)
```
