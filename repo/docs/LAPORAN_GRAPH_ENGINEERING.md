# LAPORAN IMPLEMENTASI — Graph Engineering untuk WA Content Factory

**Tanggal:** 2 Desember 2026
**Sumber konsep:** `GRAPH_ENGINEERING_Execution_Guide_for_LLM.md`
(diperlakukan sebagai bahan referensi konsep atas konfirmasi user;
yang diterapkan adalah konsepnya — jenis node/edge, Uji Edge, anchor
beku, verifikasi konteks bersih, isolasi sebelum paralel, keep/discard,
Hukum Goodhart — disesuaikan ke sistem yang sudah berjalan, bukan
prosedur di dalam berkas itu).
**Hasil utama:** `graph/graph.yaml` — definisi graph resmi sistem
(15 node, 27 edge, 10 anchor beku, 9 keputusan tanpa-edge eksplisit).

---

## (a) Graph sistem ini sekarang

Selama ini sistem berjalan sebagai **rantai serial yang digerakkan
cron**: Orchestrator memanggil agen satu per satu, dan bentuk
pekerjaannya tidak pernah digambar sebagai graph. Setelah pemetaan,
bentuk aslinya ternyata memang graph — ada fan-out yang selama ini
tersembunyi, dua feedback loop yang terbatas, dua titik fan-in, dan
satu loop luar antar-run:

```
                        [ HUMAN GATE (user) ]
                          ^            |
              DECISION_   |            | approve / reaktivasi DLQ
              NEEDED      |            v
   [ R&D = SUPERVISOR / OUTER LOOP ]   [ ORCHESTRATOR = ROUTER ]
     mengawasi graph, LEARNING_SHARE     |  (penugasan, BUKAN data)
     fan-out ke semua agen               v
                              [ RESEARCH BRIEF ]  (Executor)
                                     | brief_json
                                     v
                              [ CHAT WRITER ]  (Executor)
                       ____________/   |   \____________
                      /                |                \
        [VISUAL EVIDENCE]      [SCRIPT LINT = ANCHOR]    |
         Fan-Out: hanya         | GATE: hanya yang       |
         baca image_brief_id,   | LULUS yang dinilai     |
         TIDAK tunggu QC        v                        |
                      [ QUALITY GATE = VERIFIER teks ]   |
                         |  \__ FEEDBACK revisi ________/  (maks 2x,
                         |       lalu discard -> failed_dlq)
                         | GATE: skor >= 85 DAN lantai >= 70
                         v
              [ RENDERER = EXECUTOR, titik FAN_IN ]
                script + gate QC + foto bukti (bila ada)
                         | FAN_OUT per slide
                         v
                  [ TOOL RENDERER ] ---> [ VISUAL_QC.PY = ANCHOR ]
                         |                        | GATE: cek terprogram
                         |                        | semua PASS (biner)
                         v                        v
              [ VISUAL AUTHENTICITY QC = VERIFIER visual ]
                         |  \__ FEEDBACK defects -> Renderer (maks 2x)
                         | GATE: VISUAL_PASS + skor >= 90
                         v
              [ SOCIAL OFFICER = EXECUTOR + SYNTHESIZER ]
                fan-in paket tayang: hanya output LULUS
                         | GATE kalibrasi -> [ HUMAN GATE ]
                         v
                   [ PUBLIKASI ] ---> publish_logs
                                          |
              [ GROWTH ANALYST ] <--------/  metrik 24/72 jam
                    |  FEEDBACK antar-run (growth_memory,
                    |  keep hanya bila >= 5 post pembanding)
                    \________> kembali ke RESEARCH BRIEF (run esok)

   [ QA FRONTEND = VERIFIER frontend ] — tanpa edge ke pipeline;
   wilayahnya Space, berjalan paralel penuh.
```

Sifat graph per run produksi: **DAG** (berarah, tanpa siklus), kecuali
dua Feedback Edge yang memang dirancang sebagai siklus terbatas, dan
loop Growth → Research yang berjalan **antar-run** (lintas hari),
bukan di dalam satu run.

## (b) Pemetaan 11 agen → peran graph

