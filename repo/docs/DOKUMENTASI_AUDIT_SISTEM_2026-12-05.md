# DOKUMENTASI AUDIT SISTEM — WA Content Factory ("Cerita Centang Biru")

**Tanggal:** 5 Desember 2026 · **Repo:** `~/workspace/wa-content-factory/` · **Bahasa:** Indonesia (istilah teknis selalu ditemani penjelasan awam pada penyebutan pertama)

**Dokumen ini disusun untuk diaudit ulang oleh pihak/LLM dari luar.** Setiap klaim keadaan menyebut berkas sumbernya di repo. Pembaca yang belum pernah melihat proyek ini harus bisa memahami keseluruhan sistem hanya dari dokumen ini.

## Kepemilikan & rantai delegasi dokumen ini

- **Penanggung jawab dokumen audit utama:** Orchestrator (pemilik graph & tata kelola sistem).
- **Pemilik laporan front end + salinan berkas front end:** Frontend QA (pemilik Mission Control Space) — lihat dokumen pendamping `LAPORAN_FRONTEND_AUDIT_2026-12-05.md`.
- **Pendukung bagian riset/graph/sumber gambar:** Agen R&D (System Research & Development).
- **Verifikasi silang angka & klaim:** Quality Gate — hasilnya di Lampiran A dokumen ini.
- **Rantai delegasi:** user (TRI) → Muse (Orchestrator utama/koordinator) → koordinator pelaksana → empat pelaksana gali fakta per wilayah (graph/skema/renderer · agen/rute model · tata kelola/riset · front end).

## Cara membaca: tiga keadaan (dipakai konsisten di seluruh dokumen)

| Label | Arti |
|---|---|
| **SUDAH HIDUP** | Benar-benar berjalan/dipakai saat ini (berkasnya ada dan terverifikasi, atau layanannya live). |
| **SUDAH DIBANGUN, BELUM LIVE** | Berkas/kode/desainnya selesai dan terverifikasi sebatas yang tertulis, tetapi belum disambungkan ke layanan nyata (belum ada kredensial di sistem, belum pernah jalan end-to-end). |
| **RANCANGAN / KEPUTUSAN** | Sudah diputuskan atau dirancang di dokumen, belum dieksekusi menjadi berkas/kode yang berubah. |

## Keamanan dokumen ini

Dokumen ini **tidak memuat nilai rahasia apa pun** (token, API key, secret, PIN tidak pernah ditulis). Identifier yang bersifat publik/non-rahasia boleh disebut sebagai konteks audit: handle akun `@ceritacentangbiru`, nama aplikasi Meta "Cerita Centang Biru", App ID Meta `1454677787735412`, IG User ID `17841417182194624` (keduanya identifier publik aplikasi/akun, bukan kredensial). Kredensial hanya disebut sebagai "sudah disiapkan user, belum diserahkan".

---

# 1. Ringkasan sistem & tujuan produk

**WA Content Factory** adalah sistem multi-agen (banyak agen AI + alat deterministik yang bekerja berurutan dan saling memeriksa) untuk memproduksi **carousel cerita fiksi berbentuk tangkapan layar chat WhatsApp** — merek publiknya **Cerita Centang Biru** (handle `@ceritacentangbiru` di Instagram dan TikTok). Sumber: `README.md`, `agents/agents.json`.

- **Dua niche (jenis cerita):** `mistis_pov` (horor/mistis sudut pandang orang pertama; penanda seri: `TERAKHIR DILIHAT — [Judul] · Part N`) dan `drama_detektif` (drama dengan detail bukti yang bisa ditangkap pembaca; penanda seri: `BELUM TERJAWAB — [Judul] · Part N`).
- **Tiga kanal terbit (keputusan user 2026-12-03):** Instagram (carousel 4:5), Threads (carousel pendamping), TikTok (Photo Mode 9:16).
- **Prinsip inti:** semua angka penentu mutu dibekukan sebagai *anchor* (jangkar aturan yang tidak boleh diubah agen mana pun); yang menulis tidak boleh menilai karyanya sendiri (pemisahan pembuat–penilai); sistem belajar dari kegagalannya sendiri lewat registri kesalahan dan metrik (Lapis S, Bagian 9); keputusan penting (kontrak, skema, ambang, angka bisnis, kredensial, publikasi) selalu naik ke user.
- **Sifat sistem saat ini — baca ini dulu:** sistem ini adalah **arsitektur + tata kelola + artefak Fase 1 yang lengkap dan teraudit**, BUKAN sistem yang sedang berjalan otomatis. Belum ada satu pun cerita yang diterbitkan oleh sistem ini. Belum ada kredensial yang masuk ke sistem. Fase yang sudah selesai: Fase 1 (fondasi) dan persiapan Fase 2 (kredensial disiapkan user di sisi user). Fase 3 (penyambungan live) dan Fase 4 (kalibrasi 7 hari) **belum mulai**. Rincian status per fase ada di Bagian 13.

Satu contoh cerita utuh sudah diproduksi sebagai bukti konsep dan dibekukan sebagai acuan emas: **KAS-001 "Satpam Lantai 3" Part 1** — 10 slide inti, 56 pesan adegan utama + 4 pesan riwayat = 60 pesan (sumber: `samples/KAS-001/script.json`, terverifikasi parser; rincian di Bagian 10.3).

---

# 2. Arsitektur menyeluruh & tumpukan teknologi

## 2.1 Diagram arsitektur

```mermaid
flowchart TB
    subgraph DESAIN["Lapisan desain & tata kelola (berjalan prosedural hari ini)"]
        ORC["Orchestrator<br/>(pengatur alur + pemutus arus)"]
        RND["Agen R&D<br/>(riset & audit berkala, outer loop)"]
        QA["Frontend QA<br/>(pemilik Mission Control Space)"]
    end
    subgraph PIPE["Pipeline produksi cerita (dirancang; runtime-nya Fase 3)"]
        RB["Research Brief<br/>(riset premis)"] --> CW["Chat Writer<br/>(+ fungsi Arsitek Cerita)"]
        CW --> LINT["script_lint.py<br/>(validator deterministik)"]
        LINT --> QG["Quality Gate<br/>(penilai teks)"]
        QG -->|REJECTED, maks 2x| CW
        CW -.-> VE["Visual Evidence<br/>(foto bukti, kondisional)"]
        QG --> REN["Renderer & Archivist"]
        VE -.-> REN
        REN --> VQC["Visual Authenticity QC<br/>(penilai visual)"]
        VQC -->|VISUAL_FAIL, maks 2x| REN
        VQC --> SMO["Social Media Officer<br/>(publikasi IG/Threads/TikTok)"]
        SMO --> GA["Growth Analyst<br/>(analisis performa)"]
        GA -->|growth_memory| RB
    end
    HG["Human Gate<br/>(user: Telegram / Mission Control)"]
    ORC --> PIPE
    SMO --> HG
    HG --> SMO
    DB[("Supabase / PostgreSQL<br/>6 tabel + Storage bucket")]
    PIPE --- DB
    MC["Mission Control Space<br/>(dasbor; saat ini MODE SIMULASI/MOCK)"]
    DB -.->|Fase 3: baca SELECT-only| MC
```

Penjelasan teks: Orchestrator menjadwalkan dan mengawasi, tetapi **bukan** mata rantai data (ia router, bukan perantara isi). Cerita mengalir satu arah melewati dua gerbang penilai yang independen (Quality Gate untuk teks, Visual Authenticity QC untuk visual), dengan dua putaran umpan balik terbatas (revisi naskah maks 2, render ulang maks 2). Hasil performa diterbitkan kembali ke Research Brief lewat `growth_memory` — inilah "lingkaran tertutup" (closed-loop) sistem: generate → terbit → tarik insight → cerita berikutnya lebih terarah. Diagram graph resmi (15 node, 27 edge) ada di Bagian 4.

## 2.2 Tumpukan teknologi per komponen

| Komponen | Teknologi | Keadaan |
|---|---|---|
| Database + storage + realtime | **Supabase** (PostgreSQL): 6 tabel, RLS (Row Level Security = aturan akses per baris), bucket Storage `carousel-slides`, publikasi Realtime untuk 3 tabel. Skema: `supabase/schema.sql` | SUDAH DIBANGUN, BELUM LIVE (siap migrasi Fase 3; belum ada proyek Supabase yang dimigrasikan) |
| Kontrak naskah | **JSON Schema draft 2020-12** (`contracts/script-schema.json`) | SUDAH HIDUP sebagai kontrak desain + ditegakkan alat lint |
| Alat deterministik | **Python 3** (`tools/script_lint.py`, `tools/visual_qc.py`, `tools/dry_render.py` — Pillow + numpy), **Node ESM** (`tools/slide_planner.mjs` — Satori), **odiff** (pembanding gambar piksel untuk regresi) | SUDAH HIDUP (dijalankan & lulus pada KAS-001) |
| Mesin render utama | **TheFake** (situs pembuat chat palsu; otomasi browser per slide) — keputusan user, anchor A9 | SUDAH HIDUP sebagai prosedur manual terverifikasi (set preview KAS-001 diterima user) |
| Mesin render cadangan | **Microservice Node.js 20** (`renderer/`): Express + Playwright Chromium + Sharp, Docker | SUDAH DIBANGUN, BELUM LIVE — **render end-to-end TIDAK PERNAH dijalankan di mesin ini** (dependensi belum terpasang; yang terverifikasi: logika template + validasi + `node --check`). Lihat Bagian 11 |
| Harness dry-run | `tools/dry_render.py` (PIL) — peniru screenshot WA untuk uji Fase 1 | SUDAH HIDUP sebagai harness uji (bukan jalur produksi) |
| Model AI teks/gambar | **Gemini API** (satu API key untuk semua agen; rute per agen di Bagian 5.3) | RANCANGAN-KEPUTUSAN (rute diputuskan 2026-12-03; kunci belum diserahkan; belum ada panggilan API dari sistem) |
| Dasbor | **Mission Control Space** — Space statis satu berkas HTML (±198 KB, vanilla JS, tanpa framework), saat ini **mode simulasi/mock penuh** | SUDAH HIDUP sebagai tampilan simulasi; mode live = Fase 3. Lihat laporan front end pendamping |
| Situs legal resmi | **GitHub Pages** `https://ceritacentangbiru.github.io/` (index + terms + privacy) — sumber: `output/legal-site/` | SUDAH HIDUP (terverifikasi live 2026-12-03) |
| Arsip aset | Google Drive (folder per cerita) + Supabase Storage (publik, dibersihkan > 7 hari) | RANCANGAN (jalur dirancang; belum ada unggahan sistem) |
| Notifikasi & approval | Telegram Bot (notifikasi + tombol approval 1-klik saat kalibrasi) | RANCANGAN (bot disiapkan user; belum disambungkan) |
| Alat riset sisi-desain | **Agent Reach 1.6.1** (terpasang lokal terisolasi di `~/workspace/agent-reach/.venv`) + pencarian web | SUDAH HIDUP **hanya di sisi Muse/R&D saat desain** — pipeline produksi TIDAK bisa memanggilnya (ditegaskan di `docs/RUTE_MODEL_GEMINI.md`) |

---

# 3. Skema data — `supabase/schema.sql`

Sumber: `supabase/schema.sql` (249 baris). Kepala berkas: "Fase 1, siap migrasi di Fase 3". Ekstensi `pgcrypto` untuk UUID. **6 tabel, 6 index, 4 policy RLS, 0 trigger** (terverifikasi parser/grep — Lampiran A).

## 3.1 Tabel-tabel

**1. `system_config`** — konfigurasi tunggal pemutus arus (satu baris, `id = 1` dipaksa CHECK). Kolom penting: `autopilot_enabled` (default FALSE), `max_posts_per_day` (default 2), `max_image_gen_per_story` (default 2), `active_niche` (CHECK: `'auto' | 'mistis_pov' | 'drama_detektif'`), `min_part_gap_hours` (default 10), `pause_reason`.

**2. `growth_memory`** — "otak" lingkaran belajar (satu baris, `id = 1`). Kolom: `portfolio_ratio` JSONB (default explore 70 / exploit 20 / wildcard 10), `optimal_posting_hours` JSONB (default mistis 23:10 & 23:55; detektif 12:15 & 19:00), `winning_hypotheses` JSONB, `kill_list` JSONB, `last_analyzed_at`.

**3. `stories`** — antrean produksi; satu baris per cerita per part; `UNIQUE(story_code, part_number)`. Kolom penting: `niche` (CHECK dua niche), `category` (CHECK `explore|exploit|wildcard`), `topic_summary`, `brief_json`, `script_json`, `qc_score`, `qc_notes` JSONB, `retry_count`, `public_image_urls`, `gdrive_folder_url`, `caption_sosmed`, `first_comment`, `error_log`, dan **`status` dengan CHECK 15 nilai persis**: `briefed, writing, qc, revision, visual, rendering, rendered, visual_qc, approved, pending_human, scheduled, publishing, published, render_failed, failed_dlq`. Komentar skema menegaskan: `qc_notes` wajib berstruktur kunci terpisah per gerbang (B-14); `caption_sosmed`/`first_comment` adalah sumber kebenaran publikasi yang disalin dari naskah saat APPROVED (D-07); `render_failed` adalah status, sedangkan `RENDER_FAILED` hanya kode respons API renderer.

**4. `publish_logs`** — catatan terbit + metrik H+1 (24 jam) dan H+3 (72 jam). Kolom: `story_uuid` (FK ke stories, CASCADE), `platform`, `post_id`, `permalink`, `published_at`, `metrics_24h`, `metrics_72h`, `is_analyzed_24h/72h`. `UNIQUE(story_uuid, platform)` = penegak idempotensi (satu cerita hanya boleh punya satu baris per platform; baris dibuat SEBELUM panggilan API sebagai klaim — B-11).

**5. `agent_run_logs`** — jejak tiap langkah agen (umpan live Mission Control kelak). Kolom: `agent_name`, `step_status` (CHECK: `started|completed|retrying|failed`), `attempt_number`, `input_summary`, `output_summary`, `duration_ms`, `cost_estimate_usd NUMERIC(10,5)` (dasar pengawasan biaya Ops Guardian kelak).

