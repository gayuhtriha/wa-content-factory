# SISTEM KOMUNIKASI ANTAR AGEN — Peta As-Is, Flaw Keseluruhan, dan Protokol Target

**Tanggal:** 1 Desember 2026
**Cakupan:** 11 agen (`agents/*.md` + `agents/agents.json`), artefak bersama
(Script JSON, `growth_memory`, `stories.qc_notes`, `agent_run_logs`,
`publish_logs`), dan dua kanal pendukung yang sudah ada (proposal R&D
"Perlu Keputusan" dan format MASUKAN FRONTEND milik QA Frontend).
**Hubungan dengan audit sebelumnya:** dokumen ini TIDAK mengulang temuan
`docs/AUDIT_FASE1.md`; temuan di sana dirujuk dengan ID-nya (mis. B-14)
hanya bila relevan dengan komunikasi. Fokus dokumen ini adalah
**arsitektur & komunikasi sebagai sistem**, bukan komponen satu per satu.

---

## Ringkasan Eksekutif

Komunikasi antar agen saat ini berbentuk **hub-and-spoke yang kaku**:
hampir semua hal mengalir lewat `Orchestrator_Agent` dan artefak pasif
di database. Tidak ada kanal sebaya (peer-to-peer), tidak ada format
pesan standar, dan tidak ada kewajiban menanggapi. Akibatnya sistem bisa
*mengeksekusi* dengan baik tetapi **belajar dengan lambat**: pengetahuan
tentang pola kegagalan hanya berpindah bila seseorang (R&D) menulis
ulang dokumen secara manual, dan agen yang paling tahu akar masalah
(mis. Visual QC yang melihat cacat visual akibat teks) tidak punya jalur
resmi ke agen yang bisa mencegahnya (Chat Writer).

Dokumen ini (a) memetakan kondisi apa adanya, (b) mendaftar flaw dari
kacamata sistem, dan (c) menetapkan protokol komunikasi sebaya yang
konkret — amplop pesan standar, 7 jenis pesan, matriks routing per
spesialisasi, dan aturan anti-chaos — yang **sudah diterapkan** ke
seluruh dokumen agen per tanggal di atas. Yang menyentuh skema/kode
(tabel `agent_messages`, otomasi penjadwalan pesan) sengaja hanya
diusulkan sebagai **Perlu Keputusan**.

---

## A. Peta Komunikasi Saat Ini (As-Is)

### A.1 Diagram alur

```
                        ┌──────────────────────────────┐
                        │        ORCHESTRATOR          │
                        │  cron 06:00 / 3 jam / 23:00  │
                        │  routing · retry · breaker   │
                        └──┬───┬───┬───┬───┬───┬───┬───┘
              memicu semua │   │   │   │   │   │   │  memicu semua
        ┌──────────────────┘   │   │   │   │   │   └──────────────────┐
        ▼          ▼           ▼   ▼   ▼   ▼   ▼                      ▼
     Research   Chat       Quality Visual Renderer  Visual        Social   Growth
      Brief  →  Writer  ⇄   Gate   Evidence  │    Authenticity ──► Officer  Analyst
        ▲          ▲          │       │      │        QC              │       │
        │          │ revision_│       │ raw_ │    defects (lewat       │       │
        │          │ notes    │       │ evid.│    status & Orch.)      │       │
        │          └──────────┘       └──────┴────────────────────────┘       │
        │                                                                     │
        └──────────── growth_memory (dibaca ulang run berikutnya) ◄───────────┘

  Jalur pendukung (di luar alur di atas, formatnya beda-beda):
     R&D ──proposal "Perlu Keputusan"──► Orchestrator ──► user
     Orchestrator ──pola FAIL >= 3x──► R&D (pemicu audit)
     Agen mana pun ──"MASUKAN FRONTEND" (satu baris)──► QA Frontend
     QA Frontend ──proposal "Perlu Keputusan"──► Orchestrator
     Growth Analyst ──sinyal anomaly 0 views──► Orchestrator (menyatu di run 23:00)
     User ⇄ sistem: Telegram (approval + anomaly) & Mission Control saja.
```

### A.2 Matriks siapa → siapa lewat apa (as-is)

| Dari | Ke | Lewat apa | Sifat |
|------|-----|-----------|-------|
| Orchestrator | Semua agen pipeline | Pemicu cron/manual + status `stories` | Perintah, satu arah per langkah |
| Research Brief | Chat Writer | `stories.brief_json` (artefak) | Serah terima, tanpa dialog |
| Chat Writer | Quality Gate | `stories.script_json` (artefak) | Serah terima |
| Quality Gate | Chat Writer | `revision_notes` per `message_id` di `stories.qc_notes` | Umpan balik, **hanya per cerita**, dirutekan Orchestrator |
| Quality Gate | Visual Authenticity QC | Kolom `stories.qc_notes` yang sama | Implisit; tanpa struktur kunci (lihat B-14) |
| Visual Evidence | Renderer | File `raw_evidence.jpg` | Serah terima file |
| Renderer | Visual Authenticity QC | File slide JPG + `script_json` acuan | Serah terima |
| Visual Authenticity QC | Renderer | Daftar `defects` per slide | Umpan balik, **hanya per paket render**, lewat status `RENDER_FAILED`/Orchestrator |
| Social Media Officer | Growth Analyst | Baris `publish_logs` | Artefak pasif |
| Growth Analyst | Research Brief | Tabel `growth_memory` (dibaca run 06:00 berikutnya) | Satu-satunya loop belajar; latensi ± 7–31 jam, tersaring |
| Growth Analyst | Orchestrator | Sinyal anomaly 0 views | Menyatu di run terjadwal 23:00 |
| R&D | Orchestrator → user | Proposal teks berlabel "Perlu Keputusan" di laporan riset | Usulan; tanpa batas waktu tanggapan |
| Orchestrator | R&D | Pemicu audit bila pola FAIL sama >= 3x di `agent_run_logs` | Satu-satunya pemicu sebaya yang terdokumentasi |
| Agen mana pun | QA Frontend | Format satu baris `MASUKAN FRONTEND \| sumber \| masalah \| dampak` | Jalur pendukung; format tidak kompatibel dengan jalur R&D |
| QA Frontend | Orchestrator | Proposal "Perlu Keputusan" (bila di luar wewenang frontend) | Usulan |
| QA Frontend | Pengirim masukan | Penolakan tertulis (bila masukan ditolak) | Satu-satunya kewajiban menanggapi yang tertulis di seluruh sistem |
| User | Sistem | Telegram (approval 1-klik, anomaly) + Mission Control | Manusia hanya di dua titik ini |