| Agen | Peran graph | Catatan kejujuran pemetaan |
|------|-------------|----------------------------|
| Orchestrator | **ROUTER + SUPERVISOR** | Bukan mata rantai data; edge-nya penugasan & keputusan. Peran Supervisor dibagi dengan R&D: Orchestrator mengawasi run, R&D mengawasi graph. |
| Research Brief | **EXECUTOR** | Satu-satunya executor tanpa verifier langsung di depannya (temuan G-06). |
| Chat Writer | **EXECUTOR** | Outputnya bercabang tiga: lint, gate QC, fan-out Visual Evidence. |
| Quality Gate | **VERIFIER** (teks) | Menilai artefak + hasil lint, bukan penalaran Writer. |
| Visual Evidence | **EXECUTOR** kondisional | Fan-out sejajar QC — bukan anak tangga serial setelah QC (temuan G-01). |
| Renderer & Archivist | **EXECUTOR**, titik **FAN_IN** | Mengoperasikan tool-renderer; render ditahan gate QC di fan-in ini. |
| Visual Authenticity QC | **VERIFIER** (visual) | Berdiri di atas anchor `visual_qc.py`; dua lapis ini dulu mudah tertukar (temuan G-11). |
| Social Media Officer | **EXECUTOR + SYNTHESIZER** | Merakit paket tayang hanya dari output LULUS; di alurnya ada Human Gate kalibrasi. |
| Growth Analyst | **EXECUTOR + SYNTHESIZER** | Sintesisnya: laporan mingguan (fan-in metrik). Menjalankan keep/discard growth_memory. |
| R&D Sistem | **SUPERVISOR / OUTER LOOP** | Mengawasi graph itu sendiri: pola gagal, edge palsu, Goodhart. Tanpa edge ke produksi. |
| QA Frontend & UI/UX | **VERIFIER** (frontend) + Executor perbaikan Space | Putusannya faktual berbasis bukti uji; tanpa edge ke pipeline cerita. |

Node non-agen yang kini eksplisit di graph: `tool-script-lint`
(**ANCHOR**), `tool-visual-qc` (**ANCHOR**), `tool-renderer`
(**EXECUTOR** alat), dan `human-gate` (**HUMAN_GATE** — user via
Telegram/Mission Control; sebelumnya tersembunyi di tiga tempat:
approval kalibrasi, reaktivasi DLQ, keputusan DECISION_NEEDED —
temuan G-10).

## (c) Anchor beku yang ditetapkan (A1–A10, semua `dapat_diubah_oleh_agen: false`)

| ID | Anchor | Isi ringkas |
|----|--------|-------------|
| A1 | `contracts/script-schema.json` | Kontrak field kanonis + aturan if/then (first_contact, established, deleted, missed_call) |
| A2 | `tools/script_lint.py` | Validator deterministik pra-QC; gagal lint = tidak dinilai QC |
| A3 | `tools/visual_qc.py` | Cek keras visual terprogram; prasyarat biner, bukan skor |
| A4 | Ambang QC teks | Total >= 85, bobot 35/25/40, rubrik jangkar, lantai komponen >= 70 |
| A5 | Ambang QC visual | Semua cek keras PASS + visual_score >= 90 (30/25/20/25) |
| A6 | Circuit breaker | Revisi 2x, render ulang 2x, 2 cerita/hari, 2 gambar/cerita, anomaly pause 3x 0-view |
| A7 | Kontrak status & idempotensi SQL | Enum 15 nilai + CHECK; UNIQUE publish_logs + klaim `publishing`; qc_notes dua kunci |
| A8 | Set regresi emas KAS-001 | Fixture beku: lint + schema + render + visual_qc wajib lolos ulang |
| A9 | Kebijakan mesin render | TheFake utama, HeyFake teks-murni, internal v2 cadangan, Zeoob dilarang, placeholder = RENDER_FAILED |
| A10 | Aturan riwayat percakapan | Established default + riwayat wajib; first_contact wajib alasan logis |

Prinsip yang ditegakkan: anchor hidup di **satu tempat otoritatif**
(kontrak/alat/daftar di `graph.yaml`), dan agen **tidak boleh**
melonggarkannya — termasuk Orchestrator dan R&D. Satu-satunya jalan
mengubah anchor adalah keputusan user (Human Gate).

## (d) Audit kesesuaian — temuan & status

### Sudah sesuai sejak sebelum pemetaan (dicatat agar tidak "diperbaiki" sia-sia)

- Kedua loop perbaikan sudah **terbatas**: revisi Writer maks 2,
  render ulang maks 2, sesudahnya discard ke `failed_dlq`.