**6. `agent_messages`** — rumah live protokol komunikasi antar-agen (Bagian 6). Kolom memetakan amplop pesan 1:1: `msg_ref` UNIQUE (format `MSG-YYYYMMDD-NNN`), `ref_id`, `from_agent`, `to_agent` (NULL + `is_broadcast` untuk siaran), `msg_type` (CHECK 7 jenis pesan), `topic`, `priority` (CHECK `normal|tinggi`), `body`, `evidence`, `requested_action`, `respond_by`, `status` (CHECK `open|accepted|rejected|forwarded|decided`), `responded_at`.

## 3.2 Keamanan akses (RLS)

RLS aktif di **keenam** tabel. Backend/agen memakai `service_role` (melewati RLS; kunci ini tidak pernah ada di frontend). Untuk frontend fase live hanya ada **4 policy, semuanya SELECT-only untuk peran `authenticated`** (login admin Supabase): pada `stories`, `system_config`, `growth_memory`, `agent_run_logs` (keputusan B-12). **Tidak ada policy untuk `publish_logs` dan `agent_messages`** (tampilan percakapan agen adalah pekerjaan Fase 3), dan tidak ada policy tulis untuk `authenticated`/`anon` di tabel mana pun. Realtime diaktifkan untuk `stories`, `system_config`, `agent_run_logs`. Seed: 2 baris tunggal (`system_config` id=1, `growth_memory` id=1, `ON CONFLICT DO NOTHING`). **Tidak ada trigger** — `updated_at` hanya `DEFAULT NOW()` saat insert (keterbatasan yang diketahui: pembaruan cap waktu adalah tanggung jawab penulis baris).

Bucket Storage `carousel-slides` **dibuat via Storage API/dashboard, bukan oleh migrasi ini**. Spesifikasi tertulis: publik, batas berkas 5 MB, MIME hanya `image/jpeg|image/png`, pembersihan otomatis berkas > 7 hari oleh Renderer.

## 3.3 Temuan skema yang belum diperbaiki — Threads

**`publish_logs.platform` hanya mengizinkan `CHECK (platform IN ('instagram', 'tiktok'))` — nilai `'threads'` TIDAK ada** (terverifikasi: 0 kemunculan kata "threads" di `schema.sql`). Padahal kanal Threads sudah diputuskan user (2026-12-03) dan tugas Social Officer sudah mencakupnya. Akibatnya: baris log terbit Threads pertama akan **ditolak database** pada hari pertama Fase 3. Perbaikan ini menyentuh anchor A7 (kontrak database), jadi statusnya **Perlu Keputusan**; user sudah menyetujui perbaikannya sebagai isi ronde desain pra-Fase-3 (2026-12-03 22:24) tetapi **berkas skema belum diubah**. Sumber: `supabase/schema.sql`, `docs/PETA_AGEN_TAMBAHAN.md` Bagian 5.

Catatan terkait: komentar anchor A7 di `graph.yaml` masih menyebut `qc_notes` "dua kunci" (`text_qc`/`visual_qc`), sedangkan operasionalnya sudah **tiga kunci** (`text_qc`, `hook_qc`, `visual_qc`) — inilah Perlu Keputusan **PK-1** (Bagian 13.3).

---

# 4. Graph engineering — `graph/graph.yaml`

Sumber: `graph/graph.yaml` (504 baris, versi 1.0, 2026-12-02) + `docs/LAPORAN_GRAPH_ENGINEERING.md`. **Angka terverifikasi parser: 15 node, 27 entri edge, 10 anchor, 9 keputusan tanpa-edge** (Lampiran A).

## 4.1 Apa itu graph di proyek ini

Graph adalah **peta arsitektur + tata kelola**: siapa menghasilkan apa, siapa memeriksa siapa, jalur umpan balik mana yang sah, dan aturan mana yang dibekukan. Graph **bukan** program yang berjalan sendiri — mode tertulisnya: "DEFINISI + ATURAN DOKUMEN (Fase 1)". Eksekusi runtime paralel sejati (mesin yang menjalankan fan-out antar-cerita/slide) dinyatakan sebagai pekerjaan **Fase 3**. Hari ini graph dipakai sebagai: (1) rujukan kebenaran arsitektur saat merancang/mengaudit; (2) dasar tampilan graph di Mission Control; (3) pagar perubahan — perubahan graph adalah perubahan aturan bisnis yang naik ke user.

## 4.2 Node (15)

| Jenis | Node |
|---|---|
| Router/Supervisor (1) | `orchestrator` — pengatur alur; satu-satunya penulis transisi status cerita; ditegaskan BUKAN mata rantai data (temuan G-08) |
| Executor (7) | `research-brief`, `chat-writer`, `visual-evidence`, `renderer-archivist`, `tool-renderer` (alat), `social-media-officer`, `growth-analyst` |
| Verifier (3) | `quality-gate` (teks), `visual-authenticity-qc` (visual), `frontend_qa_uiux` (Space) |
| Anchor/alat deterministik (2) | `tool-script-lint`, `tool-visual-qc` — kode tanpa LLM, read-only |
| Supervisor outer loop (1) | `system_research_development` (R&D) — di luar pipeline produksi |
| Human Gate (1) | `human-gate` — user via Telegram/Mission Control; satu-satunya node yang boleh mengubah anchor dan menghidupkan cerita dari `failed_dlq` |

## 4.3 Edge (27 entri)

Per jenis: **DATA 14, GATE 5, FAN_OUT 3, FEEDBACK 3, FAN_IN 2**. (Dua entri adalah FAN_IN multi-sumber dan satu entri FAN_OUT R&D mempunyai 10 target; angka resmi berkas adalah 27 entri.) Alur utamanya: Orchestrator menugaskan Research Brief → `brief_json` ke Chat Writer → `script_json` ke lint → (GATE) Quality Gate → umpan balik revisi ke Writer (maks 2) / (GATE) ke Renderer; Writer juga FAN_OUT ke Visual Evidence (kondisional, sejajar QC); Renderer adalah titik FAN_IN (script + APPROVED + foto bukti) → FAN_OUT per slide ke tool-renderer → hasil ke tool-visual-qc → (GATE biner) Visual QC → umpan balik render ulang (maks 2) / (GATE `VISUAL_PASS`) Social Officer; Social Officer terhubung dua arah dengan Human Gate (mode kalibrasi); Social → Growth Analyst (`publish_logs`); Growth → Research Brief (umpan balik **antar-run**, harian); Growth → Orchestrator (sinyal anomaly); R&D → Orchestrator (DECISION_NEEDED) dan R&D FAN_OUT LEARNING_SHARE ke 10 node; Orchestrator ↔ Frontend QA (penugasan uji regresi, DECISION_NEEDED frontend).

## 4.4 Anchor beku A1–A10 (semua `dapat_diubah_oleh_agen: false`)

| # | Isi anchor |
|---|---|
| A1 | Kontrak Script JSON (`contracts/script-schema.json`) — field kanonis tunggal, syarat `first_contact`/`established`, `deleted` tanpa isi asli |
| A2 | Validator deterministik pra-QC (`tools/script_lint.py`) — gagal lint = naskah tidak dinilai QC |
| A3 | Cek keras visual terprogram (`tools/visual_qc.py`) — skornya prasyarat **biner**, bukan skor tawar-menawar |
| A4 | Ambang QC teks: total ≥ 85, bobot 35/25/40, lantai per komponen ≥ 70 |
| A5 | Ambang QC visual: semua cek keras PASS dan `visual_score` ≥ 90 (bobot 30/25/20/25) |
| A6 | Circuit breaker: revisi maks 2, render ulang maks 2, budget 2 cerita/hari, maks 2 gambar AI/cerita, anomaly pause 3× 0-view |
| A7 | Kontrak status & idempotensi database (`supabase/schema.sql`): enum status 15 nilai, UNIQUE publish, struktur `qc_notes` |
| A8 | Set regresi emas (`samples/KAS-001`): setiap perubahan terkait wajib lolos ulang lint + schema + dry render + visual_qc |
| A9 | Kebijakan mesin render: TheFake utama, HeyFake teks-murni saja, Node cadangan offline, Zeoob dilarang |
| A10 | Aturan riwayat percakapan: default `established` dengan riwayat mundane tampil di slide 1 |

## 4.5 Keputusan tanpa-edge (9) — yang sengaja TIDAK dihubungkan

Graph mencatat juga apa yang sengaja tidak disambungkan, beserta alasannya. Contoh terpenting: Visual Evidence × Quality Gate (keduanya hanya sama-sama membaca `script_json`; edge di antara mereka adalah edge palsu — G-01); Chat Writer × Renderer langsung (akan melewati dua gerbang); Research Brief × Quality Gate (brief tidak dinilai langsung — konsekuensinya dicatat jujur sebagai celah G-06: brief tanpa verifier langsung); render slide × slide dan cerita × cerita (unit terisolasi); R&D × produksi harian (R&D membaca log historis, tidak menunggu run); alat visual_qc × penilaian LLM Visual QC (dua penilaian independen atas artefak yang sama).

## 4.6 Aturan tata kelola graph

- **Uji Edge:** edge hanya digambar bila node tujuan benar-benar membaca keluaran node sumber. Penjadwalan oleh Orchestrator bukan edge data.
- **DAG per run:** graph satu run produksi adalah graf berarah tanpa siklus; satu-satunya siklus sah adalah edge FEEDBACK terbatas dan loop antar-run Growth → Research.
- **Konflik fakta terukur vs penilaian:** keluaran alat deterministik (validasi skema, lint, visual_qc, hitungan SQL) **menang** atas penilaian LLM mana pun — tidak dirata-rata. Konflik penilaian: satu pertukaran tanggapan, lalu Orchestrator memutuskan (operasional) atau Human Gate (kontrak/skema/anchor).
- **Isolasi penulisan:** tiap agen menulis hanya wilayahnya (transisi status hanya Orchestrator; `qc_notes.text_qc` hanya Quality Gate; `qc_notes.visual_qc` hanya Visual QC; `growth_memory` hanya Growth Analyst).
- **Keep/discard:** keluaran gagal verifikasi tidak masuk tahap sintesis dalam bentuk apa pun; pola growth di bawah 5 post pembanding dibuang dari aturan (tetap dicatat sebagai observasi).

## 4.7 Perubahan graph yang sudah diputuskan, belum dieksekusi (RANCANGAN-KEPUTUSAN)

Ronde desain pra-Fase-3 (disetujui user 2026-12-03 21:51 & 22:24) akan mengubah graph, tetapi **graph.yaml hari ini belum berubah**:

1. **Story Architect menjadi agen/node mandiri** (opsi B) — saat ini fungsi Arsitek masih hidup di dalam piagam Chat Writer (lihat PK-RUTE-02, Bagian 13.3); akan ada edge gerbang "CEK STRUKTUR AWAL" Arsitek → Quality Gate.
2. **Ops Guardian** sebagai node pendukung baru (read-only + pelapor; piagam & daftar cek dirancang di ronde yang sama; aktif di gerbang Fase 3).
3. **Buku fakta seri** sebagai artefak resmi Arsitek (+ ekstraksi fakta pasca-APPROVED; sub-cek konsistensi di Quality Gate) — fungsi dasar Continuity Editor.
4. Perbaikan `publish_logs.platform` menambah `'threads'` (Bagian 3.3).
5. Mekanisme profil model SIMULASI/PRODUKSI (Bagian 5.4) dan catatan grounding riset.

Tampilan Mission Control **sudah mendahului** perubahan ini (menampilkan node Story Architect terpisah) — perbedaan tampilan vs graph resmi dicatat di laporan front end pendamping.

---

# 5. Kerja per agen

Sumber: `agents/agents.json` (894 baris; 11 agen = 9 pipeline + 2 pendukung; `pipeline_order` 9 langkah) + 11 berkas piagam `agents/*.md`. Jadwal induk: produksi 06:00 WIB, cek antrean sosial tiap 3 jam, analisis growth 23:00 WIB (Asia/Jakarta).

## 5.1 Sembilan agen pipeline

**1. Orchestrator** (`orchestrator`) — ROUTER + SUPERVISOR. Pengendali alur, jadwal, retry, circuit breaker, notifikasi Telegram. Input: `system_config`, antrean `stories`, `publish_logs` (deteksi anomaly). Output: penugasan agen berikutnya, transisi status, `autopilot_enabled`/`pause_reason`. Satu-satunya agen dengan blok `circuit_breakers` eksplisit. Tidak menulis konten.

**2. Research Brief** (`research-brief`) — EXECUTOR. Menyusun premis + brief JSON dari `growth_memory` (hipotesis menang, daftar pola terlarang/`kill_list`, rasio portofolio 70/20/10 yang ditegakkan *terhitung* dari distribusi 7 hari terakhir) dan ringkasan topik 30 hari (anti-duplikat). Brief wajib memuat: pemicu sepele berlatar lokal Indonesia, SATU "Detail Detektif/Anomali Tersembunyi", peta beat per part (`setup` → `escalation` ≥ 2 langkah → SATU `reveal` → `bigger_question`), `relationship` wajib untuk setiap tokoh, target slide per part. Output HANYA JSON valid ke `stories.brief_json`. Kelemahan yang diakui terbuka: tidak ada verifier langsung untuk brief (G-06).

**3. Chat Writer** (`chat-writer`) — EXECUTOR. Mengubah brief menjadi Script JSON sesuai kontrak (Bagian 10). Di dalam piagamnya hidup **fungsi Arsitek Cerita**: merancang mini-arc tiap part (setup → eskalasi → satu reveal → cliffhanger; kalimat cliffhanger ditetapkan dulu, part dibangun mundur; titik potong selalu di reveal, bukan potongan sembarang). Aturan naturalitasnya sangat rinci: pemecahan bubble (1 pikiran → 2–5 bubble pendek), huruf kecil dominan, typo organik tepat 1–2 per episode dan langsung dikoreksi `*`, artefak WA wajib (`reply_to` 1–2× per episode), hukum centang monoton, konsistensi jam/baterai status bar, daftar hitam frasa sinetron. Revisi hanya pada pesan yang disebut Quality Gate, maks 2 putaran.