**Yang TIDAK ada sama sekali saat ini:** kanal langsung Visual QC →
Chat Writer, Visual QC → Visual Evidence, Renderer → Chat Writer,
Growth Analyst → Chat Writer / Quality Gate, Social Media Officer →
Growth Analyst (problem report), Research Brief → Growth Analyst
(permintaan data), dan siaran (broadcast) perubahan aturan ke semua
agen yang terdampak.

### A.3 Flaw keseluruhan (kacamata sistem)

Penomoran `K-xx` khusus dokumen ini (K = komunikasi/sistem), terpisah
dari audit Fase 1.

#### [K-01] Orchestrator adalah bottleneck sekaligus single point of failure — Tinggi
- **Bukti:** seluruh `trigger` di `agents/agents.json` berbunyi
  "Orchestrator …" untuk 8 dari 9 agen pipeline; satu-satunya pemicu
  yang tidak lewat Orchestrator adalah jadwal berkala R&D/QA Frontend.
  Setiap kebutuhan lintas agen — termasuk yang tidak ada hubungannya
  dengan satu cerita yang sedang berjalan — harus menunggu giliran
  cron (06:00 / 3 jam / 23:00) dan diterjemahkan Orchestrator.
- **Dampak:** latensi belajar minimum satu siklus cron untuk semua
  hal; bila logika routing Orchestrator salah atau run-nya gagal,
  seluruh komunikasi sistem berhenti, bukan hanya satu jalur. Beban
  konteks Orchestrator juga membengkak: ia harus memahami isi teknis
  setiap domain (visual, frontend, performa) hanya untuk meneruskannya.

#### [K-02] Tidak ada kanal sebaya: umpan balik berhenti di tetangga pipeline — Tinggi
- **Bukti:** Visual Authenticity QC menemukan cacat yang akarnya teks
  (bubble terlalu panjang → overflow, kepadatan bubble tidak natural)
  tetapi satu-satunya jalur resminya adalah daftar `defects` ke
  Renderer lewat status `RENDER_FAILED` (`agents/visual-authenticity-qc.md`).
  Renderer tidak bisa mengubah teks; Chat Writer tidak pernah menerima
  sinyal ini. Pola yang sama: Renderer tidak punya jalur resmi
  melaporkan script yang tidak bisa dirender ke Chat Writer; Social
  Media Officer tidak punya jalur problem report ke Growth Analyst.
- **Dampak:** akar masalah diperbaiki di tempat yang salah (render
  ulang untuk cacat teks — sejalan dengan temuan B-16 tentang retry
  yang terbuang), dan pola cacat yang sama berulang antar cerita
  sampai R&D kebetulan menemukannya di audit mingguan.

#### [K-03] Tidak ada format pesan standar antar agen — Tinggi
- **Bukti:** setiap serah terima memakai format ad-hoc yang berbeda
  bahasa dan granularitas: `revision_notes` (JSON terstruktur per
  `message_id`), `qc_notes` (teks bebas, dua agen berbagi satu kolom —
  B-14), proposal R&D (paragraf berlabel "Perlu Keputusan" di laporan
  Markdown), MASUKAN FRONTEND (satu baris berpemisah `|`), sinyal
  anomaly (frasa di dokumen Growth Analyst). Tidak ada ID pesan, tidak
  ada penanda jenis, tidak ada cara merujuk satu komunikasi secara
  unik di log.
- **Dampak:** pesan tidak bisa dilacak, diagregasi, atau diaudit;
  penerima harus menebak apa yang diminta (informasi? keputusan?
  tindakan?) dari konteks; dan pola lintas pesan mustahil dihitung
  secara terprogram di Fase live nanti.

#### [K-04] Tidak ada kewajiban menanggapi (kecuali satu tempat) — Sedang
- **Bukti:** proposal R&D "diteruskan ke Orchestrator dan menunggu
  keputusan user" (`agents/system-research-development.md` Tugas 5)
  tanpa batas waktu dan tanpa format tanggapan. Satu-satunya kewajiban
  menjawab yang tertulis di seluruh repo adalah milik QA Frontend
  (terima/tolak + alasan untuk MASUKAN FRONTEND,
  `agents/frontend-qa-uiux.md` Tugas 3) — dan itu pun hanya berlaku
  untuk jalurnya sendiri.
- **Dampak:** usulan bisa menggantung selamanya tanpa ada yang
  melanggar aturan; pengirim tidak tahu apakah usulnya dibaca,
  ditolak, atau hilang. Sistem tidak punya cara membedakan "belum
  diproses" dari "ditolak diam-diam".

#### [K-05] Pembelajaran hanya mengalir lewat penulisan ulang dokumen secara manual — Tinggi
- **Bukti:** satu-satunya mekanisme penyebaran pengetahuan adalah
  Tugas 4 R&D ("tulis balik" ke dokumen agen) dan entri
  `PEMBELAJARAN | …` di laporan riset. Tidak ada pengumuman perubahan
  aturan: agen lain "tahu" aturan baru hanya karena dokumennya
  kebetulan sudah diperbarui sebelum run berikutnya. Blok aturan yang
  sama juga disalin manual di banyak prompt (blok Logging WAJIB di 11
  file; kebijakan HeyFake hidup di `chat-writer.md`,
  `orchestrator.md`, DAN `renderer-archivist.md`).
- **Dampak:** risiko versi miring (version skew) — dua agen bekerja
  dengan salinan aturan yang berbeda umur; pembelajaran yang ditemukan
  di tengah siklus tidak berlaku sampai ada yang menyunting file;
  dan tidak ada catatan siapa menerima pembelajaran apa dan kapan
  (bandingkan risiko drift yang sama pada level kontrak: D-01/D-02).