- Circuit breaker berfungsi sebagai **kondisi berhenti** graph.
- **Isolasi tulis** sudah benar sejak B-14: `qc_notes` dua kunci,
  satu penulis per kunci; unit kerja terisolasi per `story_uuid`.
- Koordinasi berjalan lewat **artefak terstruktur** (baris DB, file),
  bukan tumpukan chat — sesuai prinsip koordinasi-dalam-struktur.
- Keep/discard Growth sudah ada: pola < 5 post pembanding tidak
  menjadi aturan.

### Temuan

| ID | Temuan | Status |
|----|--------|--------|
| G-01 | **Edge palsu + paralelisme hilang.** Visual Evidence digambar serial *setelah* Quality Gate (urutan pipeline & pemicu), padahal Uji Edge membuktikan ia hanya membaca `image_brief_id` dari script — ia **tidak membaca putusan QC sama sekali**. Menunggu QC berarti membuang waktu satu gerbang LLM penuh untuk pekerjaan yang bisa sejajar. | **DIPERBAIKI** — graph memodelkan FAN_OUT dari Chat Writer (syarat jalan: lint LULUS, gerbang murah); gate QC tetap menahan *render* di fan-in Renderer, jadi tidak ada render terbuang. Deklarasi ditambahkan ke `visual-evidence.md`; pasangan ini dicatat eksplisit di `tanpa_edge`. Penegakan runtime-nya Fase 3. |
| G-02 | **Verifier berbagi model & konteks sebagian.** Chat Writer dan Quality Gate sama-sama disarankan model yang sama (gemini-pro) → titik buta berkorelasi; dan mode audit-delta (C-03) membuat QC membaca putusannya sendiri sebelumnya. QC memang **tidak** membaca penalaran Writer (hanya artefak) — bagian itu sudah bersih. | **SEBAGIAN DIPERBAIKI** — kewajiban konteks bersih kini dinyatakan eksplisit di `quality-gate.md` (yang dinilai artefak + anchor, bukan proses penulis; audit-delta hanya pencatatan). Pemisahan model/temperatur verifier dari executor = **temuan Fase 3** (keputusan runtime & biaya). |
| G-03 | **Goodhart: kuota yang bisa dihitung menjadi target.** Lint mewajibkan *tepat* 1–2 typo + koreksi `*` dan 1–2 `reply_to` per episode. Writer yang menulis untuk memuaskan penghitung menghasilkan typo yang formulaik — penghitung berhenti mengukur naturalitas dan mulai mengukurnya secara terbalik. | **TEMUAN (terbuka, dimonitor)** — mitigasi parsial sudah ada (peringatan anti-pola-mekanis di lint; komponen bahasa QC menilai di luar hitungan). Pemeriksaan Goodhart atas metrik-yang-jadi-target kini ditugaskan eksplisit ke outer loop (R&D) di bagian Peran Graph-nya. Perubahan aturan kuota = keputusan user, tidak diubah sepihak. |
| G-04 | **Goodhart: metrik Growth satu-satunya proksi.** `winning_hypotheses` dioptimasi ke views/retensi; tidak ada anchor tujuan akhir (kepercayaan/kepuasan penonton) yang diukur, jadi drift ke hook menipu tidak akan tertangkap angka. | **TEMUAN Fase 3/4** — mitigasi prosedural ditambahkan di `growth-analyst.md` (pola penaik views yang mengikis kepercayaan wajib ditandai, bukan dirayakan). Pengukuran kualitatifnya menunggu panen komentar (Ide 4, Fase 4). |
| G-05 | **Goodhart: skor QC sebagai target Writer.** `revision_notes` yang sangat spesifik per pesan mengajarkan Writer "menulis untuk rubrik". | **TEMUAN (terbuka, dimonitor)** — mitigasi yang sudah ada: rubrik jangkar + lantai komponen 70 (skor total tidak bisa di-game satu komponen) + lint independen. Dipantau outer loop bersama G-03. |
| G-06 | **Titik tanpa anchor/verifier: brief.** Research Brief adalah satu-satunya executor yang outputnya langsung dieksekusi tanpa pemeriksaan apa pun; brief buruk baru ketahuan setelah satu siklus tulis + QC penuh terbuang. Field wajib brief (relationship, voice_style — A-08) belum punya validator deterministik. | **TEMUAN Fase 3** — dicatat jujur di graph (catatan node research-brief) dan di dokumen agennya. Kandidat perbaikan: validator kelengkapan brief deterministik (lint untuk brief), dirumuskan sebagai usulan R&D; tidak dipaksakan sekarang. |
| G-07 | **Loop pembelajaran tanpa gerbang regresi.** Tulis-balik aturan oleh R&D mengubah perilaku agen, tetapi tidak ada keep/discard terverifikasi bahwa aturan baru tidak merusak yang sudah lolos (set regresi emas Ide 3 baru mencakup kontrak/renderer, diterapkan sebagian). | **DIPERBAIKI (dokumen)** — kewajiban dinyatakan di `system-research-development.md` + rencana gabung graph: tulis-balik yang menyentuh kontrak/renderer wajib lolos fixture A8 sebelum berlaku; tulis-balik prompt murni ditinjau ulang pada audit berkala berikutnya (keep/discard oleh outer loop). |
| G-08 | **Orchestrator terbaca sebagai mata rantai data.** Semua pemicu bertuliskan "Orchestrator memanggil X" menyiratkan edge data Orchestrator → semua agen, padahal Orchestrator tidak menghasilkan data yang dibaca siapa pun — ia membaca status dan meneruskan penugasan. Salah baca ini berbahaya saat runtime dibangun (mengira melepas Orchestrator dari rantai data akan memutus data). | **DIPERBAIKI** — graph memodelkan Orchestrator sebagai ROUTER: edge data digambar langsung antar produsen–konsumen artefak; deklarasi ditambahkan ke `orchestrator.md`. |
| G-09 | **Siklus semu Growth → Research.** Digambar sebagai panah balik, loop ini tampak melanggar DAG. | **DIPERBAIKI (klarifikasi)** — dinyatakan sebagai FEEDBACK **antar-run** di graph + `growth-analyst.md`: yang berputar adalah *data antar hari*, bukan eksekusi dalam satu run. Graph per run tetap DAG. |
| G-10 | **Human Gate tidak termodelkan.** Persetujuan manusia menentukan di tiga titik (kalibrasi, reaktivasi DLQ, DECISION_NEEDED) tetapi tidak pernah menjadi node — mudah terlewat saat runtime dibangun. | **DIPERBAIKI** — node `human-gate` eksplisit di graph dengan edge GATE/DATA-nya; dirujuk di dokumen Orchestrator & Social Officer. |
| G-11 | **Dua lapis verifier visual tidak dibedakan perannya.** `visual_qc.py` (fakta terprogram, biner) dan Visual QC agen (penilaian vision, skor) berdiri di titik yang sama; D-04 sudah memisahkan *nama skornya*, tetapi peran graph-nya belum. | **DIPERBAIKI** — di graph: alat = node ANCHOR dengan edge GATE (prasyarat biner), agen = VERIFIER yang mengonsumsi laporannya sebagai fakta, bukan penalaran; pasangan ini juga dicatat di `tanpa_edge` agar penilaiannya tidak ditumpulkan laporan alat. |