**4. Quality Gate** (`quality-gate`) — VERIFIER (teks). Menilai Script JSON yang sudah LULUS lint. Skor = `round(0,35·bahasa + 0,25·teknis HP + 0,40·retensi)`; **APPROVED bila ≥ 85 DAN setiap komponen ≥ 70** (lantai anti-kompensasi: total tinggi tidak menolong komponen yang jeblok). Rubrik jangkar sub-skor: 95 tanpa cacat, 85 cacat minor, 70 cacat nyata terlokalisasi, 50 cacat sistemik. **Sub-gate Hook & Cliffhanger:** 10 item × 0–2 = maks 20; ≥ 15 lolos, 11–14 revisi titik potong, ≤ 10 tolak; part tanpa reveal ditolak berapa pun skornya. **Protokol Goldfish:** penilai hanya menerima artefak + anchor (konteks bersih), bukan riwayat penalaran penulis — yang menulis boleh berkonteks penuh, yang menilai sengaja tidak. Menulis hanya kunci `text_qc` + `hook_qc` di `qc_notes`; saat APPROVED menyalin `caption_sosmed` + `first_comment` ke kolom `stories` (D-07).

**5. Visual Evidence** (`visual-evidence`) — EXECUTOR kondisional (hanya bila naskah memuat bubble foto; maks 2 gambar/cerita). Satu-satunya penyusun prompt foto bukti: deskripsi adegan dari `image_brief_id` (konvensi D-03: brief hanya berisi deskripsi adegan, bukan kata kunci gaya) + rangkaian kata kunci wajib gaya "jepretan HP amatir Indonesia" yang dikutip persis di piagamnya, dengan daftar kata terlarang yang ditolak harfiah (`cinematic`, `bokeh`, `8k`, `photorealistic`, dst.). Aturan niche: anomali mistis wajib sangat samar; detektif wajib sudut foto yang masuk akal difoto tokohnya; **uji pantulan pemotret** wajib (anomali tidak boleh bisa dijelaskan sebagai pantulan pemotret sendiri). Output: `raw_evidence.jpg` per `image_id`; penurunan kualitas JPEG adalah pekerjaan Renderer, bukan agen ini.

**6. Renderer & Archivist** (`renderer-archivist`) — EXECUTOR, titik FAN_IN. Mengubah Script JSON + foto bukti menjadi slide JPG lewat jalur render kanonis (Bagian 11): TheFake utama, HeyFake teks-murni, microservice Node cadangan offline; **dilarang membuat tampilan chat memakai AI gambar**. Satu render master 1080×1920 (9:16); turunan IG 1080×1350 diturunkan dari master dengan pillarbox (batang hitam kiri/kanan), tanpa stretch. Validasi pemutus arus render: jumlah file = jumlah slide, tiap file > 50 KB, tanpa placeholder foto bukti. Arsip 2 lapis: Google Drive (permanen) + bucket Supabase (publik, dibersihkan > 7 hari).

**7. Visual Authenticity QC** (`visual-authenticity-qc`) — VERIFIER (visual). Sub-gate wajib sesudah render, sebelum publikasi. **11 cek keras** (satu gagal = FAIL otomatis): rasio master 9:16; tanpa stretch; pilar IG hitam; tanpa teks terpotong/overflow; warna bubble tepat (`#005c4b` keluar, `#202c33` masuk); latar ber-doodle samar; centang/jam hadir sesuai status baca; ikon benar (bukan glyph font keliru); foto bukti tidak terlihat AI; slide 1 `established` menampilkan riwayat dengan divider ganda; hasil HeyFake tanpa tempelan foto/VN eksternal. Sesudah cek keras lolos, skor berbobot (font/proporsi 30, kepadatan bubble 25, konsistensi jam-baterai 20, realisme foto bukti 25); **VISUAL_PASS hanya bila semua cek keras PASS dan skor ≥ 90**. Cacat diklasifikasi sebelum render ulang (B-16): cacat deterministik platform (mis. watermark) tidak di-render ulang dengan mesin sama — dieskalasi ke Orchestrator; cacat stokastik (overflow, crop) boleh render ulang maks 2. Menulis hanya kunci `visual_qc`.

**8. Social Media Officer** (`social-media-officer`) — EXECUTOR publikasi. Menerbitkan carousel ke Instagram + Threads + TikTok Photo Mode dari antrean `scheduled` saja (tidak pernah menerbitkan `pending_human` langsung). Menegakkan: batas cerita unik per hari (dihitung `COUNT(DISTINCT story_uuid)` dari `publish_logs` hari berjalan — satu cerita ke 3 platform tetap dihitung 1), jeda antar-part (minimum `min_part_gap_hours`, konfigurasi sah 8–18 jam; target tayang = slot jam tayang niche terdekat sesudah jeda minimum), klaim idempoten sebelum panggilan API, komentar pertama IG 60 detik sesudah terbit, teks pendamping Threads ≤ 500 karakter diturunkan dari caption yang sama. Berhenti total saat anomaly pause aktif.

**9. Growth Analyst / Growth Brain** (`growth-analyst`) — EXECUTOR + SYNTHESIZER analitik. Tiap 23:00 WIB: mengisi metrik 24h/72h di `publish_logs`, memperbarui `growth_memory` (hipotesis menang, kill list, jam tayang optimal) **hanya sesudah membandingkan minimal 5 post**, menyusun laporan mingguan ke Drive, dan mengirim sinyal anomaly 0-view ke Orchestrator. Penulis tunggal `growth_memory`.

## 5.2 Dua agen pendukung (di luar pipeline)

**10. Agen R&D** (`system_research_development`) — SUPERVISOR / OUTER LOOP. Riset & pengembangan sistem: uji head-to-head alat/model baru (protokol uji wajib, biaya dihitung per cerita), audit sistem berkala (ringan mingguan, penuh bulanan), mengubah pola kegagalan ≥ 3× menjadi usulan cek/aturan permanen, memproses permintaan skill agen. Prinsip kerjanya: kualitas tertinggi dulu, lalu termurah, lalu tercepat; jalur gratis adalah default. Tidak menyentuh status cerita, tidak mempublikasikan; perubahan kontrak/skema/kode hanya diusulkan berlabel "Perlu Keputusan".

**11. Frontend QA** (`frontend_qa_uiux`) — VERIFIER + EXECUTOR wilayah Space. Pemilik tunggal kualitas front end Mission Control: uji fungsi menyeluruh tiap elemen interaktif (protokol tertulis, lintasan "Mode Pengguna" orang pertama termasuk lebar HP 390px, target sentuh ≥ 44px, nol emoji — ikon SVG saja), eksekusi langsung perbaikan frontend yang terbukti, uji regresi wajib sesudah setiap perubahan Space. Tidak menyentuh logika agen produksi, kredensial, atau publikasi.

## 5.3 Rute model AI per agen (`model_routing`, keputusan user 2026-12-03)

Sumber otoritatif: blok `model_routing` di `agents/agents.json`; penjelasan awam: `docs/RUTE_MODEL_GEMINI.md`. Prinsip: **satu `GEMINI_API_KEY` untuk semua peran**; sistem memilih model di setiap panggilan; user tidak menyetel model apa pun. Model dipilih menurut jenis pekerjaan: merancang = model frontier, menilai/menganalisis = kelas Flash generasi terbaru, produksi volume = Flash, mekanis = Flash-Lite, deterministik = kode tanpa model. Nama model di bawah adalah *kelas* acuan akhir 2026 sebagaimana tertulis di berkas (nama dagang Gemini generasi 4: "Neon" = frontier, "Hydrogen" = Flash generasi 4).

| Agen / panggilan | Model (Tier 1) | Selama free tier | Tugas |
|---|---|---|---|
| Research Brief tahap 1 (kumpul + ringkas) | Flash-Lite | sama | Mekanis, volume |
| Research Brief tahap 2 (nilai kandidat + daftar pendek topik) | Hydrogen | sama (berbagi bucket harian dengan QC & Growth) | Penilaian — satu panggilan kecil per siklus |
| Arsitek Cerita (panggilan rancangan mini-arc di Chat Writer) | **Neon** | sementara Hydrogen/Flash | Merancang struktur cerita |
| Chat Writer (dialog + revisi) | Flash | sama | Volume tertinggi |
| Quality Gate (peninjauan akhir) | Hydrogen | sama | Menilai rubrik 35/25/40 + sub-gate hook. **Klausul eskalasi:** bila kalibrasi Fase 4 membuktikan Hydrogen terlalu lunak, naik ke Neon (perubahan rute satu baris) |
| Visual Evidence (gambar) | Kelas Nano Banana/Imagen | **kuota API gambar free tier = 0** → foto disiapkan manual | Foto bukti + foto profil (profil dibuat sekali per tokoh, dipakai ulang) |
| Visual Authenticity QC | Kode deterministik (`tool-visual-qc`) | sama | Cek terprogram. Catatan: piagam agen masih menugaskan satu cek semantik vision — konflik ini adalah PK-RUTE-01 |
| Social Media Officer (caption) | Flash-Lite | sama | Caption; selebihnya logika API platform |
| Growth Analyst | Hydrogen | sama | Analisis performa, frekuensi rendah |
| Renderer, Orchestrator, lint, visual_qc | Tanpa LLM (kode) | sama | Deterministik |

**Fallback kuota:** kuota Gemini berlaku per model per proyek (bucket terpisah per model); bila bucket harian satu model habis (HTTP 429), panggilan dialihkan ke model sekelas dengan jeda backoff — rantai fallback memperbanyak kapasitas efektif. **Amplop biaya Tier 1 (perkiraan dari harga terbit, dihitung pada batas pemutus arus):** realistis ±US$4–7/bulan, terburuk ±US$12/bulan; Tier 1 bersifat prabayar mulai US$5. Langganan konsumen Google AI Plus/Pro **tidak** memengaruhi kuota API dan bukan bagian desain.

**Ketidakselarasan yang diketahui:** field `suggested_model` lama per agen di `agents.json` adalah placeholder Fase 1 (mis. beberapa agen masih tertulis "gemini-pro") dan **belum diselaraskan** dengan `model_routing` 2026-12-03; piagam `.md` tidak memuat field itu sama sekali. Penyelarasan adalah tindak lanjut Fase 3; `model_routing` dinyatakan otoritatif.

## 5.4 Profil SIMULASI vs PRODUKSI dan strategi tier

Dua hal yang berbeda, jangan dicampur:

1. **Profil konfigurasi (keputusan user 2026-12-03 22:21):** tabel rute model disimpan sebagai *profil*, bukan kode — profil **SIMULASI** memetakan Arsitek → Hydrogen, generasi gambar otomatis mati (manual), grounding mati; profil **PRODUKSI** memetakan Arsitek → Neon, gambar otomatis menyala, grounding menyala; peran lain tidak berubah. Beralih profil = mengubah satu setelan; setiap cerita mencatat profil + model yang memproduksinya. Mekanisme profil ini adalah spesifikasi wajib penyambungan Fase 3 (belum dibangun).
2. **Istilah di berkas repo:** `agents.json`/`RUTE_MODEL_GEMINI.md` sendiri memakai pembedaan **free tier vs Tier 1** (bukan nama profil di atas). Padanannya: free tier ≈ keadaan simulasi/kalibrasi; Tier 1 ≈ keadaan produksi berbayar. Mengaktifkan Tier 1 tidak mengubah peta rute — ia hanya mengangkat panggilan rancangan ke Neon dan membuka kuota model gambar.

**Strategi tier (keputusan user 2026-12-03 22:21):** mulai dari **free tier dulu** untuk Fase 3 + kalibrasi Fase 4, dengan tujuan membuktikan lingkaran penuh (generate → render → terbit tertahan gerbang manusia → tarik insight → Growth Brain → cerita berikutnya) berjalan mulus tanpa bug. Tier 1 hanya dipertimbangkan sesudah bukti itu. Dua hal tidak pernah otomatis: aktivasi penagihan Tier 1 (tindakan kartu user) dan keputusan lulus kalibrasi → produksi (gerbang user).

---

# 6. Sistem komunikasi antar agen

Sumber: `docs/SISTEM_KOMUNIKASI_AGEN.md` (678 baris, 2026-12-01) + blok `comms_protocol` di `agents/agents.json` + tabel `agent_messages` (Bagian 3.1).

## 6.1 Amplop pesan standar

Setiap pesan antar-agen memakai amplop tetap:

```
PESAN AGEN | ID: MSG-<YYYYMMDD>-<NNN> | REF: <ID pesan yang dijawab, atau ->
DARI: <id agen pengirim> | KE: <id agen penerima | broadcast>
JENIS: <salah satu dari 7 jenis> | TOPIK: <kebab-case singkat>
PRIORITAS: <normal | tinggi>
ISI: <maks ±5 baris, spesifik>
BUKTI: <data pendukung — atau "belum ada (HIPOTESIS)">
TINDAK LANJUT DIMINTA: <tindakan konkret>
BATAS TANGGAPAN: <siklus kerja berikutnya penerima | tanggal untuk prioritas tinggi>
```

ID unik berurutan per hari; tanggapan adalah pesan baru yang `REF`-nya menunjuk pesan yang dijawab. Siaran (`broadcast`) hanya untuk `LEARNING_SHARE` dan pengumuman perubahan aturan. Prioritas `tinggi` hanya untuk risiko publikasi salah/ganda, pola kegagalan aktif yang membakar retry/DLQ, dan perubahan kebijakan platform.

## 6.2 Tujuh jenis pesan

| Jenis | Arti |
|---|---|
| `PROPOSAL` | Usulan perubahan cara kerja/aturan di wilayah penerima |
| `PROBLEM_REPORT` | Laporan masalah ke pemilik fungsi wilayah masalah itu |
| `SOLUTION_OFFER` | Tawaran solusi dari pengalaman wilayah sendiri |
| `RECOMMENDATION` | Rekomendasi sesuai spesialisasi pengirim, tanpa klaim masalah |
| `HELP_REQUEST` | Minta bantuan/data/keahlian penerima |
| `LEARNING_SHARE` | Pembelajaran terbukti untuk ditulis balik / diumumkan |
| `DECISION_NEEDED` | Hal yang hanya boleh diputuskan Orchestrator (operasional) atau user (kontrak/skema/aturan bisnis) |

## 6.3 Matriks routing (ringkas)

Orchestrator boleh menghubungi semua agen dan menerima dari semua (DECISION_NEEDED, eskalasi konflik, sinyal anomaly, penutupan prioritas tinggi). Jalur sebaya yang terdaftar antara lain: Research Brief → Chat Writer (premis) & Growth Analyst (data mentah); Chat Writer → Quality Gate (klarifikasi catatan revisi) & Visual Evidence (adegan foto); Quality Gate → Chat Writer (pola agregat lintas cerita) & Visual QC (koordinasi `qc_notes`); Visual QC → Renderer (`defects`), Visual Evidence (foto terlihat AI berulang), Quality Gate (sinkronisasi teks-visual); Social Officer → Growth Analyst (metrik/platform) & Orchestrator (anomaly/API, prioritas tinggi); Growth Analyst → Research Brief & Chat Writer (pola performa/dialog menang) & Social Officer (jam tayang); R&D → semua (LEARNING_SHARE siaran; PROPOSAL per agen) & Orchestrator (DECISION_NEEDED); Frontend QA menerima dari semua pada topik `frontend:*`. Di luar matriks, jalur resmi tetap lewat Orchestrator. Matriks lengkap per agen ada di dokumen sumber Bagian B.4.