#### [K-06] Loop umpan balik Growth → Writer panjang dan tersaring dua kali — Tinggi
- **Bukti:** jalur performa ke penulis adalah: unggahan → metrik
  24h/72h → Growth Analyst (23:00) menulis agregat ke `growth_memory`
  → Research Brief membacanya (06:00 esoknya) dan menyaringnya menjadi
  satu brief → Chat Writer hanya melihat hasil saringan itu.
  `winning_hypotheses` bersifat agregat ("pola yang terbukti menang"),
  bukan bukti mentah; komentar penonton yang menangkap cacat spesifik
  (sumber belajar terkaya untuk sistem ini — lihat ide "panen
  komentar" di `docs/research/IDE_BANK.md`) tidak punya kanal sama
  sekali menuju Quality Gate atau Chat Writer.
- **Dampak:** latensi belajar performa 1–3 hari untuk hal yang sudah
  diagregasi, dan *tidak pernah* untuk bukti kualitatif per cerita;
  Writer tidak pernah belajar langsung gaya dialog/hook mana yang
  menang — ia hanya menerima premis yang sudah disaring.

#### [K-07] Umpan balik bersifat per cerita; agregasi pola tidak punya pemilik siaga — Sedang
- **Bukti:** `revision_notes` Quality Gate dan `defects` Visual QC
  selalu terikat satu `story_code`. Satu-satunya mekanisme agregasi
  adalah pemindaian `agent_run_logs` oleh R&D dengan ambang >= 3x
  pada audit ringan **mingguan** (`agents/system-research-development.md`
  Tugas 3), plus pemicu Orchestrator ke R&D dengan ambang yang sama.
- **Dampak:** pola yang muncul 2x seminggu tidak pernah terdeteksi
  sampai minggu berikutnya; tidak ada agen yang bertugas "menghubungi
  pemilik fungsi saat pola mulai terlihat" — deteksi selalu terlambat
  dan selalu lewat perantara.

#### [K-08] Tidak ada prioritas dan antrean pesan — Sedang
- **Bukti:** semua komunikasi menumpang jadwal run yang tetap: sinyal
  anomaly 0 views dari Growth Analyst baru terbaca Orchestrator pada
  run 23:00 yang sama yang menghasilkannya, dan tindakan publikasinya
  menunggu cek antrean 3-jaman Social Media Officer berikutnya. Tidak
  ada konsep pesan mendesak vs pesan latar di dokumen mana pun.
- **Dampak:** hal mendesak (platform berubah kebijakan, pola posting
  ganda mulai terlihat) diperlakukan sama lambatnya dengan usulan
  perbaikan kecil; tidak ada dasar untuk membedakan keduanya kelak.

#### [K-09] Dua agen pendukung memakai dua dialek yang tidak kompatibel — Sedang
- **Bukti:** R&D berkomunikasi dengan proposal naratif berlabel
  "Perlu Keputusan" yang diteruskan Orchestrator; QA Frontend memakai
  format satu baris `MASUKAN FRONTEND` dengan kewajiban jawab yang
  berbeda. Pengirim yang sama (mis. Growth Analyst) harus mempelajari
  dua format untuk dua tujuan yang secara konsep sama: "saya menemukan
  sesuatu di wilayahmu".
- **Dampak:** friksi dan inkonsistensi audit trail: laporan R&D
  tersimpan rapi di `docs/research/`, sedangkan log perubahan QA
  Frontend bahkan belum punya lokasi yang disepakati ("bagian khusus
  di laporanmu / file changelog frontend yang disepakati" —
  `agents/frontend-qa-uiux.md` Tugas 4). Pengetahuan pendukung tersilo
  sejak hari pertama kedua agen ini lahir.

#### [K-10] Pengetahuan tersilo per agen; tidak ada siaran perubahan aturan — Sedang
- **Bukti:** setiap agen hanya membaca artefak inputnya sendiri
  (lihat kolom `input` di `agents.json`). Tidak ada mekanisme
  "pengumuman": ketika Quality Gate mendapat cek keras baru, tidak
  ada jalur memberi tahu Chat Writer bahwa standar yang akan
  menilainya sudah berubah — Writer mengetahuinya hanya dari
  penolakan berikutnya.
- **Dampak:** agen dinilai oleh aturan yang belum pernah mereka
  terima; revisi pertama hampir pasti terbuang untuk mempelajari
  standar baru lewat kegagalan.

#### [K-11] Risiko bawaan desain: loop rekomendasi tak berujung & banjir usulan (prospektif) — Sedang
- **Bukti:** satu-satunya batas loop yang ada saat ini adalah retry
  cap 2 di dalam alur produksi (Orchestrator) dan ambang >= 3x R&D.
  Begitu kanal sebaya dibuka tanpa aturan, tidak ada yang mencegah
  A mengusulkan ke B, B meneruskan ke C, C mengusulkan balik ke A —
  atau sepuluh agen membanjiri satu penerima dengan usulan bernilai
  rendah.
- **Dampak:** ini flaw *desain target* bila tidak dicegah sejak awal;
  karena itu protokol di Bagian B memuat batas hop, kewajiban
  tanggapan yang menutup pesan, dan asas "pesan sebaya tidak pernah
  mengubah status/kontrak" agar loop selalu berhenti di manusia atau
  Orchestrator.

#### [K-12] Perselisihan antar agen tidak punya jalur penyelesaian selain menunggu user — Rendah
- **Bukti:** tidak ada dokumen yang mengatur apa yang terjadi bila
  dua agen tidak sepakat (mis. Quality Gate menilai pola dialog aman,
  Growth Analyst menunjukkan pola itu gagal di pasar; atau R&D dan
  QA Frontend berbeda soal prioritas frontend). Satu-satunya eskalasi
  yang ada adalah anomaly pause dan proposal ke user.
- **Dampak:** perselisihan kecil akan naik ke user sebagai "Perlu
  Keputusan" mentah tanpa rekomendasi gabungan, atau — lebih buruk —
  diselesaikan diam-diam oleh agen yang kebetulan menulis terakhir.

---

## B. Desain Target (To-Be): Protokol Komunikasi Antar Agen

### B.1 Prinsip penopang

1. **Sebaya untuk belajar, hierarki untuk memutuskan.** Pesan sebaya
   bersifat usulan/pengetahuan — tidak pernah mengubah status cerita,
   kontrak, skema, atau aturan bisnis. Keputusan tetap di Orchestrator
   (operasional) dan user (kontrak/skema/aturan bisnis).
2. **Satu amplop untuk semua.** Semua komunikasi antar agen — termasuk
   proposal R&D dan masukan frontend — memakai amplop standar yang
   sama (B.2). Dialek per agen dilarang lahir lagi (menutup K-03/K-09).
3. **Setiap pesan wajib ditutup.** Pesan tanpa tanggapan adalah pesan
   yang hilang; penerima wajib menanggapi terima/tolak + alasan
   (menutup K-04).
4. **Tercatat atau tidak terjadi.** Semua pesan masuk log bersama
   (B.6) — pola lintas pesan adalah bahan baku R&D (menutup K-07).
5. **Pendek dan berbasis bukti.** Isi pesan maksimal ringkas; klaim
   tanpa bukti/data pendukung ditolak sebagai HIPOTESIS, bukan aturan
   (selaras dengan kaidah tulis-balik R&D).

### B.2 Amplop pesan standar

Semua pesan ditulis sebagai satu blok teks berikut (di log bersama
pada fase dokumen; di tabel `agent_messages` pada fase live bila
disetujui — lihat Bagian C):

```
PESAN AGEN | ID: MSG-<YYYYMMDD>-<NNN> | REF: <ID pesan yang dijawab, atau ->
DARI: <id agen pengirim, sesuai agents.json>
KE: <id agen penerima | broadcast>
JENIS: <salah satu dari B.3>
TOPIK: <kebab-case singkat, mis. pola-overflow-bubble | frontend:tombol-approve | performa:hook-slide-1>
PRIORITAS: <normal | tinggi>
ISI: <maks. ±5 baris: apa yang diusulkan/dilaporkan/diminta, spesifik>
BUKTI: <data pendukung: story_code & message_id / slide, angka metrik, hitungan pola di log, tautan file laporan — atau "belum ada (HIPOTESIS)">
TINDAK LANJUT DIMINTA: <tindakan konkret yang diminta dari penerima>
BATAS TANGGAPAN: <siklus kerja berikutnya penerima | tanggal untuk prioritas tinggi>
```

Aturan amplop:

- **ID unik & berurutan per hari** (`MSG-20261201-001`, dst.); tanggapan
  adalah pesan baru dengan `REF` menunjuk ID yang dijawab — rantai
  percakapan dapat ditelusur dari log.
- **KE `broadcast`** hanya untuk `LEARNING_SHARE` dan pengumuman
  perubahan aturan; penerima broadcast yang berkepentingan sesuai
  matriks (B.4) tetap wajib menanggapi bila tindak lanjut diminta
  darinya secara eksplisit di ISI.
- **PRIORITAS `tinggi`** hanya untuk: risiko publikasi salah/ganda,
  pola kegagalan yang sedang aktif membakar retry/DLQ, dan perubahan
  kebijakan platform. Penyalahgunaan prioritas tinggi dicatat R&D
  pada audit ringan.

### B.3 Jenis pesan (7)

| JENIS | Arti | Contoh pemakaian |
|-------|------|------------------|
| `PROPOSAL` | Usulan perubahan cara kerja/aturan di wilayah penerima | R&D mengusulkan cek permanen baru ke Quality Gate |
| `PROBLEM_REPORT` | Laporan masalah ke pemilik fungsi wilayah masalah itu | Visual QC melaporkan pola overflow akibat bubble panjang ke Chat Writer |
| `SOLUTION_OFFER` | Tawaran solusi dari pengalaman wilayah sendiri | Renderer menawarkan pola kepadatan bubble aman ke Chat Writer |
| `RECOMMENDATION` | Rekomendasi sesuai spesialisasi pengirim, tanpa klaim masalah | Growth Analyst merekomendasikan pola hook ke Research Brief |
| `HELP_REQUEST` | Minta bantuan/data/keahlian penerima | Research Brief meminta data mentah performa ke Growth Analyst |
| `LEARNING_SHARE` | Pembelajaran terbukti untuk ditulis balik / diumumkan | R&D menyiarkan cek keras baru ke Quality Gate + Chat Writer |
| `DECISION_NEEDED` | Hal yang hanya boleh diputuskan Orchestrator (operasional) atau user (kontrak/skema/aturan bisnis) | Usulan mengubah ambang QC, skema tabel, kontrak Script JSON |

### B.4 Matriks routing per spesialisasi

Untuk tiap agen: siapa yang **boleh ia hubungi langsung** (tanpa lewat
Orchestrator) dan topiknya. Di luar matriks ini, jalur resmi tetap
lewat Orchestrator. Semua baris tunduk pada aturan main B.5.

**1. `orchestrator` — Orchestrator**
- KE semua agen: routing operasional, keputusan konflik antar agen,
  penerusan `DECISION_NEEDED` ke user, pemicu audit R&D (pola >= 3x).
- MENERIMA dari semua agen: `DECISION_NEEDED`, eskalasi konflik,
  sinyal anomaly, laporan penutupan pesan prioritas tinggi.

**2. `research-brief` — Research Brief**
- → `chat-writer` (PROPOSAL/HELP_REQUEST): penajaman premis, kelayakan
  Detail Detektif divisualkan, batas realistis latar.
- → `growth-analyst` (HELP_REQUEST): data mentah di balik
  `winning_hypotheses`/`kill_list` sebelum memakai polanya.
- → `system_research_development` (PROBLEM_REPORT): pola premis yang
  berulang gagal QC/retensi di banyak cerita.
- → `frontend_qa_uiux` (topik `frontend:*`): tampilan brief/hipotesis
  di Mission Control.
- MENERIMA dari: `growth-analyst` (RECOMMENDATION pola performa),
  `chat-writer` (PROBLEM_REPORT brief tidak bisa ditulis),
  `system_research_development` (LEARNING_SHARE tren/format).

**3. `chat-writer` — Chat Writer**
- → `research-brief` (PROBLEM_REPORT): brief mustahil ditulis natural
  (detail detektif tidak bisa divisualkan, relasi tokoh tidak jelas).
- → `quality-gate` (HELP_REQUEST): klarifikasi `revision_notes` yang
  ambigu sebelum merevisi (bukan negosiasi skor).
- → `visual-evidence` (RECOMMENDATION): deskripsi adegan foto yang
  realistis untuk diambil tokoh (sudut, posisi pemotret).
- → `system_research_development` (PROBLEM_REPORT): pola penolakan QC
  yang berulang karena aturan, bukan karena naskahnya.
- MENERIMA dari: `quality-gate` (pola cacat agregat lintas cerita —
  di luar `revision_notes` per cerita), `visual-authenticity-qc`
  (PROBLEM_REPORT pola cacat visual berakar teks), `renderer-archivist`
  (PROBLEM_REPORT script tidak ter-render), `growth-analyst`
  (RECOMMENDATION pola dialog/hook yang menang), R&D (LEARNING_SHARE).

**4. `quality-gate` — Quality Gate**
- → `chat-writer` (LEARNING_SHARE/PROBLEM_REPORT): pola cacat agregat
  lintas cerita (bukan revisi satu cerita — itu tetap `revision_notes`).
- → `visual-authenticity-qc` (RECOMMENDATION): kandidat cek visual
  baru dari pola teks; koordinasi struktur `qc_notes` (lihat B-14).
- → `visual-evidence` (HELP_REQUEST): konfirmasi kelayakan foto untuk
  detail detektif tertentu sebelum cerita lolos.
- → `system_research_development` (PROBLEM_REPORT): pola FAIL yang
  mulai terlihat (< 3x pun boleh dilaporkan sebagai HIPOTESIS).
- MENERIMA dari: `chat-writer` (HELP_REQUEST klarifikasi),
  `growth-analyst` (RECOMMENDATION dari komentar penonton — lewat R&D
  bila menjadi cek permanen), R&D (PROPOSAL cek permanen).

**5. `visual-evidence` — Visual Evidence**
- → `chat-writer` (RECOMMENDATION): batas realistis `image_brief_id`
  (adegan yang bisa dihasilkan tanpa terlihat AI).
- → `renderer-archivist` (HELP_REQUEST/PROBLEM_REPORT): format &
  ukuran file mentah; foto yang rusak di proses Sharp.
- → `visual-authenticity-qc` (HELP_REQUEST): klarifikasi cek
  foto-bukan-AI untuk kasus tepi (anomali sangat samar).
- MENERIMA dari: `visual-authenticity-qc` (PROBLEM_REPORT foto terlihat
  AI berulang), `renderer-archivist` (PROBLEM_REPORT kualitas mentah),
  `quality-gate` (HELP_REQUEST kelayakan).

**6. `renderer-archivist` — Renderer & Archivist**
- → `visual-evidence` (PROBLEM_REPORT): foto mentah terlalu bersih /
  terlihat AI sebelum dirender; file hilang/rusak.
- → `chat-writer` (PROBLEM_REPORT): script tidak bisa dirender apa
  adanya (kepadatan bubble, slide luber) — akar teks, bukan render.
- → `visual-authenticity-qc` (HELP_REQUEST): klarifikasi cacat sebelum
  render ulang (menghemat percobaan render).
- → `system_research_development` (LEARNING_SHARE/PROBLEM_REPORT):
  jebakan prosedural mesin render (TheFake/HeyFake/internal).
- MENERIMA dari: `visual-authenticity-qc` (daftar `defects` — jalur
  pipeline yang sudah ada, kini boleh disertai pesan pola),
  `visual-evidence` (HELP_REQUEST format file).

**7. `visual-authenticity-qc` — Visual Authenticity QC**
- → `chat-writer` (PROBLEM_REPORT): pola cacat visual yang akarnya
  teks — bubble kepanjangan, kepadatan tidak natural, elemen non-teks
  berlebihan (menutup K-02).
- → `visual-evidence` (PROBLEM_REPORT): foto bukti berulang terlihat
  AI / melanggar uji pantulan pemotret.
- → `renderer-archivist`: `defects` per paket (jalur pipeline) +
  pesan pola bila cacat sama muncul di banyak cerita.
- → `quality-gate` (RECOMMENDATION): sinkronisasi temuan teks-visual
  (pola yang lolos QC teks tetapi gagal visual berulang kali).
- → `system_research_development` (PROBLEM_REPORT): pola FAIL visual
  >= 3x sebagai kandidat cek permanen / perbaikan template.
- MENERIMA dari: `quality-gate`, `visual-evidence`, `renderer-archivist`
  (HELP_REQUEST klarifikasi), R&D (PROPOSAL cek keras baru).

**8. `social-media-officer` — Social Media Officer**
- → `growth-analyst` (PROBLEM_REPORT): metrik tidak tertarik, perilaku
  platform aneh, unggahan yang dicurigai ganda (lihat juga B-11).
- → `orchestrator`: sinyal anomaly & kegagalan API (jalur yang sudah
  ada, kini dalam amplop, PRIORITAS tinggi bila menyangkut publikasi).
- → `system_research_development` (PROBLEM_REPORT): perubahan
  kebijakan/format platform yang teramati saat publikasi.
- → `frontend_qa_uiux` (topik `frontend:*`): tampilan antrean tayang
  di Mission Control.
- MENERIMA dari: `growth-analyst` (RECOMMENDATION jam tayang &
  penyesuaian jadwal berbasis data).

**9. `growth-analyst` — Growth Analyst**
- → `research-brief` (RECOMMENDATION): pola performa untuk premis
  berikutnya — jalur langsung **di samping** `growth_memory`, dengan
  bukti metrik mentah (menutup K-06 sebagian).
- → `chat-writer` (RECOMMENDATION): pola dialog, hook, dan struktur
  Part yang terbukti menang/kalah — langsung ke penulis, tidak hanya
  tersaring lewat brief.
- → `quality-gate` (RECOMMENDATION): pola retensi & komentar penonton
  yang menangkap cacat — **lewat R&D** bila usulannya adalah cek
  permanen baru (R&D pemilik protokol cek permanen).
- → `social-media-officer` (RECOMMENDATION): jam tayang & jeda Part
  berbasis data 24h/72h.
- → `system_research_development` (PROBLEM_REPORT/LEARNING_SHARE):
  komentar penonton yang menangkap cacat sistematis; pola performa
  yang menuntut perubahan aturan.
- MENERIMA dari: `research-brief` (HELP_REQUEST data mentah),
  `social-media-officer` (PROBLEM_REPORT metrik/platform).

**10. `system_research_development` — R&D Sistem**
- → semua agen (LEARNING_SHARE broadcast; PROPOSAL per agen):
  pembelajaran terbukti, kandidat cek permanen, hasil audit.
- → `orchestrator` (DECISION_NEEDED): proposal kontrak/skema/kode —
  diteruskan ke user; R&D tidak menerapkan sendiri.
- → `frontend_qa_uiux` (topik `frontend:*`): temuan audit yang
  menyentuh frontend.
- MENERIMA dari semua agen: PROBLEM_REPORT pola sistemik, pola FAIL
  (termasuk < 3x sebagai HIPOTESIS), permintaan riset/audit.

**11. `frontend_qa_uiux` — Frontend QA & UI/UX**
- MENERIMA dari semua agen (topik `frontend:*`): temuan/usulan
  frontend — format lama `MASUKAN FRONTEND` **digantikan amplop
  standar** (lihat B.7).
- → pengirim (tanggapan wajib): terima + perbaikan diterapkan, atau
  tolak + alasan tertulis — kewajiban yang sudah ada dipertahankan
  dan kini berlaku simetris untuk semua agen.
- → `orchestrator` (DECISION_NEEDED): masukan yang menuntut perubahan
  kontrak/skema/aturan bisnis.
- → `system_research_development` (PROBLEM_REPORT): pola kegagalan
  frontend yang sistemik / berulang lintas versi Space.

### B.5 Aturan main anti-chaos (WAJIB)

1. **Pesan sebaya tidak mengubah apa pun secara langsung.** PROPOSAL /
   RECOMMENDATION / SOLUTION_OFFER hanya menjadi aturan bila penerima
   menerimanya **di wilayah wewenangnya sendiri** (mis. Quality Gate
   menambah ceknya sendiri, Chat Writer mengubah kebiasaan menulisnya)
   dan mencatatnya. Tidak ada agen yang boleh mengubah dokumen,
   status, atau konfigurasi agen lain lewat pesan.
2. **Kewajiban menanggapi.** Penerima WAJIB menanggapi setiap pesan
   yang ditujukan kepadanya — `DITERIMA` (tindak lanjut + kapan),
   `DITOLAK` (alasan tertulis), atau `DITERUSKAN` (ke siapa, sesuai
   batas hop) — paling lambat pada **siklus kerja berikutnya** sejak
   pesan tercatat (untuk PRIORITAS tinggi: pada run berikutnya
   penerima, tanpa menunggu siklus penuh). Tanggapan adalah pesan
   baru dengan `REF` ke ID asal. Pesan yang ditutup DITERIMA/DITOLAK
   tidak boleh dibuka lagi kecuali dengan bukti baru.
3. **Maksimum 2 hop penerusan.** Pesan boleh diteruskan paling banyak
   2 kali (pengirim → penerima → pihak ketiga). Setelah hop ke-2,
   pesan wajib berhenti sebagai keputusan penerima terakhir, atau
   naik menjadi `DECISION_NEEDED` ke Orchestrator. Dilarang meneruskan
   pesan yang REF-rantainya sudah memuat id agen sendiri (anti
   putaran balik).
4. **Konflik diputuskan Orchestrator.** Bila dua agen tidak sepakat
   setelah satu pertukaran tanggapan, keduanya berhenti berdebat;
   pihak yang menolak mengirim `DECISION_NEEDED` ke Orchestrator
   dengan ringkasan kedua posisi. Orchestrator memutuskan untuk hal
   operasional; bila menyentuh kontrak/skema/aturan bisnis,
   Orchestrator meneruskannya ke user (menutup K-12).
5. **Kontrak/skema/aturan bisnis selalu naik.** Apa pun yang menuntut
   perubahan `contracts/script-schema.json`, `supabase/schema.sql`,
   kode produksi, ambang QC/breaker, atau aturan bisnis yang
   didokumentasikan TIDAK boleh diselesaikan sebaya — wajib menjadi
   `DECISION_NEEDED` ke user lewat Orchestrator.
6. **Kuota kesopanan sistem.** Maksimal **3 pesan usulan aktif**
   (belum ditanggapi) dari satu pengirim ke satu penerima pada satu
   waktu; pola FAIL boleh dilaporkan kapan pun sebagai PROBLEM_REPORT
   (itu data, bukan usulan). Penerima boleh menolak usulan duplikat
   dengan merujuk ID pesan sebelumnya.
7. **Bukti atau HIPOTESIS.** Pesan yang mengklaim pola tanpa data
   pendukung wajib menulis `BUKTI: belum ada (HIPOTESIS)`; hipotesis
   tidak boleh menjadi aturan sampai terkonfirmasi (kaidah yang sama
   dengan tulis-balik R&D).

### B.6 Pencatatan pesan

**Keputusan (fase dokumen, berlaku sekarang): satu log bersama**
`docs/research/KOMUNIKASI_LOG.md` — dipilih karena paling sederhana
dan sesuai cara sistem bekerja hari ini:

- Semua agen sudah wajib membaca dokumen sebelum bekerja; satu file
  log bersama bisa dibaca di awal siklus oleh agen mana pun tanpa
  infrastruktur baru. Log per dokumen agen (alternatifnya) akan
  menyebar percakapan ke 11 file dan membuat rantai REF mustahil
  ditelusur — persis flaw K-09 yang sedang ditutup.
- Format: append-only; setiap pesan = satu blok amplop (B.2);
  tanggapan ditambahkan sebagai blok baru di bawahnya dengan `REF`.
  Tidak ada pesan yang diedit setelah tertulis (koreksi = pesan baru).
- R&D meninjau log ini pada audit ringan mingguan: pesan tak terjawab
  melewati batas tanggapan, penyalahgunaan prioritas tinggi, dan pola
  berulang adalah bahan temuannya.

**Fase live (DITERAPKAN di skema, 1 Des 2026):** tabel
`agent_messages` kini ADA di `supabase/schema.sql` agar pesan bisa
diantrekan dan ditugaskan di Fase 3 (kolom mengikuti desain Bagian C,
dengan nama kolom SQL `msg_type` dan `is_broadcast`). Yang masih
tertunda ke Fase 3 adalah otomasi runtime yang membaca/menulisnya dan
tampilan percakapan di Mission Control — lihat Bagian C.

### B.7 Penyamaan format yang sudah ada

- **MASUKAN FRONTEND → amplop standar.** Masukan ke QA Frontend kini
  dikirim sebagai amplop (B.2) dengan `KE: frontend_qa_uiux`,
  `TOPIK` diawali `frontend:`, dan `JENIS` sesuai maksudnya
  (PROBLEM_REPORT / PROPOSAL / RECOMMENDATION). Tiga unsur format lama
  terpetakan: `sumber` → `DARI`, `masalah/usulan` → `ISI`,
  `dampak ke pengguna` → masuk `ISI`/`BUKTI`. Kewajiban QA Frontend
  menanggapi terima/tolak + alasan tidak berubah — kini menjadi
  kewajiban semua agen (B.5 aturan 2).
- **Proposal R&D → amplop standar.** Proposal "Perlu Keputusan" dari
  R&D dikirim sebagai pesan `JENIS: DECISION_NEEDED` ke `orchestrator`
  (isi & opsi tetap di laporan riset; amplop adalah sampul yang
  tercatat di log). Usulan pengembangan yang tidak menyentuh
  kontrak/skema/kode dikirim sebagai `PROPOSAL` ke agen pemilik
  wilayahnya. Entri `PEMBELAJARAN` di laporan R&D tetap berlaku
  sebagai format laporan; penyampaiannya ke agen terkait dilakukan
  sebagai pesan `LEARNING_SHARE`.

### B.8 Contoh alur nyata

**Alur 1 — Pola FAIL visual berulang menjadi cek permanen**
1. Visual Authenticity QC menemukan overflow pada slide dengan bubble
   `me` > ±180 karakter di KAS-004, KAS-005, KAS-007 (3 cerita berbeda,
   selalu lolos QC teks).
2. Visual QC mengirim `PROBLEM_REPORT` (PRIORITAS normal) ke
   `chat-writer`, TOPIK `pola-overflow-bubble`: bukti 3 story_code +
   slide; tindak lanjut diminta: pecah bubble panjang menjadi 2–3
   bubble. Salinan pola yang sama dikirim sebagai `PROBLEM_REPORT`
   ke `system_research_development` karena sudah >= 3x.
3. Chat Writer menanggapi `DITERIMA` (REF ke ID pesan) dan mencatat
   batas panjang bubble sebagai kebiasaan menulisnya.
4. R&D memverifikasi pola dari `agent_run_logs` + `qc_notes`, lalu
   mengirim `PROPOSAL` cek permanen ke `quality-gate` (cek panjang
   bubble per pengirim di gerbang teks — kegagalan murah sebelum
   render, sejalan C-02) dan `LEARNING_SHARE` broadcast.
5. Quality Gate menanggapi `DITERIMA`; cek berlaku mulai siklus
   berikutnya. Rantai berhenti: 2 hop, semua tercatat di log.

**Alur 2 — Komentar penonton menangkap cacat**
1. Growth Analyst membaca komentar berulang di 3 unggahan mistis:
   "jam di screenshot-nya besok, ini rekaman kemarin ya?" — penonton
   menangkap ketidaksesuaian jam tayang vs jam cerita (bandingkan
   D-10).
2. Growth Analyst mengirim `RECOMMENDATION` ke
   `system_research_development` (bukan langsung ke Quality Gate,
   karena usulannya berpotensi menjadi cek permanen + menyentuh
   aturan jam tayang): bukti = kutipan komentar + 3 post_id.
3. R&D menilai: cek "jam cerita vs jam tayang" adalah kandidat cek
   permanen untuk Quality Gate → `PROPOSAL` ke `quality-gate`;
   sedangkan perubahan jam tayang menyentuh aturan bisnis →
   `DECISION_NEEDED` ke `orchestrator` untuk diteruskan ke user.
4. Quality Gate menerima ceknya; keputusan jam tayang menunggu user.
   Dua jalur, dua wewenang, tidak tercampur.

**Alur 3 — Masukan frontend dari agen mana pun**
1. Growth Analyst mendapati grafik tren di tab Growth Brain terpotong
   di layar mobile saat menyiapkan laporan mingguan.
2. Ia mengirim amplop `PROBLEM_REPORT`, `KE: frontend_qa_uiux`,
   `TOPIK: frontend:grafik-tren-mobile`, bukti: tab + ukuran layar +
   apa yang terpotong.
3. QA Frontend mereproduksi, memperbaiki langsung (wewenangnya),
   menjalankan uji regresi penuh, dan menanggapi `DITERIMA` + entri
   log perubahan frontend (format `UBAH FRONTEND` yang sudah ada) —
   REF menunjuk pesan Growth Analyst.
4. Bila perbaikannya ternyata menuntut perubahan makna data grafik,
   QA Frontend menolak bagian itu dengan alasan tertulis dan
   mengirim `DECISION_NEEDED` ke Orchestrator.

---

## C. Sudah Diterapkan vs Perlu Keputusan

### Sudah diterapkan (dokumen & metadata saja — tanggal 1 Desember 2026)

| # | Item | Bukti |
|---|------|-------|
| 1 | Dokumen protokol ini (peta as-is, flaw K-01 s.d. K-12, desain to-be) | File ini |
| 2 | Log bersama fase dokumen dibuat | `docs/research/KOMUNIKASI_LOG.md` |
| 3 | Bagian "Komunikasi Antar Agen" ditambahkan ke 11 file agen (per-agen: jalur keluar + topiknya, kewajiban menanggapi, rujukan amplop) | `agents/*.md` |
| 4 | Format MASUKAN FRONTEND disamakan ke amplop standar (isi perlakuan tidak diubah) | `agents/frontend-qa-uiux.md` Tugas 3 |
| 5 | Format proposal R&D disamakan ke amplop standar (DECISION_NEEDED / PROPOSAL / LEARNING_SHARE) | `agents/system-research-development.md` Tugas 4–5 |
| 6 | Metadata `comms` (can_contact + topics) per agen | `agents/agents.json` (JSON tervalidasi) |
| 7 | Rujukan protokol di README | `README.md` bagian 7 Agen |

### Status eksekusi (diperbarui 1 Desember 2026 — eksekusi langsung atas perintah user)

| # | Item | Status |
|---|------|--------|
| 1 | **Tabel `agent_messages`** di `supabase/schema.sql` (fase live): kolom `id`, `msg_ref` (ID amplop), `ref_id`, `from_agent`, `to_agent` (atau `broadcast`), `type`, `topic`, `priority`, `body`, `evidence`, `requested_action`, `respond_by`, `status` (`open/accepted/rejected/forwarded/decided`), `created_at`, `responded_at`. | **DITERAPKAN** — tabel dibuat di `supabase/schema.sql` dengan CHECK untuk `msg_type`/`priority`/`status`, indeks pesan terbuka, RLS aktif tanpa policy baca (tampilan menyusul). Penamaan SQL: `msg_type` (bukan kata cadangan `type`) dan `is_broadcast` menggantikan nilai `to_agent='broadcast'`. B-12 diputuskan bersamaan (policy SELECT-only `authenticated`). |
| 1b | **Aturan baca di awal run + penanda kedaluwarsa prosedural** (penegakan fase dokumen untuk K-04/K-08). | **DITERAPKAN** — `agents/orchestrator.md` bagian Komunikasi Antar Agen: Orchestrator membaca pesan `open` di awal setiap run terjadwal sebelum memanggil agen, prioritas `tinggi` lebih dulu; pesan lewat BATAS TANGGAPAN ditandai `KEDALUWARSA` dan dieskalasikan. |
| 2 | **Otomasi penjadwalan & pembacaan pesan**: runtime yang di awal tiap run agen membaca pesan terbuka untuknya dan mewajibkan tanggapan sebelum run ditutup. | **TERTUNDA-Fase 3** — murni pekerjaan runtime; versi proseduralnya sudah berlaku (item 1b). |
| 3 | **Penegakan batas tanggapan (SLA) terprogram**: penanda otomatis pesan kedaluwarsa + eskalasi ke Orchestrator/R&D. | **TERTUNDA-Fase 3** — bergantung pada item 2; versi proseduralnya sudah berlaku (item 1b). |
| 4 | **Tampilan percakapan agen di Mission Control** (tab/panel pesan antar agen). | **TERTUNDA-Fase 3** — pekerjaan frontend (wilayah QA Frontend) setelah runtime item 2 berjalan; tabelnya sudah siap (item 1). |

---

## D. Peran Protokol Ini dalam Lapis S (Sistem Agen yang Memperbaiki Diri)

**Ditambahkan 2 Desember 2026** — mandat user 2026-12-02 21:26 WIB
menetapkan keseluruhan sistem sebagai **Self-Improving Agents**
(dokumen induk: `docs/LAPIS_SWABELAJAR.md`). Protokol komunikasi di
dokumen ini adalah **saraf belajarnya**: putaran belajar Lapis S
(catat pengalaman → refleksi → konsolidasi → usulan perbaikan
berBUKTI → penerapan bertingkat → verifikasi regresi → pencatatan
permanen) berjalan seluruhnya memakai amplop, jenis pesan, matriks
routing, dan aturan anti-chaos Bagian B — tidak ada kanal belajar
kedua yang dibuat.

Pemetaan tahap putaran → jenis pesan (ringkas; tabel lengkap di
dokumen induk Bagian 5):

- Refleksi kegagalan/pola → `PROBLEM_REPORT` (pola ≥ 3x juga ke R&D,
  kewajiban registri kesalahan Lapis S).
- Pembelajaran terbukti di wilayah sendiri → `LEARNING_SHARE`.
- Usulan perbaikan wilayah agen lain → `PROPOSAL` dengan format
  PERBAIKAN berBUKTI (pola, bukti run, efek diharapkan, cara
  mengukur, tingkat wewenang, risiko mundur).
- Hal tingkat wewenang (c) → `DECISION_NEEDED` ke Orchestrator →
  user, persis seperti sebelumnya.

Satu pemakaian khusus amplop di Lapis S: **permintaan skill**
(dokumen induk Bagian 8). Agen yang menemukan kelemahan pada
dirinya/sistem meminta skill ke Agen R&D sebagai amplop
`HELP_REQUEST` (atau `PROPOSAL` bila sudah mengusulkan kandidat)
berformat wajib berbukti, dan setiap permintaan tercatat sebagai
entri `docs/research/REGISTRI_PERMINTAAN_SKILL.md` (ID
`PSK-<YYYYMMDD>-<NNN>`) yang statusnya digerakkan R&D sampai
terpasang atau ditolak beralasan. Tidak ada jenis pesan baru yang
dibuat untuk ini.

Yang **tidak** berubah oleh Lapis S: amplop B.2, ketujuh jenis pesan
B.3, matriks B.4, dan seluruh aturan main B.5 (pesan sebaya = usulan,
kewajiban menanggapi, maks. 2 hop, kuota kesopanan, bukti-atau-
HIPOTESIS). Lapis S menaikkan *frekuensi dan kewajiban* belajar di
atas protokol ini; ia tidak melonggarkan satu pun batas lalu
lintasnya. Pencatatan tetap di `docs/research/KOMUNIKASI_LOG.md`
pada fase dokumen dan tabel `agent_messages` pada fase live
(Bagian B.6/C dokumen ini).

---

*Dokumen ini adalah sumber kebenaran protokol komunikasi antar agen.
Perubahan atas protokol ini sendiri adalah perubahan aturan bisnis:
hanya lewat `DECISION_NEEDED` ke user.*