## (e) Yang berubah di repo (file per file)

| File | Perubahan |
|------|-----------|
| `graph/graph.yaml` | **BARU** — definisi graph resmi: 15 node, 27 edge bertipe, 10 anchor beku, batas (putaran feedback 2/2, 2 cerita/hari), 9 tanpa-edge eksplisit, rencana gabung (konflik, sumber kebenaran, isolasi, keep/discard). |
| `agents/orchestrator.md` | Bagian baru "Peran Graph": Router+Supervisor, bukan mata rantai data; anchor A6; eskalasi Human Gate. |
| `agents/research-brief.md` | Bagian baru "Peran Graph": Executor; tanpa verifier langsung (G-06 dinyatakan di dokumennya sendiri). |
| `agents/chat-writer.md` | Bagian baru "Peran Graph": Executor; cabang tiga arah; feedback maks 2; peringatan Goodhart atas skor/kuota. |
| `agents/quality-gate.md` | Bagian baru "Peran Graph": Verifier; kewajiban konteks bersih; audit-delta hanya pencatatan; anchor A4. |
| `agents/visual-evidence.md` | Bagian baru "Peran Graph": Executor fan-out sejajar QC (G-01); syarat jalan lint LULUS. |
| `agents/renderer-archivist.md` | Bagian baru "Peran Graph": titik FAN_IN; fan-out per slide; feedback maks 2; anchor placeholder. |
| `agents/visual-authenticity-qc.md` | Bagian baru "Peran Graph": Verifier di atas anchor alat (G-11); cacat teks bukan feedback produksi. |
| `agents/social-media-officer.md` | Bagian baru "Peran Graph": Executor+Synthesizer fan-in akhir; Human Gate kalibrasi; anchor idempotensi. |
| `agents/growth-analyst.md` | Bagian baru "Peran Graph": feedback antar-run (G-09); keep/discard >= 5 post; peringatan Goodhart (G-04). |
| `agents/system-research-development.md` | Bagian baru "Peran Graph": Supervisor/Outer Loop; mandat pemeriksaan Goodhart & Uji Edge berkala; gerbang fixture A8 untuk tulis-balik (G-07). |
| `agents/frontend-qa-uiux.md` | Bagian baru "Peran Graph": Verifier frontend faktual; tanpa edge ke pipeline. |
| `agents/agents.json` | Kunci `graph` per agen (`node_type` + `edges_out`) untuk 11 agen + blok `graph` tingkat atas (penunjuk definisi, daftar node alat & node manusia). JSON tervalidasi. |
| `docs/LAPORAN_GRAPH_ENGINEERING.md` | **BARU** — laporan ini. |