## 6.4 Aturan anti-chaos (7, wajib)

1. Pesan sebaya **tidak mengubah apa pun secara langsung** — hanya menjadi aturan bila penerima menerimanya di wilayah wewenangnya sendiri dan mencatatnya. Tidak ada agen yang mengubah dokumen/status/konfigurasi agen lain.
2. **Kewajiban menanggapi:** `DITERIMA` / `DITOLAK` (alasan tertulis) / `DITERUSKAN`, paling lambat siklus kerja berikutnya (prioritas tinggi: run berikutnya). Pesan yang ditutup tidak dibuka lagi kecuali bukti baru.
3. **Maksimum 2 hop penerusan**; sesudah hop ke-2 wajib berhenti sebagai keputusan atau naik DECISION_NEEDED ke Orchestrator. Dilarang meneruskan pesan yang rantai REF-nya sudah memuat id agen sendiri.
4. Konflik diputuskan Orchestrator setelah satu pertukaran tanggapan; yang menyentuh kontrak/skema/aturan bisnis diteruskan ke user.
5. Kontrak/skema/aturan bisnis **selalu** naik sebagai DECISION_NEEDED ke user lewat Orchestrator.
6. Kuota kesopanan: maks 3 pesan usulan aktif dari satu pengirim ke satu penerima pada satu waktu (PROBLEM_REPORT pola FAIL boleh kapan pun).
7. Klaim pola tanpa data wajib berlabel `BUKTI: belum ada (HIPOTESIS)`; hipotesis tidak boleh menjadi aturan sampai terkonfirmasi.

## 6.5 Status penerapan (jujur)

- **Sudah diterapkan pada level dokumen & metadata (2026-12-01):** dokumen protokol, log bersama, bagian "Komunikasi Antar Agen" di 11 berkas agen, metadata `comms` per agen di `agents.json`, tabel `agent_messages` di skema, aturan Orchestrator membaca pesan terbuka di awal run + menandai pesan lewat batas sebagai `KEDALUWARSA`.
- **Belum pernah berjalan:** `docs/research/KOMUNIKASI_LOG.md` masih **kosong — 0 pesan**. Belum ada satu pun amplop refleksi yang pernah ditulis oleh agen mana pun. Putaran belajar lewat amplop adalah prosedur tertulis, bukan praktik yang sudah terjadi (diterima beralasan fase oleh audit 2026-12-03; sistem produksi memang belum live).
- **Tertunda ke Fase 3:** otomasi penjadwalan & pembacaan pesan oleh runtime, penegakan SLA terprogram, tampilan percakapan agen di Mission Control.

---

# 7. Alur produksi ujung-ke-ujung

Sumber: `graph/graph.yaml`, piagam agen, `docs/research/RISET_JUMLAH_SLIDE_2026-12-02.md`. Semua tahap di bawah adalah **rancangan yang sudah teruji sebagian pada satu contoh (KAS-001)**; runtime otomatisnya adalah Fase 3.

```mermaid
flowchart LR
    A["06:00 Research Brief<br/>riset dua tahap"] --> B["Arsitek: rancang mini-arc<br/>(di dalam Chat Writer)"]
    B --> C["Chat Writer<br/>tulis Script JSON"]
    C --> D{"script_lint<br/>(kode)"}
    D -->|GAGAL| C
    D -->|LULUS| E{"Quality Gate<br/>teks ≥85 + hook ≥15/20"}
    E -->|REJECTED maks 2x| C
    E -->|APPROVED| F["Render<br/>TheFake / Node"]
    C -.->|bubble foto| V["Visual Evidence<br/>foto bukti maks 2"]
    V -.-> F
    F --> G{"visual_qc.py (kode)<br/>+ Visual QC agen ≥90"}
    G -->|VISUAL_FAIL maks 2x| F
    G -->|VISUAL_PASS| H{"Mode kalibrasi?"}
    H -->|ya| I["pending_human<br/>approval user"]
    H -->|autopilot| J["scheduled"]
    I --> J
    J --> K["Terbit IG + Threads + TikTok"]
    K --> L["Metrik 24h / 72h"]
    L --> M["Growth Brain<br/>perbarui growth_memory"]
    M -->|siklus berikutnya| A
```

Penjelasan per tahap:

1. **Riset dua tahap** (Research Brief): tahap 1 mengumpulkan + meringkas bahan (Flash-Lite); tahap 2 menilai kandidat topik + potensi naratif dan menyusun daftar pendek (Hydrogen, satu panggilan kecil per siklus). Di runtime produksi, jangkauan luarnya hanya API platform resmi + grounding penelusuran Gemini dengan kunci yang sama — bukan Agent Reach (alat sisi-desain).
2. **Perancangan Arsitek** (fungsi di Chat Writer; agen mandiri = keputusan pra-Fase-3): tiap part dirancang sebagai **mini-arc utuh** — setup/janji → eskalasi ≥ 2 langkah → SATU reveal → pertanyaan yang lebih besar; part dipotong sesudah fakta pengubah makna terbaca, sebelum konsekuensinya.
3. **Penulisan** (Chat Writer): Script JSON sesuai kontrak. Jumlah slide: inti TikTok **8–12** (default 9–10, plafon 13; finale 14–15); potongan IG **10–14** (default 11–12) dicapai dengan slide `ig_extension`. Bubble per slide 4–7.
4. **Lint deterministik** (`script_lint.py`, anchor A2): validasi kontrak + ±20 cek mekanis (rentang slide, reveal di slide terakhir, monoton timestamp/centang/baterai, kuota typo, target `reply_to`, hook ≤ 12 kata, riwayat established, daftar hitam frasa). Gagal lint = naskah tidak sampai ke penilai LLM.
5. **Quality Gate** (anchor A4): skor 35/25/40, lolos ≥ 85 + lantai komponen 70 + sub-gate hook ≥ 15/20 + aturan keras riwayat/reveal (Bagian 5.1 butir 4).
6. **Foto bukti** (Visual Evidence, kondisional, sejajar): prompt foto dari `image_brief_id`; di era free tier foto disiapkan manual (termasuk opsi Hugging Face — Bagian 14.2) karena kuota gambar API = 0.
7. **Render** (Renderer): master 9:16 satu-satunya render; turunan IG pillarbox 4:5 dari master (Bagian 11).
8. **QC visual dua lapis:** alat `visual_qc.py` (anchor A3, prasyarat biner: 9 cek terprogram per slide + 2 cek data) lalu penilaian agen Visual QC (11 cek keras + skor ≥ 90, anchor A5). **Sub-gate gambar pendukung** (desain 2026-12-03, belum diratifikasi — Bagian 8.4) akan menilai foto bukti & foto profil di level aset *sebelum* render.
9. **Gerbang manusia (kalibrasi):** selama `autopilot_enabled=false` — termasuk seluruh Fase 4 — cerita selesai ditahan `pending_human`; user menyetujui/menolak via Telegram atau Mission Control; persetujuan memindahkan ke `scheduled`.
10. **Publikasi** (Social Officer): klaim idempoten → terbit ke 3 platform → komentar pertama IG → catat `publish_logs`.
11. **Insight & lingkaran belajar:** metrik 24h/72h diisi Growth Analyst; hipotesis yang bertahan masuk `winning_hypotheses`, pola gagal masuk `kill_list`; Research Brief siklus berikutnya membaca keduanya. Inilah lingkaran yang membuat cerita berikutnya terarah oleh data, bukan tebakan.

**Jadwal rancangan:** run produksi 06:00 WIB; Social Officer memeriksa antrean tiap 3 jam; Growth Analyst 23:00 WIB (+ laporan mingguan hari Minggu). Belum ada jadwal apa pun yang berjalan hari ini (tidak ada cron produksi untuk proyek ini).

---

# 8. Statistik & angka di dalam sistem

Semua angka di bagian ini adalah angka *yang tertulis di berkas sumber* — auditor luar dapat memeriksa tiap angka ke berkas yang disebut.

## 8.1 Gerbang kualitas teks (anchor A4; `agents/quality-gate.md`)

- Bobot: Bahasa/Naturalitas **35%**, Logika Teknis HP **25%**, Retensi/Hook **40%**. Skor = `round(0,35·B + 0,25·T + 0,40·R)`.
- Lolos: total **≥ 85** DAN tiap komponen **≥ 70**. Jangkar sub-skor: 95/85/70/50.
- Sub-gate Hook & Cliffhanger: 10 item × 0–2 = **20**; lolos **≥ 15**; 11–14 revisi potong; ≤ 10 tolak; part tanpa reveal = tolak otomatis.

## 8.2 Gerbang visual (anchor A5 + A3)

- Agen Visual QC: **11 cek keras** (Bagian 5.1 butir 7) + skor berbobot 30/25/20/25; PASS = cek keras semua lolos DAN skor **≥ 90**.
- Alat `visual_qc.py` (prasyarat biner, bukan skor): per slide 9 cek (dimensi master 1080×1920; ukuran > 50.000 byte; dimensi IG 1080×1350; ukuran IG; pilar hitam — rata-rata piksel kolom pilar < 8,0; anti-stretch — MAE ≤ 6,0 dan korelasi ≥ 0,985; tiga cek palet dengan toleransi warna 42,0 dan ambang piksel 3.000/800/800) + 2 cek data tingkat cerita. Mode regresi `--golden` memakai odiff (ambang 0,1, anti-aliasing menyala; selisih > 0,1% ditandai REGRESI; temuan tidak mengubah status PASS/FAIL alat).
- Catatan presisi antar-alat: ambang ukuran berkas tidak seragam persis — alat Python memakai > 50.000 byte, renderer Node memakai > 51.200 byte (50×1024); keduanya ditulis "> 50 KB" di dokumen masing-masing.

## 8.3 Pemutus arus & kuota (anchor A6; `system_config` + piagam Orchestrator)

| Angka | Nilai | Sumber |
|---|---|---|
| Cerita unik per hari | maks **2** | A6; `max_stories_per_day` |
| Gambar AI per cerita | maks **2** | A6; `max_image_gen_per_story` |
| Putaran revisi penulis | maks **2** → `failed_dlq` | A6 |
| Percobaan render ulang | maks **2** → `failed_dlq` | A6/A5 |
| Anomaly pause | **3** unggahan berturut-turut 0 views (pada metrik 24h jatuh tempo) → autopilot mati + alasan + Telegram | A6 |
| Jeda antar-part | minimum `min_part_gap_hours` default **10** jam; konfigurasi sah **8–18** jam | skema + piagam Social Officer |
| Rasio portofolio Research Brief | explore **70** / exploit **20** / wildcard **10** | `growth_memory.portfolio_ratio` |
| Pembanding minimum Growth | hipotesis hanya naik/turun sesudah **≥ 5** post | piagam Growth Analyst |
| Kuota GPU Hugging Face (riset) | tanpa login **2 mnt/hari**; akun gratis **5 mnt/hari**; PRO **40 mnt/hari** | Bagian 14.2 |
| Kuota teks Gemini free tier (acuan akhir 2026 di berkas rute) | Flash utama ±**20**/hari per model; Flash-Lite ±**500**/hari; Hydrogen **20**/hari; gambar API **0** | `agents.json` `model_routing` |

Catatan terbuka (PK-2, bertingkat Tinggi): piagam Social Officer masih memuat frasa "rentang 2–3 unggahan/hari" yang bertabrakan dengan kunci A6 (2 cerita unik/hari). Rekomendasi R&D: kunci ke A6. Belum diputuskan user; berkas belum diubah.

## 8.4 Sub-gate gambar pendukung (DESAIN — `docs/DESAIN_QC_GAMBAR_DAN_PROPS.md`, belum diratifikasi)

- **Cek keras foto bukti (6):** watermark generator terlihat; anatomi rusak pada subjek yang terlihat jelas; teks ngawur yang mengundang dibaca; gagal uji pantulan pemotret; kadar anomali mistis salah (terlalu eksplisit); isi bertabrakan dengan klaim naskah.
- **Rubrik skor 0–100:** realisme jepretan HP **30**, kesesuaian konteks/setting **25**, konsistensi naskah **20**, kebersihan artefak halus **15**, komposisi bubble **10**. Pita usulan: ≥ 85 lolos; 70–84 regenerasi terarah satu kali; < 70 tolak.
- **Gerbang foto profil:** serba-keras (5 cek, tanpa pita skor) karena foto profil adalah aset permanen per tokoh; foto profil baru untuk tokoh yang sudah punya foto kanonis wajib lolos cek orang-yang-sama.
- **Kelas cacat gambar:** `GAG-GAM-01` anatomi, `-02` teks ngawur, `-03` wajah tidak konsisten, `-04` konteks setting meleset, `-05` gaya terlalu AI, `-06` kadar anomali salah, `-07` pantulan pemotret, `-08` komposisi bubble buruk (gejala `GAG-REN`, akar Visual Evidence).
- **Metrik usulan:** M12 (skor realisme gambar rata-rata per jendela 7 hari/min 20 gambar), M13 (tingkat hard-fail per 20 gambar) — dihitung **per sumber gambar** (lihat kriteria "setara" di Bagian 14.2).
- **Voice note & props (aturan pakai, bukan gerbang):** VN adalah tekstur, bukan pembawa isi (tidak bisa diputar pembaca; tidak ada TTS); kuota lembut 1–2 VN per part, tidak di dua slide berurutan, tidak di slide 1; durasi realistis 3–20 detik (dump panik 30–60); **aturan reveal keras: fakta kritis tidak boleh hanya hidup di dalam VN** — wajib mendarat juga di bubble teks. Cek visual usulan VN-1..VN-4 (waveform tampil; label durasi cocok persis dengan `duration_seconds`; sisi & indikator mic konsisten; bukan tempelan) berstatus cek pengamatan sampai disahkan.

## 8.5 Metrik Lapis S (M1–M11; `docs/LAPIS_SWABELAJAR.md` Bagian 4 + `agents.json`)