**Tidak diubah** (sesuai batas tugas): `supabase/schema.sql`,
`contracts/script-schema.json`, kode renderer/`tools/`/`samples/`,
dan Space Mission Control.

## (f) Manfaat konkret vs cara kerja sebelumnya — dan batas jujurnya

Manfaat yang didapat sekarang (level definisi & aturan):

1. **Satu gambar resmi tentang siapa menunggu siapa dan kenapa.**
   Setiap edge kini harus lulus Uji Edge; edge palsu pertama yang
   ketahuan (Visual Evidence menunggu QC) langsung membuka paralelisme
   nyata: pembuatan foto bukti bisa berjalan selama QC menilai teks,
   tanpa risiko render terbuang karena gate render tidak berubah.
2. **Anchor berhenti tersebar.** Ambang dan aturan beku yang selama
   ini tersalin di banyak prompt kini terdaftar satu kali (A1–A10)
   dengan status eksplisit tidak-bisa-diubah-agen — menutup sebagian
   risiko version skew (K-05) dan mencegah "pelonggaran diam-diam"
   oleh agen mana pun, termasuk oleh yang menjaga gerbangnya sendiri.
3. **Verifier dinyatakan bersih secara tertulis.** Kewajiban konteks
   bersih Quality Gate (dan pemisahan alat-ANCHOR vs agen-VERIFIER di
   visual) kini aturan dokumen, bukan kebetulan implementasi.
4. **Risiko Goodhart punya pemilik.** Sebelumnya tidak ada yang
   bertugas menanyakan "apakah metrik kita masih mengukur tujuan?"
   Sekarang itu mandat eksplisit outer loop (R&D) dengan tiga temuan
   terbuka yang terdaftar (G-03, G-04, G-05).
5. **Human Gate tidak bisa terlewat.** Tiga titik keputusan manusia
   kini satu node bernama — saat Fase 3 membangun runtime, tidak ada
   alasan "lupa" memasang persetujuan kalibrasi atau reaktivasi DLQ.

**Batas jujur:** graph ini masih **definisi + aturan dokumen**. Yang
menjalankan sistem hari ini tetap cron serial Orchestrator dan
prosedur tertulis; belum ada mesin yang membaca `graph.yaml` dan
mengeksekusi fan-out/fan-in secara paralel, menegakkan batas putaran
secara program, atau menolak edge yang melanggar anchor. Eksekusi
runtime sejati — termasuk pemisahan model verifier (G-02) dan
validator brief (G-06) — adalah pekerjaan **Fase 3**, sesudah
kredensial Fase 2 tersedia. Nilai dokumen ini adalah membuat Fase 3
nanti membangun bentuk yang sudah diaudit, bukan menemukan bentuknya
sambil jalan.

## (g) Verifikasi yang dijalankan (keadaan repo final)

| # | Verifikasi | Hasil persis |
|---|------------|--------------|
| 1 | Parse `graph/graph.yaml` (PyYAML) | **VALID** — 15 node, 27 edge |
| 2 | Komposisi edge | DATA 14, GATE 5, FAN_OUT 3, FEEDBACK 3, FAN_IN 2 |
| 3 | Referensi edge → node | **0 referensi ke node tak dikenal** (semua `dari`/`ke`, termasuk daftar fan-in/fan-out, ada di daftar node) |
| 4 | Anchor | 10 anchor; **semua** `dapat_diubah_oleh_agen: false` |
| 5 | Feedback Edge terbatas | revisi Writer `maks_putaran: 2`; render ulang `maks_putaran: 2`; feedback Growth bertanda antar-run (bukan siklus intra-run) |
| 6 | `agents/agents.json` parse JSON | **VALID** — 11 agen, **11/11** memiliki `graph.node_type` + `edges_out`; blok `graph` tingkat atas menunjuk `graph/graph.yaml` |
| 7 | Konsistensi istilah peran graph di dokumen agen | grep `## Peran Graph (Graph Engineering)`: **11 dari 11** file agen memuatnya |
| 8 | Regresi fixture A8 (sanity, karena dokumen agen berubah) | `tools/script_lint.py` pada KAS-001: **LULUS — 0 error, 0 peringatan** (exit 0) |
| 9 | File terlarang disentuh? | `schema.sql`, `script-schema.json`, `renderer/`, `tools/`, `samples/` — **tidak diubah** pada pekerjaan ini |

---

## (h) Addendum 2026-12-02 — Lapis S (Sistem Agen yang Memperbaiki Diri)

Atas mandat user 2026-12-02 21:26 WIB, keseluruhan sistem ditetapkan
sebagai **Self-Improving Agents** dan diformalkan dalam dokumen
induk baru `docs/LAPIS_SWABELAJAR.md` (**Lapis S**): putaran belajar
per siklus produksi, registri kesalahan 5 kelas dengan kewajiban
FAIL ≥ 3x → proposal cek permanen, tingkat wewenang perbaikan diri
(otomatis wilayah sendiri / usulan antar-agen / `DECISION_NEEDED`
untuk anchor-kontrak-ambang-angka bisnis), metrik siklus M1–M11
dengan aturan rollback anti-Goodhart, dan peta fase jujur (prosedural
hari ini; otomatisasi = backlog Fase 3 F3-S1..F3-S6).

**Pernyataan addendum ini, tegas: Lapis S TIDAK mengubah
`graph/graph.yaml`.** Tidak ada node, edge, atau anchor yang
ditambah, dihapus, atau ditafsir ulang. Yang dilakukan Lapis S
adalah memformalkan mekanisme yang graph ini **sudah** modelkan:

- edge FEEDBACK terbatas Quality Gate → Chat Writer dan Visual QC →
  Renderer adalah tempat putaran belajar tingkat cerita bekerja;
- edge FEEDBACK antar-run Growth Analyst → Research Brief adalah
  tempat memori performa belajar;
- node `system_research_development` berperan SUPERVISOR /
  OUTER_LOOP — Lapis S menamai agen ini pemilik outer loop belajar,
  dengan mandat Goodhart G-03/G-04/G-05 dan gerbang regresi
  tulis-balik G-07 yang memang sudah tercatat di laporan ini;
- edge FAN_OUT LEARNING_SHARE dari R&D ke semua agen adalah jalur
  pengumuman pembelajaran terverifikasi di putaran Lapis S;
- node `human-gate` tetap satu-satunya yang boleh mengubah anchor —
  tingkat wewenang (c) Lapis S adalah penegasan ulang fakta graph
  ini, bukan aturan baru di atasnya.

Satu usulan struktural (menamai registri kesalahan sebagai artefak
bersama di rencana gabung graph) dicatat berlabel **Perlu
Keputusan** di `docs/LAPIS_SWABELAJAR.md` Bagian 7 dan **tidak**
diterapkan. Verifikasi keadaan graph setelah addendum ini sama
dengan tabel (g): 15 node, 27 edge, 10 anchor
`dapat_diubah_oleh_agen: false` — tidak berubah.

---

*Definisi graph ini adalah dokumen hidup tingkat aturan: mengubah
node, edge, atau anchor di dalamnya adalah perubahan aturan bisnis —
hanya lewat `DECISION_NEEDED` ke user, sama seperti protokol
komunikasi antar agen.*