Dihitung per siklus dari artefak; jendela pembanding 7 hari / minimal 5 cerita (di bawah itu = observasi). M1 skor QC teks rata-rata + sebaran sub-skor (arah: naik, tanpa komponen memburuk); M2 skor `hook_qc` rata-rata + jumlah part tanpa reveal (tanpa reveal selalu 0); M3 putaran revisi rata-rata (turun); M4 tingkat DLQ (turun); M5 tingkat lolos Visual QC pertama (naik); M6 render ulang rata-rata (turun); M7 temuan QA Frontend per ronde per kelas (turun untuk kelas yang sama); M8 waktu siklus produksi (turun/stabil tanpa mengorbankan M1–M7); M9 pesan terjawab tepat waktu → 100% & kedaluwarsa → 0; M10 fraksi hipotesis Growth yang bertahan di data berikutnya (naik); M11 kejadian anomaly & breaker (konteks, bukan target). Pagar anti-Goodhart: metrik jaga tidak boleh dikorbankan demi metrik target; skor dan kuota bukan target tulis/hitung; views bukan tujuan.

## 8.6 Angka contoh terverifikasi — KAS-001

Dari laporan tersimpan `output/KAS-001_Part1/visual_qc_report.json`: status **PASS**, `programmatic_check_score` **100,0**, **92/92 cek lolos** (9 cek × 10 slide + 2 cek data). Set regresi emas dibekukan di `output/golden/KAS-001/` (10 master, MD5 identik dengan hasil dry-render). Angka visual_qc yang lebih lama di dokumen audit (54/54, lalu 56/56) adalah potret versi alat yang lebih awal — angka tersimpan terakhir adalah 92/92.

---

# 9. Lapis S — sistem swabelajar

Sumber: `docs/LAPIS_SWABELAJAR.md` (752 baris, mandat user 2026-12-02 21:26). Status tertulis: diterapkan pada level dokumen & prosedur.

## 9.1 Siklus belajar 7 langkah (per siklus produksi)

(a) **Catat** pengalaman terstruktur per run (hasil tiap gerbang, kegagalan terklasifikasi, koreksi manusia, tanggapan pesan sebaya) → (b) **Refleksi** agen lewat amplop pesan (BUKTI atau label HIPOTESIS wajib) → (c) **Konsolidasi** oleh Orchestrator di awal siklus berikutnya (tutup rantai selesai, tandai kedaluwarsa, pastikan usulan punya pemilik + metrik target + rencana verifikasi) → (d) **Usulan perbaikan berformat wajib** `PERBAIKAN | POLA | BUKTI | SEBAB DUGAAN | USULAN | EFEK DIHARAPKAN | CARA MENGUKUR | TINGKAT WEWENANG | RISIKO MUNDUR` (tanpa BUKTI atau CARA MENGUKUR tidak diproses) → (e) **Penerapan** sesuai tingkat wewenang → (f) **Verifikasi regresi** (perubahan yang menyentuh kontrak/renderer/fixture wajib lolos ulang set regresi emas A8; frontend wajib uji regresi QA penuh) → (g) **Pencatatan permanen** di dokumen agen pemilik + `docs/research/IDE_BANK.md`, termasuk pembelajaran negatif (perbaikan yang gagal/dibalik).

## 9.2 Registri kesalahan (5 kelas `GAG-*`)

Registri adalah klasifikasi + hitungan dari log yang sudah ada (bukan tabel baru; pada fase dokumen hidup sebagai rekap berkala R&D):

| Kode | Kelas | Pemilik pertama |
|---|---|---|
| `GAG-KON` | Konten — naskah/brief ditolak atau cacat makna (skor QC < 85, komponen < 70, `hook_qc` ≤ 10, Detail Detektif hilang) | Chat Writer / Research Brief |
| `GAG-REN` | Render — hasil render cacat/gagal (VISUAL_FAIL, cek keras alat gagal, berkas hilang/≤ 50 KB, placeholder terdeteksi) | Renderer |
| `GAG-QC` | QC — gerbang salah menilai/bocor (lolos teks tetapi gagal visual sebab teks; skor tak konsisten) | Quality Gate / Visual QC |
| `GAG-SIS` | Sistem — infrastruktur/jadwal/anggaran/idempotensi (breaker terpicu, publikasi ganda tertahan klaim, pesan kedaluwarsa tak tertangani) | Orchestrator |
| `GAG-KOM` | Komunikasi — putaran belajarnya sendiri macet (pesan tak terjawab lewat batas, hop berlebih, konflik tak dieskalasi) | Orchestrator + R&D |

Aturan keras registri: pola sama (kelas + sebab) tercatat **≥ 3×** dalam jendela berjalan **wajib** menjadi proposal cek/aturan permanen dari R&D ke pemilik gerbang; entri kegagalan **tidak boleh dihapus/ditulis ulang** — hanya boleh ditambah status `TERATASI` + tanggal + bukti. Kelas gambar `GAG-GAM-*` (Bagian 8.4) adalah sub-kelas usulan yang belum masuk dokumen induk ini (Perlu Keputusan).

## 9.3 Tingkatan wewenang keputusan

- **(a) Boleh otomatis (wilayah sendiri):** penyempurnaan prompt/dokumen di wilayah agen itu sendiri yang tidak mengubah angka bisnis/kontrak/ambang/aturan user; perbaikan frontend oleh Frontend QA. Syarat: tercatat, bisa dibalik, dilaporkan.
- **(b) Usulan antar-agen:** perbaikan di wilayah agen lain hanya berlaku bila pemilik wilayah menjawab `DITERIMA`; penolakan wajib beralasan dan menutup rantai; konflik naik ke Orchestrator.
- **(c) Tidak pernah bisa diubah sendiri — selalu DECISION_NEEDED ke user (daftar tertutup):** 10 anchor A1–A10; kontrak & skema (`script-schema.json`, `schema.sql`, kode produksi); ambang gerbang apa pun; angka bisnis (budget cap, rasio portofolio, jeda part, jam tayang yang ditetapkan user, kuota gambar); aturan user yang terdokumentasi; protokol komunikasi dan dokumen Lapis S itu sendiri.

## 9.4 Rollback & anti-Goodhart

Perbaikan yang pada jendela pembanding tidak memperbaiki metrik target, atau menurunkan metrik target/metrik jaga di luar derau, **dibalik** oleh pemilik wilayah dan dicatat sebagai pembelajaran negatif. Metrik datar dua jendela berturut-turut → ditinjau outer loop; dipertahankan hanya dengan alasan non-metrik tertulis. Rollback tidak berlaku untuk keputusan user dan tidak pernah mengembalikan anchor.

## 9.5 Mekanisme permintaan skill

Setiap agen boleh meminta skill (playbook/metode kerja siap pakai) ke R&D sebagai pemroses tunggal, dengan format wajib ber-BUKTI (tanpa bukti tidak diproses), tercatat di `docs/research/REGISTRI_PERMINTAAN_SKILL.md` (ID `PSK-<YYYYMMDD>-<NNN>`; alur DIAJUKAN → DIRISET → DIUJI → DIADOPSI/DITOLAK → TERPASANG). Pencarian kandidat berurutan termurah/tercepat dan **sumber netral** (rak lokal → katalog K-Dense teradopsi → katalog resmi Anthropic → GitHub terbuka via Agent Reach; kandidat mirip dibandingkan head-to-head berdasarkan kualitas, bukan asal). Jalur aman pemasangan: arsip dibaca sebagai data; adopsi berbentuk teks/dokumen ke rak skill lokal; **skrip terbundel = data mati, tidak dijalankan** (aktivasi adalah langkah terpisah). Yang naik ke user dulu: paket yang memicu penandaan keamanan, butuh kredensial/login, aktivasinya menjalankan skrip, atau menyentuh tingkat (c). **Status registri hari ini: KOSONG — 0 permintaan** (mekanisme berlaku sejak 2026-12-02; belum ada agen yang mengajukan). Adopsi yang sudah terjadi: 14 skill metodologi K-Dense dipetakan ke 6 agen (0 pemasangan baru — semua sudah tersedia di rak lokal dari proyek lain); pemetaan tiga skill tambahan (unslop khusus lensa UI Frontend QA; Elephant-Goldfish sebagai rujukan metode protokol penilai bersih Quality Gate; katalog plugin resmi Anthropic sebagai sumber penemuan kandidat saja).

## 9.6 Aturan pelaporan & delegasi (mandat user)

- Ringkasan setiap usulan agen, proses belajar, dan perbaikan skill/cara kerja **wajib dilaporkan ke user sebagai laporan informasi** di chat (bukan permintaan persetujuan, tidak menahan pekerjaan).
- Keputusan tidak penting dijalankan saja lewat Muse + Orchestrator sesuai tingkat (a)/(b); hanya keputusan penting (anchor, kontrak/skema, ambang, kalibrasi, kredensial & publikasi, penyalaan autopilot) yang naik sebagai keputusan user.
- Setiap permintaan dalam konteks sistem pengembangan didelegasikan sejak awal ke agen rancangan pemilik bidangnya sebagai penanggung jawab + pelaksana; Muse berperan koordinator (memetakan, mendelegasikan, memverifikasi, mencatat, melaporkan); setiap laporan menyebut penanggung jawab, pelaksana, dan rantai delegasi.

## 9.7 Peta fase jujur Lapis S

Yang berjalan prosedural hari ini: putaran belajar sebagai prosedur tertulis, registri sebagai rekap R&D, verifikasi regresi nyata, metrik dapat dihitung manual. Yang **belum** ada (backlog Fase 3 `F3-S1..F3-S6`): pemicu refleksi otomatis pasca-run, konsolidasi terjadwal terprogram, penghitung metrik + dasbor tren, registri sebagai tampilan/kueri, penegakan rollback semi-otomatis, tampilan percakapan agen di Mission Control.

---

# 10. Kontrak naskah — `contracts/script-schema.json`

Sumber: `contracts/script-schema.json` (573 baris; JSON Schema draft 2020-12; `additionalProperties: false` hampir di semua objek). Satu dokumen = satu part dari satu cerita; kontrak pertukaran antara Chat Writer, Quality Gate, Visual Evidence, dan Renderer.

## 10.1 Struktur tingkat atas

Wajib: `story_meta`, `device_config`, `slides`. `conversation_history` diwajibkan secara kondisional (lihat 10.4).

- **`story_meta`** (wajib 7): `story_id` (pola alfanumerik), `niche` (enum dua niche), `part_number` (≥ 1), `has_next_part`, `title_internal`, `caption_sosmed`, `first_comment`. Opsional: `conversation_type` (enum `established|first_contact`, default `established`), `first_contact_reason`, `legacy_fixture` (penanda fixture lama pra-aturan-slide-2026-12-02; lint menurunkan pelanggaran rentang slide menjadi peringatan untuk naskah bertanda ini; bukan untuk produksi baru).
- **`device_config`** (wajib 5): `os` (`android|ios`), `theme` (`dark|light`), `contact_name`, `contact_status`, `wallpaper_style`.
- **`slides`**: array (skema: min 1, maks 20 — plafon finale). Tiap slide wajib: `slide_number`, `status_bar` (wajib 4: `time` format HH:MM, `battery_percent` 0–100, `signal_bars` 0–4, `network`), `messages`. Opsional: `overlay_text` (banner hook ≤ 12 kata di slide 1 / CTA seri di slide terakhir), `contains_reveal`, `ig_extension`.

## 10.2 Tipe pesan (enum persis 6)

`text`, `image`, `deleted`, `missed_call`, `voice_note`, `date_divider`. Setiap pesan wajib `id` + `type`. Syarat per tipe (blok if/then skema):

- `text` → wajib `sender`, `content`, `timestamp`.
- `image` → wajib `sender`, `image_id`, `image_brief_id`, `timestamp` (`image_brief_id` = deskripsi adegan saja, konvensi D-03).
- `deleted` → wajib `sender`, `timestamp`; `content` hanya boleh `"Pesan ini telah dihapus"`, `""`, atau null — tidak pernah isi asli.
- `missed_call` → wajib `sender`, `call_type` (`voice|video`), `label`, `timestamp`; dan **dilarang membawa `read_status`**.
- `voice_note` → wajib `sender`, `timestamp`, **`duration_seconds`** (integer ≥ 1). Opsional sah: `waveform` (array amplitudo 0–1), `reply_to`, `read_status`. (Kesimpulan desain QC: voice note sudah didukung penuh kontrak — tidak perlu perubahan skema.)
- `date_divider` → wajib `date_label`.

Field pesan lain: `read_status` (enum `read|delivered|sent`), `reply_to` (objek wajib `target_id` + `preview_sender` + `preview_text`), `caption`.

## 10.3 Aturan slide & `ig_extension`

Aturan substantif ditegakkan lint (bukan skema): inti TikTok 8–12 slide; slide inti terakhir wajib `contains_reveal: true`; slide `ig_extension: true` termasuk potongan IG (10–14) tetapi tidak terbit di TikTok, tidak boleh menjadi slide terakhir, dan tidak boleh memuat reveal utama; titik potong kedua platform harus sama. Bubble per slide 4–7 (`date_divider` tidak dihitung) — ditegakkan lint/QC, bukan `minItems` skema.

**Contoh terverifikasi (KAS-001 Part 1):** 10 slide inti (tanpa satu pun `ig_extension`); 56 pesan adegan utama (52 text, 1 image, 1 missed_call, 1 voice_note 7 detik, 1 deleted) + riwayat 4 pesan = 60 pesan; baterai status bar menurun monoton 42→36; jam 23:06→23:50; `contains_reveal` hanya di slide 10.

## 10.4 Riwayat percakapan: `established` vs `first_contact` (anchor A10)

- Default `established` (termasuk bila field tidak ditulis): dokumen **wajib** mempunyai `conversation_history` — objek berisi `date_label` (mis. "Kemarin") + `messages` (anjuran 3–5 bubble mundane hari sebelumnya, relevan tipis, **tanpa membocorkan twist**). Renderer menampilkannya di atas slide 1 dengan divider ganda (label riwayat, lalu "Hari ini").
- `first_contact` hanya sah dengan `first_contact_reason` (string, alasan logis mengapa ini kontak pertama — mis. istri sah pertama kali menghubungi nomor selingkuhan); skema menolak dokumen `first_contact` tanpa alasan itu, dan Quality Gate menolak alasan yang tidak benar-benar menuntut.
- Pelanggaran aturan ini adalah penolakan keras Quality Gate berapa pun skor totalnya.

---

# 11. Renderer — `renderer/` (microservice Node cadangan offline)

Sumber: `renderer/src/server.js` (140 baris), `renderer/src/render.js` (605 baris), `renderer/src/template.js` (545 baris), `renderer/package.json`, `renderer/README.md`, `renderer/Dockerfile`, `renderer/templates/wa-slide.html` (referensi struktur untuk manusia; template aktif dihasilkan kode `template.js`).

## 11.1 Posisi & teknologi

Microservice ini adalah **renderer internal v2 — cadangan offline**, bukan jalur utama (jalur utama: TheFake; lihat Bagian 7 & 15). Teknologi: Node.js ≥ 20, Express, Playwright Chromium, Sharp. Dependensi runtime hanya 3 (`express`, `playwright`, `sharp`). Dockerfile: basis `node:20-bookworm`, memasang Chromium Playwright, `EXPOSE 8080`, healthcheck tiap 30 detik.

## 11.2 Endpoint

- **`GET /health`** — tanpa auth. Mengembalikan status, versi, port, `output_dir`, boolean `api_key_configured`, ukuran, ambang berkas minimum. (Catatan audit U-07: endpoint ini memaparkan `output_dir` + boolean kunci terkonfigurasi tanpa auth — diterima untuk Fase 1, pengerasan dijadwalkan Fase 3.)
- **`POST /render-carousel`** — wajib API key. Body JSON maks 50 MB; bentuk fleksibel (`{script, images}`, atau `script_json`, atau Script JSON langsung). Foto bukti per `image_id` boleh berupa path lokal, data-URI base64, atau objek `{path}`. Opsi `dry_run: true` mengizinkan placeholder foto bukti. Respons sukses: `200 {status: "RENDER_OK", duration_ms, story_code, part_number, slide_count, sizes, files, validation}`. Respons gagal: `401 UNAUTHORIZED`; `400 INVALID_SCRIPT`; `500 RENDER_FAILED` (pemutus arus/kegagalan render); `413 PAYLOAD_TOO_LARGE`; `400 INVALID_JSON`; rute tak dikenal `404 NOT_FOUND`.

## 11.3 Keamanan API key

Header **`X-API-Key`** dibandingkan terhadap env server `RENDERER_API_KEY` dengan perbandingan *constant-time* (`crypto.timingSafeEqual`, cek panjang dulu). Bila env belum diatur di server, middleware **gagal-tertutup**: semua request ditolak `500 SERVER_MISCONFIGURED` (bukan lolos), dan server mencetak peringatan saat start. Kunci renderer ini adalah kunci buatan sendiri user (Bagian 12) — bukan kredensial pihak ketiga.

## 11.4 Cara render bekerja (10 langkah, dari `render.js`)

1. **Validasi awal** (`validateScriptBasics`, jaring pengaman terakhir — bukan pengganti lint): meta cerita, aturan `first_contact`/`established`, syarat per tipe pesan (VN wajib durasi, divider wajib label, `missed_call` tanpa `read_status`, `deleted` hanya teks standar), status bar lengkap. Pelanggaran → `RENDER_FAILED` berisi daftar masalah.
2. **Arsip naskah:** folder `{story_code}_Part{part}` dibuat, `script.json` ditulis (kode cerita disanitasi ke `[a-zA-Z0-9_-]`).
3. **Persiapan foto bukti:** tiap `image_id` diresolusi (Buffer/path/data-URI/base64/objek); bila tidak ada foto, dibuat placeholder buram SVG dan id-nya dicatat.
4. **Penegakan placeholder (B-13):** placeholder yang tidak kosong **menolak render sebelum berkas slide ditulis**, kecuali mode dry-run eksplisit (`dry_run: true` atau env `ALLOW_PLACEHOLDER_EVIDENCE=1`); pada dry-run placeholder tetap dilaporkan di respons.
5. **Filter anti-AI foto bukti (Sharp):** putar → resize maks 900×900 → composite noise acak → JPEG kualitas **62**, subsampling 4:2:0 (fallback: JPEG q62 polos + peringatan konsol).
6. **Render master (Playwright):** Chromium headless (argumen `--no-sandbox` dst.), viewport 1080×1920 per slide; slide 1 menjalankan `fitHistoryBubbles` (menyembunyikan bubble riwayat terawal satu per satu sampai muat — divider ganda tidak pernah disembunyikan); semua slide menjalankan `autoFitMessages` (skala konten turun bertahap sampai min 0,55 bila meluber); screenshot JPEG kualitas 94.
7. **Pemutus arus master:** jumlah berkas slide = jumlah slide di naskah DAN tiap berkas > 51.200 byte; gagal → `RENDER_FAILED`.
8. **Turunan IG (Sharp):** master di-resize proporsional ke tinggi 1350 (lebar 759), ditempel di tengah kanvas hitam murni 1080×1350, JPEG q94.
9. **Cek pilar informasional:** strip 100 px kiri/kanan berkas IG pertama disampel (hitam bila kanal maks ≤ 10/255) — hasilnya info di respons, bukan pemblokir (penilaian mengikatnya adalah pekerjaan Visual QC).
10. **Hasil:** objek berisi folder cerita, jumlah slide, ukuran, daftar berkas, `evidence_placeholders`, dan ringkasan validasi; browser selalu ditutup (`finally`); galat non-RENDER_FAILED dibungkus ulang menjadi `RENDER_FAILED`.

Template (`template.js`) menghasilkan satu dokumen HTML mandiri per slide tanpa aset eksternal: status bar (jam, bar sinyal sesuai `signal_bars`, jaringan, baterai), header kontak (avatar inisial berwarna deterministik dari hash nama), palet WA Android gelap yang sama dengan harness Python (`#0b141a`, `#202c33`, `#005c4b`, `#e9edef`, `#8696a0`, `#182229`, centang read `#53bdeb`) + tema terang, wallpaper doodle SVG sangat samar + lapisan grain, bubble berekor dengan centang SVG inline per `read_status`, kutipan `reply_to` (mengindeks pesan lintas slide dan riwayat), tampilan khusus `deleted`/`missed_call`/`voice_note` (waveform 30 bar deterministik dari hash id + durasi `M:SS` dari `duration_seconds`)/`date_divider`/`image`, banner overlay, dan kolom input dekoratif.

## 11.5 Status verifikasi — JUJUR

- **Render end-to-end microservice Node (Playwright) TIDAK PERNAH dijalankan di mesin ini** — dependensinya belum terpasang sejak Fase 1. Yang terverifikasi: `node --check` pada berkas sumber, uji unit logika template & validasi (8/8 pada audit Fase 1), dan konsistensi desain dengan harness Python yang benar-benar berjalan.
- Bukti fisik yang konsisten: `renderer/output/` kosong (hanya `.gitkeep`).
- README renderer sendiri tidak mengklaim pernah dijalankan — hanya memberi instruksi menjalankan lokal/Docker dan contoh `curl`.
- Yang **sudah** benar-benar berjalan di mesin ini: harness `dry_render.py` (menghasilkan 10 master + 10 turunan IG KAS-001 yang lolos `visual_qc` 92/92) dan prosedur TheFake manual (set preview 10 PNG). Keduanya bukan microservice Node.

---

# 12. Keamanan & kredensial

## 12.1 Aturan kunci (berlaku di seluruh proyek)

- Nilai rahasia **tidak pernah** muncul di frontend, konsol, log, data mentah tersimpan, konteks chat AI, atau chat biasa. Di repo: `.env.example` (24 nama variabel, semua nilai kosong — terverifikasi) adalah satu-satunya daftar nama; berkas `.env` asli dilarang commit.
- Pemindaian pola secret di seluruh repo pada audit ulang 2026-12-03: **0 temuan**.
- Kunci backend (`SUPABASE_SERVICE_ROLE_KEY`) hanya di server; frontend fase live hanya membaca SELECT-only lewat peran `authenticated` (Bagian 3.2).
- Satu `GEMINI_API_KEY` untuk semua agen (Bagian 5.3); diserahkan satu kali.

## 12.2 Model serah terima (yang akan dipakai, belum terjadi)

Serah terima dirancang **per layanan, pada saat layanan itu disambungkan di Fase 3** — bukan satu formulir raksasa: nilai dimasukkan user lewat **kartu brankas aman (secure vault card)** per layanan, masuk ke penyimpanan aman tanpa melewati chat dan tanpa pernah ditampilkan mentah ke Muse; tiap nilai langsung diuji hidup saat penyambungannya. Penyedia multi-secret (Meta, TikTok, Drive) yang tidak muat di kartu satu-kunci diatur sebagai secret sisi-server pada langkah integrasinya masing-masing. **Status hari ini: serah terima BELUM dilakukan untuk layanan apa pun.**

## 12.3 Kelompok kredensial Fase 2 (nama saja — nilai disiapkan user, belum diserahkan)

Sumber: `docs/FASE2_CHECKLIST.md` + `.env.example` (24 variabel; 23 nilai serah terima + 1 non-serahan). Delapan kelompok:

| # | Kelompok | Isi (nama variabel) | Catatan status |
|---|---|---|---|
| 1 | Supabase | `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_ANON_KEY` + 1 akun admin | Disiapkan user 2026-12-03 |
| 2 | Gemini API | `GEMINI_API_KEY` | Disiapkan user |
| 3 | Google Drive | `GOOGLE_DRIVE_CLIENT_ID`, `GOOGLE_DRIVE_CLIENT_SECRET`, `GOOGLE_DRIVE_ROOT_FOLDER_ID` (+ refresh token ditukar bersama di Fase 3) | Disiapkan user |
| 4 | Telegram | `TELEGRAM_BOT_TOKEN` (+ chat ID di Fase 3) | Disiapkan user |
| 5 | Instagram (Meta) | `IG_ACCESS_TOKEN`, `IG_USER_ID`, `IG_APP_ID`, `IG_APP_SECRET` + ID konfigurasi Unified Login | Lengkap disiapkan 2026-12-03 (akun Creator, jalur Unified Login, 6 izin, token system-user tanpa kedaluwarsa) |
| 6 | TikTok | `TIKTOK_CLIENT_KEY`, `TIKTOK_CLIENT_SECRET` (access/refresh token + open ID dari OAuth di Fase 3) | Kunci sudah dicatat user; paket formulir/produk = Fase 3 (Bagian 15) |
| 7 | Threads | `THREADS_ACCESS_TOKEN`, `THREADS_USER_ID` (user ID dapat diturunkan dari token via API di Fase 3) | Token disiapkan user 2026-12-03 |
| 8 | Renderer & Admin | `RENDERER_API_KEY` (kunci buatan sendiri), `ADMIN_PIN` (pilihan sendiri) | Disiapkan user 2026-12-03 |

`RENDERER_BASE_URL` adalah satu-satunya variabel non-serahan — diisi saat deploy Fase 3. Kotak centang di berkas checklist sendiri masih tampil `[ ]` (dokumen itu daftar isi serah terima, bukan catatan penyelesaian; status penyelesaian tercatat dari laporan user 2026-12-03 malam: seluruh persiapan selesai).

---

# 13. Status fase & keputusan

## 13.1 Status fase

| Fase | Status | Bukti / catatan |
|---|---|---|
| **Fase 1 — Fondasi** | **SELESAI** | Skema 6 tabel, kontrak naskah, 11 piagam agen + `agents.json`, graph 15/27/10, renderer Node (kode), alat lint/visual_qc/dry-render/planner berjalan, KAS-001 lolos lint 0/0 + visual_qc 92/92 + set regresi emas dibekukan, Mission Control mode simulasi. Tiga audit terdokumentasi (Bagian 13.2). |
| **Fase 2 — Persiapan kredensial** | **SELESAI (persiapan)** | Seluruh 23 nilai + 1 akun admin disiapkan & dicatat user (2026-12-03), termasuk konfigurasi Meta Unified Login + token IG/Threads. **Serah terima nilainya ke sistem: BELUM.** |
| **Fase 3 — Integrasi live + runtime graph** | **BELUM MULAI** | Menunggu: serah terima → ronde desain pra-Fase-3 → penyambungan per layanan (migrasi Supabase + bucket, Gemini + verifikasi kuota proyek nyata + uji grounding, Drive refresh token, Telegram chat ID, TikTok OAuth + produk + formulir + verifikasi URL ulang, Threads, deploy renderer, Mission Control mode live, 1× uji end-to-end). Tanpa publikasi. |
| **Fase 4 — Kalibrasi 7 hari → autopilot** | **BELUM MULAI** | Cerita ditahan `pending_human`; ukur tingkat lolos QC, kelunakan Hydrogen (klausul eskalasi), biaya vs amplop; keputusan Tier 1 dari bukti; persetujuan akhir user sebelum autopilot. |

**Aturan yang mengikat semua fase:** tidak ada publikasi ke akun publik sebelum kalibrasi Fase 4 selesai + persetujuan akhir user.

## 13.2 Riwayat audit sistem (semua terdokumentasi di repo)

- **Audit Fase 1 (2026-12-01, `docs/AUDIT_FASE1.md`):** 42 temuan (Kritis 1, Tinggi 15, Sedang 17, Rendah 9). 19 item "Perlu Keputusan" dieksekusi atas keputusan user pada hari yang sama; satu sub-item (ekstraksi blok logging bersama) tertunda ke Fase 3.
- **Audit Sistem Penuh (2026-12-02, `docs/AUDIT_SISTEM_PENUH_2026-12-02.md`):** 23 temuan (Kritis 0, Tinggi 1, Sedang 6, Rendah 16); 15 perbaikan diterapkan dalam wewenang terdelegasi; suite tetap hijau; graph terverifikasi 15 node/27 edge/10 anchor.
- **Audit Ulang (2026-12-03, `docs/AUDIT_ULANG_2026-12-03.md`; penanggung jawab Agen R&D):** regresi 15 perbaikan LOLOS PENUH; 10 temuan baru, semua Rendah (8 diperbaiki, 2 diterima beralasan); pemindaian secret repo 0 temuan; pelajaran permanen U-09 (memverifikasi perbaikan angka wajib menghitung ulang enumerasi sumbernya).
- **Backlog eksekusi (`docs/BACKLOG_EKSEKUSI.md`):** 55 baris (47 diterapkan, 2 diterapkan-sebagian, 6→5 tertunda) — sisa terbuka terkonsentrasi di Fase 3 (otomasi pesan Kom-2/3, tampilan percakapan agen Kom-4, metrik dini anomaly B-09, ekstraksi logging C-03) dan Fase 4 (panen komentar, uji A/B hook).

## 13.3 Perlu Keputusan yang MASIH TERBUKA

| ID | Isi | Tingkat / catatan |
|---|---|---|
| PK-1 | Samakan bunyi `qc_notes` menjadi **tiga kunci** di anchor A7 (`graph.yaml`) + komentar `schema.sql` | Menyentuh anchor beku; fakta operasionalnya sudah tiga kunci |
| PK-2 | Kunci batas unggahan: frasa "2–3 unggahan/hari" (piagam Social Officer) vs anchor A6 (2 cerita unik/hari) | **Tinggi** — angka bisnis + anchor; rekomendasi R&D: kunci ke A6 |
| PK-3 | Registri kesalahan sebagai artefak bernama di graph | Dokumenter selama fase dokumen; nilai ulang saat F3-S4 dirancang |
| PK-4 | Keputusan produksi keterbatasan TheFake L1/L2 (Bagian 15) + pemisahan model verifier–executor (G-02) untuk Fase 3 | Berdiri sejak pekerjaan sebelumnya |
| PK-RUTE-01 | Visual QC: piagam menugaskan cek semantik vision ("foto terlihat AI") vs keputusan rute yang menyebut QC visual kode murni | Rekomendasi tercatat: pertahankan cek vision. Kaitan: desain sub-gate gambar (Bagian 8.4) mensyaratkan penilaian vision tetap ada — memilih "kode murni" menggugurkan rubrik skor gambar itu |
| Desain QC gambar/VN (8 butir) | Ambang sub-gate gambar; kunci `image_qc` di `qc_notes`; cek VN-1..4 menjadi cek keras; taksonomi `GAG-GAM-*` + M12/M13 masuk dokumen induk Lapis S; props baru per paket (lokasi → label Diteruskan → dokumen/file → panggilan terjawab); rumah peta foto profil kanonis (rekomendasi: buku fakta seri); kaitan PK-RUTE-01; kuota VN keras (ditunda sampai pelanggaran berulang ≥ 3×) | Masuk agenda ronde desain pra-Fase-3 (disetujui user 2026-12-04 00:26 untuk dibahas di ronde itu) |
| Hugging Face (5 butir) | Akun HF gratis milik user + mode (manual web vs token aman); daftar putih/hitam lisensi sebagai ikatan resmi; kriteria "setara" sebagai ambang mutu; penamaan sumber `manual-hf`; Space ZeroGPU privat proyek (opsional, syarat akun > 30 hari) | Riset selesai 2026-12-04; menunggu keputusan user (Bagian 14.2) |

## 13.4 Keputusan yang SUDAH diambil tetapi BELUM dieksekusi

1. **Pemisahan Story Architect** menjadi agen mandiri (opsi B, 2026-12-03 21:51) — dieksekusi di ronde desain pra-Fase-3.
2. **Ops Guardian** dibentuk sebagai agen pendukung; **buku fakta seri** sebagai artefak Arsitek; **perbaikan `publish_logs.platform` +`'threads'`** (ketiganya disetujui 2026-12-03 22:24 sebagai isi ronde desain pra-Fase-3).
3. **Strategi tier free-tier-dulu** + mekanisme profil SIMULASI/PRODUKSI dengan auto-switch model (2026-12-03 22:21) — profil dibangun saat penyambungan Fase 3.
4. **Riset dua tahap** Research Brief (Flash-Lite kumpul → Hydrogen nilai, 2026-12-03 22:13) — sudah tercermin di `model_routing` + Space; penyambungan runtime-nya Fase 3.
5. **Kanal Threads** ditambahkan (2026-12-03 18:27) — sudah tercermin di piagam Social Officer, checklist, `.env.example`, Space; skema database belum (Bagian 3.3).
6. **Handle `@ceritacentangbiru`** untuk IG + TikTok, nama "Cerita Centang Biru", penanda seri per niche (2026-12-03) — akun sudah dibuat user; situs legal live di GitHub Pages.

---

# 14. Riset yang sudah diterapkan / diriset

## 14.1 Riset jumlah slide & cliffhanger (diterapkan 2026-12-02)

Sumber: `docs/research/RISET_JUMLAH_SLIDE_2026-12-02.md` (data platform: ribuan slideshow TikTok & ratusan ribu carousel IG dari sumber yang dikutip dokumen). Temuan inti: jumlah slide bukan variabel utama — yang utama adalah jarak tempuh cerita per part (mini-arc utuh); aturan lama "selalu 6 slide" ditinggalkan. Yang diterapkan ke kontrak/lint/piagam: rentang inti TikTok 8–12 (default 9–10), potongan IG 10–14 lewat `ig_extension`, struktur mini-arc wajib, checklist hook Quality Gate menjadi sub-gate 10 item/20 poin (Bagian 8.1), dan KAS-001 diperpanjang dari 6 menjadi 10 slide inti. Bubble per slide 4–7 (±40–70 kata).

## 14.2 Riset sumber gambar ganda — API vs Hugging Face (diriset 2026-12-04, BELUM diterapkan)

Sumber: `docs/research/RISET_SUMBER_GAMBAR_GANDA_HF_2026-12-04.md` (Agen R&D) + `output/hf-pilot/PILOT_LOG.md`. Gagasan user: dua sumber generate gambar saling silang — API (Nano Banana) dan manual di Hugging Face memakai model gratis (pola yang sama dengan generate fake-chat manual di web TheFake) — dengan mutu setara API.

- **Jalur gratis HF yang benar-benar hidup: hanya Spaces ZeroGPU.** Dari dokumen resmi HF: kuota GPU 2 menit/hari tanpa login, **5 menit/hari akun gratis**, 40 menit/hari PRO; reset 24 jam; GPU bersama dengan antrean berprioritas. Volume proyek (≤ 4 gambar baru/hari) muat untuk foto bukti tetapi mepet. **Inference API gratis HF sudah mati**: dokumen pricing resmi menyatakan akun gratis berhak kredit "None" (harus beli kredit/PRO); panggilan uji riset juga tidak dilayani.
- **Pilot langsung GAGAL — dan itu temuan:** panggilan terprogram anonim ke dua Space ZeroGPU resmi (FLUX.1-schnell + Z-Image-Turbo) diterima antrean, mulai memproses, lalu **ditolak di alokasi GPU** (3× percobaan termasuk User-Agent browser; pola identik di kedua Space → penolakan di lapisan ZeroGPU, bukan Space-nya). Kuota anonim berlaku lewat sesi web, bukan panggilan terprogram. Jadi sumber kedua hanya bisa berbentuk **manual web** (persis pola usulan user) atau **token akun** lewat serah terima aman. Tidak ada gambar pilot yang dihasilkan; tidak ada akun dibuat; tidak ada kredensial diminta.
- **Jebakan lisensi (temuan terpenting):** yang aman untuk konten termonetisasi hanya model **Apache 2.0** — FLUX.1-schnell, FLUX.2 [klein] **4B saja** (versi 9B non-komersial), keluarga Qwen-Image/Qwen-Image-Edit, Z-Image-Turbo. **Tidak aman: seluruh keluarga FLUX [dev] (termasuk Kontext [dev]) dan PuLID** — izin pakainya non-komersial dan secara eksplisit mengecualikan aktivitas menghasilkan pendapatan serta yang berdampak pada pengguna akhir, meskipun lisensinya menyatakan output bukan karya turunan. Posisi riset: teks lisensi menang atas perdebatan komunitas.
- **Konsistensi tokoh:** Nano Banana tetap kelas di atas untuk edit berreferensi; kebutuhan proyek sempit (profil dibuat sekali; foto bukti jarang boleh berwajah jelas). Padanan HF yang sah: FLUX.2 [klein] 4B (multi-referensi) dan Qwen-Image-Edit-2511 (konsistensi tokoh, tetapi model 20B yang rakus kuota). PuLID kuat secara teknik (kemiripan ArcFace 0,76 menurut repositorinya) tetapi gugur lisensi.
- **Protokol head-to-head (siap jalan, belum dijalankan):** 10 brief dibekukan (6 foto bukti lintas niche — termasuk uji teks struk, kadar anomali, konteks setting — + brief profil P1 + uji ulang konsistensi orang-yang-sama P2); penilaian **buta** (berkas diganti nama netral, sumber dibuka sesudah skor terkunci) memakai rubrik Bagian 8.4; sumber gambar wajib dicatat (`manual`/`api`, usulan nama `manual-hf` untuk HF). **Kriteria "setara" (ditulis sebelum uji):** selisih rata-rata skor ≤ 5 poin DAN tidak ada kelas hard-fail yang hanya muncul di satu sumber DAN tingkat hard-fail tidak lebih buruk — dinilai terpisah per jenis gambar. Metode silang kalibrasi: dual-generate per brief, QC memilih pemenang, yang kalah tetap tercatat; sesudah ≥ 20 gambar per sumber per jenis, M12/M13 per sumber memutuskan sumber default. Biaya uang protokol: Rp0; biayanya ± 4 hari menyicil kuota.
- **Rekomendasi R&D: ADOPSI DENGAN BATAS** — HF manual disahkan sebagai sumber silang foto bukti (daftar putih Apache saja); foto profil tetap API-dulu sampai jalur referensi HF lolos uji P2; keluarga [dev] daftar hitam untuk output terbit; pengesahan mutu menunggu hasil protokol, bukan riset ini. Nilai strategis: jalur Rp0 yang sah selama era free tier (saat API gambar Gemini memang belum menyala) + data M12/M13 nyata untuk keputusan Tier 1.

## 14.3 Riset rute model Gemini (diterapkan sebagai keputusan 2026-12-03)

Dirinci di Bagian 5.3–5.4. Fakta pendukung yang diriset dan tercatat di `docs/RUTE_MODEL_GEMINI.md`: kuota free tier per model per proyek (bukan per kunci); model gambar API berkuota 0 di free tier; Tier 1 prabayar mulai US$5 dan saldo nol menghentikan kunci (HTTP 402); Google AI Plus tidak memengaruhi kuota API (dokumen resmi AI Studio); pembayaran dari Indonesia hanya kartu kredit/debit non-prabayar Visa/Mastercard dengan transaksi online internasional berulang tanpa OTP per transaksi (debit bank digital kelas Jenius/Jago/blu yang umum lolos); grounding penelusuran Gemini 3+ berbagi jatah 5.000 kueri/bulan lalu US$14 per 1.000 kueri, dan jatah gratisnya tampaknya berada di sisi berbilling (di free tier murni, grounding model terbaru dilaporkan tidak tersedia — diperlakukan sebagai fitur Tier 1 dan wajib diverifikasi empiris di Fase 3). **Catatan kejujuran:** angka-angka kuota/harga ini adalah temuan riset dari sumber akhir 2026; Google tidak lagi menerbitkan tabel tetap — angka proyek yang sebenarnya ada di AI Studio dan wajib diverifikasi empiris saat Fase 3 dimulai (termasuk satu panggilan gambar uji).

## 14.4 Riset lain yang tercatat

- **Peta agen tambahan** (`docs/PETA_AGEN_TAMBAHAN.md`, 13 sumber luar): uji kelayakan agen baru = independensi penilai, artefak persisten ber-pemilik tunggal, atau irama kerja berbeda. Vonis: Ops Guardian (gerbang Fase 3), Continuity Editor (fungsi sekarang, agen mandiri sesudah peluncuran bersyarat pemicu: ≥ 2 seri aktif / ≥ 12 part terbit / ≥ 1 kontradiksi terbit / buku fakta > ±8.000 token), Compliance Checker (sesudah peluncuran/berpemicu; pedoman TikTok 2026 mewajibkan label AIGC untuk penggambaran realistis — relevan untuk foto bukti AI), Finance/Cost Controller **ditolak** sebagai agen (fungsi dilebur ke Ops Guardian + audit R&D; buka lagi hanya bila belanja > US$25/bulan), Community/Engagement **ditolak** sebagai agen otonom (maksimum kelak: perancang draf + persetujuan manusia, bersyarat > 50 komentar/minggu + kebijakan balasan user). Sembilan kandidat lain dipertimbangkan dan ditolak (keamanan/rahasia, meta-verifier runtime, eksperimen A/B, scout tren, penerjemah, caption/SEO, backup, penasihat hukum, prompt engineer).
- **Adopsi skill:** K-Dense (14 skill metodologi → 6 agen, 0 pasang baru); tiga skill (unslop = lensa UI Frontend QA saja; Elephant-Goldfish = rujukan metode protokol Goldfish Quality Gate; katalog plugin resmi = sumber penemuan kandidat). Aturan proyek: skill hanya dipakai untuk bidangnya sendiri; sumber skill netral; perbaikan berbasis skill wajib diukur sebelum–sesudah.
- **Uji alat render:** Zeoob gugur (watermark diagonal tak bisa dimatikan + jam status bar beku 9:41 — melanggar dua cek keras); TheFake terpilih sebagai mesin utama; HeyFake diterima untuk teks murni; odiff + Satori lulus uji pasang dan menjadi alat regresi/perencana (dokumen `docs/research/UJI_PASANG_SATORI_ODIFF_2026-12-02.md`, `BANGUN_PERENCANA_ODIFF_2026-12-02.md`).

---

# 15. Keterbatasan & risiko yang diketahui

1. **Renderer Node belum pernah jalan end-to-end** (Bagian 11.5) — jalur render otomatis cadangan belum terbukti; jalur yang terbukti adalah dry-render Python (harness uji) dan TheFake manual.
2. **Keterbatasan TheFake L1–L4 (terbukti pada set preview KAS-001, diterima user sebagai PREVIEW):** L1 chip tanggal terkunci — riwayat lintas hari terlabeli "Hari ini", tanpa divider ganda (menyentuh cek keras agen #10); L2 status `delivered` dirender biru seperti `read` (menyentuh cek keras #7); L3 teks sistem berbahasa Inggris; L4 slider baterai kelipatan 5%. Untuk produksi, cek keras **tidak dilonggarkan**; pemakaian hasil TheFake untuk publikasi menunggu keputusan user (PK-4). Set preview TheFake berisi 10 PNG 1215×2160 dengan 60 pesan verbatim.
3. **Paket TikTok belum tuntas:** produk belum ditambahkan ke aplikasi TikTok (urutan Fase 3: Login Kit dulu, lalu Content Posting API — tombol Add Content Posting nonaktif sebelum Login Kit); formulir detail aplikasi **tidak bisa disimpan sama sekali** saat ini karena kolom peninjauan (penjelasan ≤ 1.000 karakter + video demo) wajib bahkan untuk menyimpan, dan formulir tersimpan sebagai satu paket — akibatnya verifikasi URL prefix yang sudah berhasil secara interaktif (2026-12-03) **belum menetap**; verifikasi ulang di Fase 3 murah karena berkas tanda tangan tetap live di repo GitHub Pages. Video demo untuk peninjauan akan direkam dari integrasi sandbox yang benar-benar bekerja di Fase 3.
4. **Skema belum memuat Threads** (Bagian 3.3) — log terbit Threads akan ditolak database sampai perbaikan A7 dieksekusi.
5. **Kuota free tier sempit & berubah-ubah:** bucket per model per proyek; Hydrogen 20/hari dipakai bersama oleh tiga peran penilai; angka resmi proyek hanya bisa diverifikasi di AI Studio saat Fase 3. Gambar API = 0 di free tier (foto manual selama simulasi/kalibrasi awal).
6. **Grounding di free tier tidak pasti** (Bagian 14.3) — tahap 1 riset berjalan dari bahan pasokan + API platform selama free tier; grounding diperlakukan sebagai fitur Tier 1 sampai terbukti sebaliknya.
7. **Putaran belajar belum pernah berjalan:** log komunikasi kosong, registri permintaan skill kosong, metrik Lapis S belum pernah dihitung dari data live (belum ada data live). Seluruh klaim "sistem belajar" hari ini adalah klaim desain prosedural.
8. **Graph belum runtime:** tidak ada mesin yang mengeksekusi graph; penjadwalan rancangan (cron 06:00/tiap 3 jam/23:00) belum ada yang berjalan; Mission Control masih mock (laporan front end pendamping merinci, termasuk dua ketidaksesuaian tampilan: form batas gambar 8 vs kunci 2, dan klaim teks graph tampilan 16 node/29 edge vs 13 node/19 edge yang benar-benar digambar).
9. **`suggested_model` lama belum diselaraskan** dengan rute model 2026-12-03 (Bagian 5.3) — pembaca berkas mentah dapat menemukan nama model lama ("gemini-pro") yang sudah tidak otoritatif.
10. **Ambang berkas antar-alat tidak seragam persis** (50.000 vs 51.200 byte, Bagian 8.2) dan endpoint `/health` renderer memaparkan info konfigurasi tanpa auth (U-07, pengerasan Fase 3).
11. **Satu-satunya contoh cerita adalah satu part dari satu cerita** (KAS-001 Part 1); belum ada Part 2, belum ada cerita kedua yang diproduksi sistem; rasio portofolio, hipotesis growth, dan jam tayang optimal masih nilai awal rancangan, bukan hasil data.
12. **Risiko platform:** kebijakan API/peninjauan Meta & TikTok berubah-ubah (terbukti pada alur Unified Login Meta dan formulir TikTok); persetujuan aplikasi TikTok adalah gerbang eksternal yang tidak dikendalikan proyek.

---

# 16. Glosarium istilah internal

| Istilah | Arti awam |
|---|---|
| Anchor (A1–A10) | Aturan/ambang yang dibekukan; tidak boleh diubah agen mana pun; perubahan hanya lewat keputusan user |
| Amplop pesan | Format pesan standar antar-agen (ID, dari/ke, jenis, topik, bukti, tindak lanjut, batas tanggapan) |
| APPROVED / REJECTED | Putusan Quality Gate untuk teks naskah (lolos ≥ 85 + lantai 70 / ditolak) |
| VISUAL_PASS / VISUAL_FAIL | Putusan Visual Authenticity QC untuk hasil render |
| Circuit breaker (pemutus arus) | Batas keras otomatis yang menghentikan proses sebelum membengkak (revisi, budget, anomaly) |
| Cliffhanger | Potongan cerita yang sengaja menggantung di titik paling menegangkan |
| DECISION_NEEDED | Jenis pesan/keputusan yang wajib naik ke Orchestrator atau user |
| DLQ (`failed_dlq`) | Dead-letter queue — status akhir cerita yang gagal sesudah semua percobaan habis; hanya manusia yang boleh menghidupkannya lagi |
| Dry run / dry render | Uji render tanpa jalur produksi (harness Python lokal) |
| Edge / node | Garis hubungan / titik (agen, alat, manusia) pada graph arsitektur |
| FAN_IN / FAN_OUT | Titik penggabungan banyak masukan / penyebaran satu keluaran ke banyak tujuan |
| GAG-\* / GAG-GAM-\* | Kode kelas kegagalan pada registri kesalahan (sistem / khusus gambar) |
| Golden / regresi emas | Set acuan beku KAS-001; hasil baru dibandingkan terhadapnya (odiff) agar perubahan tidak diam-diam menurunkan mutu |
| growth_memory | Tabel "otak" lingkaran belajar: hipotesis menang, pola terlarang, rasio portofolio, jam tayang |
| Grounding | Kemampuan model AI menelusur web saat menjawab (di proyek ini: bawaan Gemini API) |
| Human Gate | Node user (manusia) di graph: persetujuan kalibrasi, keputusan kontrak/skema, reaktivasi DLQ |
| Idempoten | Operasi yang aman diulang tanpa efek ganda (satu cerita tidak terbit dua kali di platform yang sama) |
| ig_extension | Slide tambahan khusus potongan Instagram yang tidak terbit di TikTok |
| Kill list | Daftar pola cerita yang terbukti gagal dan dilarang diulang |
| Lapis S | Lapisan swabelajar (self-improving) sistem: siklus catat → refleksi → konsolidasi → perbaikan → verifikasi → catat permanen |
| Lint | Pemeriksaan mekanis otomatis oleh kode (tanpa AI) sebelum penilaian |
| M1–M13 | Metrik kesehatan sistem pada Lapis S (M12–M13 khusus gambar, masih usulan) |
| Mini-arc | Busur cerita mini yang utuh dalam satu part: setup → eskalasi → satu reveal → pertanyaan lebih besar |
| Mission Control | Space dasbor pemantau sistem (saat ini mode simulasi/mock) |
| Nano Banana | Nama kelas model gambar Gemini API (generasi gambar) |
| Outer loop | Lingkaran pengawasan di luar produksi harian (R&D + Frontend QA): audit, riset, perbaikan sistem |
| Perlu Keputusan (PK) | Butir yang menahan eksekusi sampai user memutuskan |
| Pillarbox | Teknik menurunkan master 9:16 ke 4:5 dengan batang hitam kiri/kanan, tanpa mengubah proporsi |
| Protokol Goldfish | Penilai (Quality Gate) sengaja hanya menerima artefak + anchor, bukan konteks/riwayat penulis — agar penilaian bersih |
| Reveal | Pengungkapan fakta yang dijanjikan part itu; satu part wajib punya tepat satu |
| RLS | Row Level Security — aturan akses per baris di PostgreSQL/Supabase |
| Service role | Peran backend Supabase yang melewati RLS; kuncinya rahasia dan tidak pernah di frontend |
| Tier 1 | Tingkat berbayar prabayar Gemini API (mulai US$5); berbeda dari langganan konsumen Google AI Plus/Pro |
| ZeroGPU | Skema GPU bersama gratis/berkuota di Hugging Face Spaces |

---

# Lampiran A — Verifikasi silang angka kunci (Quality Gate)

Metode: penghitungan ulang independen dengan parser (YAML/JSON) dan grep langsung pada berkas sumber, 2026-12-05. "Cocok" = angka di dokumen ini sama dengan hasil hitung dari berkas.

| # | Angka yang diperiksa | Klaim dokumen | Hasil hitung dari berkas | Vonis |
|---|---|---|---|---|
| 1 | Node graph.yaml | 15 | 15 (`graph.nodes`) | ✅ COCOK |
| 2 | Edge graph.yaml | 27 entri (DATA 14, GATE 5, FAN_OUT 3, FEEDBACK 3, FAN_IN 2) | 27 (`graph.edges`) | ✅ COCOK |
| 3 | Anchor beku | 10 (A1–A10, semua tidak dapat diubah agen) | 10 (`graph.anchors`) | ✅ COCOK |
| 4 | Keputusan tanpa-edge | 9 | 9 (`graph.tanpa_edge`) | ✅ COCOK |
| 5 | Tabel skema | 6 | 6 (`system_config, growth_memory, stories, publish_logs, agent_run_logs, agent_messages`) | ✅ COCOK |
| 6 | Index / policy RLS skema | 6 index / 4 policy SELECT-only | 6 `CREATE INDEX` / 4 `CREATE POLICY` | ✅ COCOK |
| 7 | `publish_logs.platform` | hanya `instagram, tiktok`; `threads` absen | `platform IN ('instagram', 'tiktok')`; kata "threads" 0× di schema.sql | ✅ COCOK (temuan terkonfirmasi) |
| 8 | Enum status cerita | 15 nilai | 15 nilai pada CHECK `stories.status` | ✅ COCOK |
| 9 | Agen di agents.json | 11 (9 pipeline + 2 pendukung); `pipeline_order` 9 | `agents[]` = 11 id; `supporting_agents` = 2 id; `pipeline_order` = 9 | ✅ COCOK |
| 10 | Jenis pesan komunikasi | 7 | 7 di `comms_protocol.message_types` + CHECK `agent_messages.msg_type` | ✅ COCOK |
| 11 | Metrik Lapis S di agents.json | M1–M11 | 11 entri `lapis_s.metrik_siklus` | ✅ COCOK |
| 12 | Bobot & ambang Quality Gate | 35/25/40; lolos ≥ 85; lantai 70; hook ≥ 15/20 | Tertulis di piagam + anchor A4 | ✅ COCOK |
| 13 | Ambang Visual QC | 11 cek keras; skor ≥ 90; bobot 30/25/20/25 | Tertulis di piagam + anchor A5 | ✅ COCOK |
| 14 | KAS-001 | 10 slide; 56 pesan utama + 4 riwayat = 60 | Parser JSON: 10 slide; 56 pesan; riwayat 4; total 60 | ✅ COCOK |
| 15 | Laporan visual_qc KAS-001 | PASS, skor 100,0, 92/92 cek | `output/KAS-001_Part1/visual_qc_report.json`: PASS, 100.0, 92/92 | ✅ COCOK |
| 16 | Variabel .env.example | 24 nama (23 serahan + 1 non-serahan) | 24 baris variabel; nilai semua kosong | ✅ COCOK |
| 17 | Tipe pesan kontrak naskah | enum 6 tipe | `text, image, deleted, missed_call, voice_note, date_divider` | ✅ COCOK |
| 18 | Graph pada tampilan Mission Control | teks mengklaim 16 node/29 edge; yang digambar 13 node/19 edge | Dihitung dari berkas Space oleh Frontend QA (laporan pendamping §2) | ⚠️ TIDAK COCOK di dalam Space itu sendiri — dicatat sebagai ketidaksesuaian tampilan vs graph resmi (15/27); angka 16/29 tidak ditemukan dasarnya di berkas mana pun |
| 19 | Batas gambar AI di Space | form konfigurasi menampilkan 8 | Anchor A6 + 5 rujukan lain di Space & repo = 2 | ⚠️ TIDAK COCOK — form adalah satu-satunya penyimpang (laporan pendamping §5) |

Catatan verifikasi: angka "22 variabel env" pada audit ulang 2026-12-03 tidak lagi berlaku — dua variabel Threads ditambahkan 2026-12-03 malam sesudah audit itu, sehingga hitungan kini 24. Angka visual_qc 54/54 dan 56/56 pada dokumen audit lama adalah potret versi alat terdahulu; angka tersimpan terakhir 92/92.

# Lampiran B — Peta berkas sumber utama

| Berkas | Isi |
|---|---|
| `graph/graph.yaml` | Definisi graph: node, edge, anchor, batas, tanpa-edge, aturan gabung |
| `supabase/schema.sql` | Skema database 6 tabel + index + RLS + realtime + seed |
| `contracts/script-schema.json` | Kontrak Script JSON (JSON Schema draft 2020-12) |
| `agents/agents.json` | Metadata mesin 11 agen: pipeline order, komunikasi, graph, Lapis S, rute model |
| `agents/*.md` (11) | Piagam tiap agen (misi, tugas, aturan, batas) |
| `renderer/src/{server,render,template}.js` | Microservice renderer cadangan offline |
| `tools/{script_lint.py, visual_qc.py, dry_render.py, slide_planner.mjs}` | Alat deterministik: lint, QC visual terprogram, harness dry-run, perencana slide |
| `samples/KAS-001/script.json` | Naskah contoh/acuan emas (10 slide, 60 pesan) |
| `docs/SISTEM_KOMUNIKASI_AGEN.md` | Protokol komunikasi antar-agen |
| `docs/LAPIS_SWABELAJAR.md` | Dokumen induk Lapis S (swabelajar) |
| `docs/RUTE_MODEL_GEMINI.md` | Penjelasan awam rute model per agen |
| `docs/DESAIN_QC_GAMBAR_DAN_PROPS.md` | Desain sub-gate gambar + voice note/props (belum diratifikasi) |
| `docs/PETA_AGEN_TAMBAHAN.md` | Pemetaan agen tambahan + temuan skema Threads |
| `docs/FASE2_CHECKLIST.md` | Daftar serah terima kredensial (8 kelompok) |
| `docs/AUDIT_FASE1.md`, `docs/AUDIT_SISTEM_PENUH_2026-12-02.md`, `docs/AUDIT_ULANG_2026-12-03.md` | Tiga laporan audit terdahulu |
| `docs/research/*` | Riset terapan: jumlah slide, sumber gambar ganda HF, adopsi skill, uji alat, log komunikasi, registri permintaan skill, bank ide |
| `output/golden/KAS-001/` | Set regresi emas (10 master TikTok beku) |
| `output/thefake/KAS-001/` | Set preview TheFake KAS-001 (10 PNG, diterima user sebagai preview) |
| `output/legal-site/` | Sumber situs legal GitHub Pages (index, terms, privacy) |
| `.env.example` | 24 nama variabel lingkungan (tanpa nilai) |

*— Akhir dokumen audit utama. Dokumen pendamping: `LAPORAN_FRONTEND_AUDIT_2026-12-05.md` (front end Mission Control) + salinan berkas front end di paket zip audit.*
