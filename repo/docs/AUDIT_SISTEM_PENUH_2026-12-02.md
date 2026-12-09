# AUDIT SISTEM PENUH — WA Content Factory (2026-12-02)

**Perintah:** user, 2026-12-02 23:09 WIB — "Audit semua sistem. Optimisasi
juga jika ada slop flaw di pipeline atau workflow untuk semua system juga".
**Cakupan:** L1 dokumen agen · L2 graph & kontrak · L3 perkakas (dijalankan,
bukan hanya dibaca) · L4 Space Mission Control · L5 mesin belajar &
komunikasi · L6 slop pipeline/workflow.

## Metode per lapisan (aturan peruntukan skill ditegakkan)

| Lapisan | Metode (bidangnya masing-masing) |
|---|---|
| L1, L2, L5, L6 | egm-drift-report (selisih dokumen vs kenyataan), egm-review (tinjauan konteks segar — divalidasi subagen Goldfish terpisah), protokol audit Agen R&D proyek (gradasi Kritis/Tinggi/Sedang/Rendah; FAIL ≥3x → cek permanen), peer-review + scientific-critical-thinking (disiplin bukti & anti-bias) |
| L3 | code-simplification (penilaian kesederhanaan, prinsip perilaku-tidak-berubah) + silent-failure-hunter (kegagalan diam; temuannya dipetakan ke kelas registri GAG-SIS/GAG-KOM) |
| L4 | unslop — **hanya** untuk lapisan tampilan antarmuka (Space) |
| Fase optimisasi | egm-lite sebagai disiplin iterasi: perbaikan kecil berurutan, masing-masing diverifikasi sebelum lanjut |

**Pembelajaran aturan (koreksi user 2026-12-02 23:12 WIB):** unslop adalah
skill tampilan antarmuka saja. Pemakaiannya sebagai "lensa slop
pipeline/workflow" pada draf awal audit ini **ditarik kembali**; seluruh
temuan L2/L5/L6 dinilai ulang dan dilaporkan atas nama metode bidangnya
(EGM/R&D). Setiap skill hanya dipakai untuk peruntukannya; bila tidak ada
skill yang cocok, dikatakan apa adanya — tidak mengatasnamakan skill lain.

## Ringkasan hasil

- **Kritis: 0 · Tinggi: 1 · Sedang: 6 · Rendah: 16** (total 23 temuan).
- **15 butir perbaikan diterapkan** (24 suntingan berkas + 1 pemasangan
  paket), semuanya dalam wewenang terdelegasi Lapis S — tidak ada anchor,
  ambang gerbang, kontrak/skema, angka bisnis, atau janji tampilan yang
  diubah sepihak.
- **4 butir Perlu Keputusan** (2 baru dari audit ini, 2 berdiri dari
  pekerjaan sebelumnya).
- Suite verifikasi akhir: lint **LULUS 0/0** · visual_qc **PASS 92/92** ·
  regresi emas **10/10 slide diff 0,0%** · planner berjalan ·
  `node --check` 4/4 · `py_compile` 3/3 · agents.json & graph.yaml parse.
- Validasi Goldfish (konteks segar, adversarial): **14/14 butir temuan &
  klaim tanpa kesalahan material**.

---

## L1 — Dokumen agen (11 dokumen + agents.json)

- **S-01 [Sedang · DIPERBAIKI] Status hantu `ready`.** `orchestrator.md`
  menyebut antrean "(`scheduled` / `ready`)" — `ready` tidak ada di enum
  kanonis 15 nilai. Ini sisa temuan AUDIT_FASE1 B-07: enum-nya diperbaiki
  dulu, sebutan liarnya tertinggal. → `/ ready` dihapus.
- **R-01 [Rendah · DIPERBAIKI]** `agents.json` field `notes` masih berbunyi
  "Proyek memiliki 7 agen sesuai brief" — kini 11 agen. → Ditulis ulang:
  9 pipeline + 2 pendukung.
- **R-02 [Rendah · DIPERBAIKI]** `system-research-development.md` menyebut
  "alur yang dipakai 9 agen lain" — sejak QA Frontend ada, agen lain = 10.
  → Diperbaiki menjadi 10.
- **R-03 [Rendah · DIPERBAIKI]** Cakupan audit berkala R&D (Tugas 2) hanya
  menyebut `tools/visual_qc.py` dan `tools/dry_render.py` — tidak mencakup
  `script_lint.py` (anchor A2) dan `slide_planner.mjs`. → Keduanya
  ditambahkan ke enumerasi.
- **R-04 [Rendah · DIPERBAIKI]** `renderer-archivist.md` tak konsisten
  internal: Kebijakan menyebut ekspor TheFake "PNG 1080x1920", prosedurnya
  sendiri mencatat file riil 1215×2160 (1080x1920 = label opsi ekspor).
  → Dua titik diselaraskan: "opsi berlabel 1080x1920; file riil 1215×2160".
- **S-04 [Sedang · DIPERBAIKI] Checklist QA basi.** `frontend-qa-uiux.md`
  Tugas 1 masih memerintahkan uji "geser 6 slide", "klik node 7 agen",
  "alur 9 langkah" — Space kini menampilkan 10 slide dan graph 12 node.
  → Diganti wording tahan-angka ("geser slide sampai batas akhir
  (KAS-001: 10 slide)", "klik node agen pada graph", "alur simulasi
  sampai selesai"). Tidak ada ambang yang berubah.
- **R-14 [Rendah · DITERIMA]** Ringkasan `edges_out` per agen di
  `agents.json` tidak sepenuhnya mencerminkan partisipasi FAN_IN
  multi-sumber. Diterima: itu ringkasan metadata; `graph.yaml` adalah
  sumber kebenaran dan terverifikasi cocok persis (lihat L2).
- **R-15 [Rendah · DITERIMA]** Orchestrator menjadwalkan Visual Evidence
  serial sesudah Quality Gate, sedangkan graph memodelkannya FAN_OUT
  (temuan G-01). Diterima: serial adalah realita cron fase dokumen;
  penegakan paralel adalah runtime Fase 3 — sudah diakui proyek di G-01.
- **T-01 [Tinggi · PERLU KEPUTUSAN — PK-2]** Lihat L6.

**Terverifikasi sehat di L1:** bobot QC 35/25/40 dan lantai ≥70 konsisten
di semua dokumen; rasio portofolio 70/20/10 konsisten; rentang slide
inti 8–12 / IG 10–14 konsisten pasca-riset; kewajiban Lapis S dan hak
meminta skill hadir di ke-11 dokumen agen.

## L2 — Graph & kontrak

- **Verifikasi programatik graph: LOLOS PENUH.** 15 node, 27 edge
  (DATA 14 / GATE 5 / FAN_OUT 3 / FEEDBACK 3 / FAN_IN 2), 10 anchor semua
  `dapat_diubah_oleh_agen: false`, 9 keputusan tanpa-edge, nol rujukan
  menggantung — persis seperti klaim `LAPORAN_GRAPH_ENGINEERING.md` dan
  dikonfirmasi ulang oleh peninjau Goldfish dengan skripnya sendiri.
- **S-02 [Sedang · PERLU KEPUTUSAN — PK-1] qc_notes "dua kunci" basi.**
  Struktur operasional kini **tiga** kunci `{text_qc, hook_qc, visual_qc}`
  (hook_qc ditambahkan riset slide 2026-12-02; `quality-gate.md` sudah
  benar). Yang masih berbunyi "dua kunci": anchor **A7 di graph.yaml**,
  komentar di **supabase/schema.sql** (baris ~69), dan tabel A7 di
  LAPORAN_GRAPH_ENGINEERING. Dua yang pertama menyentuh anchor beku dan
  berkas kontrak → tidak diubah sepihak. Bagian metadata di
  `agents.json` (output quality-gate) **sudah diperbaiki** menjadi
  "struktur tiga kunci" karena itu metadata deskriptif, bukan kontrak.
- **R-06 [Rendah · DIPERBAIKI]** `.env.example` tidak memuat
  `SUPABASE_ANON_KEY`, padahal keputusan B-12 dan `FASE2_CHECKLIST.md`
  mewajibkannya untuk Fase 2. → Ditambahkan (nama variabel saja, tanpa
  nilai — berkas templat).
- **Terverifikasi sehat di L2:** enum status di schema.sql = tepat 15
  nilai; jumlah tabel = 6 (termasuk `agent_messages`); bidang kontrak
  (`contains_reveal`, `ig_extension`, `legacy_fixture`,
  `conversation_history`, `duration_seconds`, `date_label`) dikenal
  skema dan ditegakkan lint. Planner tidak memakai `legacy_fixture`/
  `duration_seconds` — bukan celah: planner mengukur tinggi teks
  terukur, penegakan kontrak adalah wilayah lint.

## L3 — Perkakas (semua dijalankan)

Hasil jalan sebelum perbaikan: lint LULUS 0/0 · visual_qc normal PASS
92/92 (skor 100,0) · `--golden` 10/10 slide 0,0% · planner mengonfirmasi
struktur 10 slide KAS-001 · dry_render 20 berkas OK · `node --check`
semua berkas JS OK. Temuan (tiga di antaranya dari silent-failure-hunter,
kelas GAG-SIS):

- **S-05 [Sedang · DIPERBAIKI] QC produksi bergantung folder "spike".**
  `default_odiff_bin()` di visual_qc hanya menunjuk
  `tools/spike-odiff/node_modules/...` — alat QC resmi bergantung pada
  folder bernama spike (bekas uji pasang). → `odiff-bin@4.5.0` (versi
  sama persis) dipasang resmi ke `tools/` (`tools/package.json` kini
  memuatnya), urutan path bawaan dipindah ke `tools/node_modules`,
  jalur spike dipertahankan sebagai cadangan terakhir. Regresi emas
  sesudahnya tetap 0,0% di 10 slide.
- **R-07 [Rendah · DIPERBAIKI · GAG-SIS]** `script_lint.py` melempar
  traceback Python mentah (~20 baris) untuk berkas hilang/JSON rusak.
  Kode keluarnya benar (1), tampilannya tidak bisa ditindak. →
  Ditangkap `OSError`/`JSONDecodeError` → satu baris
  "ERROR: tidak bisa membaca script …", return 1 (semantik gerbang
  tidak berubah).
- **R-08 [Rendah · DIPERBAIKI · GAG-SIS + penyederhanaan kode]**
  Mode `--dir` visual_qc mencari script pendamping dengan
  `except: continue` dan kondisi selalu-benar
  `(story_dir.parent.parent / "samples")` (objek Path selalu truthy);
  bila tak ketemu, cek data (jumlah slide & riwayat) **terlewat
  diam-diam** dan run tetap bisa PASS dengan cek lebih sedikit. →
  Kondisi disederhanakan; bila script tak ditemukan kini tercetak
  "PERINGATAN: script pendamping tidak ditemukan … cek data DILEWATI".
  Mode normal tidak terpengaruh (tetap 92/92).
- **R-09 [Rendah · DIPERBAIKI · GAG-SIS]** `renderer/src/render.js:446`:
  penulisan arsip bukti mentah memakai `.catch(() => {})` — kegagalan
  tulis (disk penuh dsb.) hilang tanpa jejak. → `.catch` kini
  `console.error('PERINGATAN: gagal menulis arsip bukti mentah …')`;
  perilaku lanjut-tanpa-gagal dipertahankan. Dua pola catch lain dinilai
  **sehat**: fallback placeholder dijaga gerbang B-13 (render gagal di
  luar dry-run), dan cek pillarbox mengembalikan `{checked: false}`
  secara eksplisit, bukan lulus palsu.
- **R-10 [Rendah · DITERIMA · GAG-SIS]** Fallback `jsonschema` tidak
  terpasang di lint hanya menurunkan validasi kontrak menjadi
  *peringatan* — run bisa "LULUS dengan peringatan" tanpa validasi
  skema. Diterima untuk fase ini: perilakunya eksplisit/bersuara dan
  lingkungan proyek memasang pustakanya (run audit: 0 peringatan).
  Saran pengerasan Fase 3: di runtime produksi, jadikan ERROR.
- **R-11 [Rendah · DITERIMA]** Mode normal dan `--golden` menulis berkas
  laporan yang sama (`visual_qc_report.json`); run terakhir menimpa
  (mode golden menambahkan kunci `golden_regression`). Diterima sebagai
  desain satu-laporan-per-cerita; dicatat agar tidak mengejutkan.
- **Penilaian code-simplification (jujur):** perkakas sudah cukup
  sederhana dan terstruktur; tidak ada refactor besar yang aman dan
  perlu. Satu-satunya penyederhanaan kode murni yang diterapkan adalah
  penghapusan kondisi selalu-benar pada R-08. Tidak memaksakan
  penyederhanaan adalah bagian dari disiplin skill itu sendiri.

## L4 — Space Mission Control (unslop, khusus lapisan tampilan)

Lintasan unslop pada **sumber** Space (78 tanda, 11 kelompok — sejauh
yang dapat dinilai dari kode sumber):

- Terkonfirmasi ulang dari audit awal (AUDIT_UNSLOP_AWAL): **0 emoji**,
  **0 gradien linear**, gradien radial hanya netral slate gelap + pola
  titik halus, **0 `transition-all`**, bobot font maksimum 700, 0 italic,
  44 warna hex (mayoritas palet WhatsApp/semantik).
- Temuan awal U-01..U-05 tetap berlaku apa adanya (label seksi huruf
  kapital ber-tracking lebar; glow+pulse pada node yang memang berstatus
  live — poles saja; ritme spasi 10/14 belum jadi skala bernama; dst.).
  Tidak ada tanda berat baru dari lintasan penuh ini.
- Angka Space terverifikasi dari sumber: `QA_CHECKS` = **19 entri**,
  `GLOSSARY` = **30 istilah** — cocok dengan klaim dokumen QA.
- **R-16 [Rendah · DITERIMA → antrean QA]** Kelompok tanda yang hanya
  bisa dinilai dari tampilan ter-render (kontras nyata, ritme spasi
  visual, rasa template) tidak dapat dituntaskan dari sumber, dan tugas
  ini melarang membangun ulang Space. → Masuk antrean lintasan Mode
  Pengguna QA Frontend berikutnya. Sisa temuan Mode Pengguna yang
  tercatat di dalam Space bersifat simulasi panel saran; penutupan
  nyatanya juga wilayah ronde QA itu.

## L5 — Mesin belajar & komunikasi

- **S-03 [Sedang · DIPERBAIKI sebagian + DITERIMA · GAG-KOM]**
  `LAPIS_SWABELAJAR.md` Bagian 6 menyatakan refleksi "ditulis sebagai
  amplop di `docs/research/KOMUNIKASI_LOG.md`" sebagai bagian yang
  "sudah berjalan prosedural hari ini" — tetapi log itu **kosong**
  ("Belum ada pesan tercatat"); belum ada satu pun amplop yang pernah
  dipertukarkan. Putaran belajar yang nyata terjadi (audit R&D, adopsi
  skill, perbaikan QA) berjalan di dalam sesi tanpa amplop tertulis.
  → Ditambahkan **catatan audit bertanggal** di Bagian 6 yang menyatakan
  keadaan ini apa adanya. Substansinya DITERIMA dengan alasan fase:
  protokolnya tertulis dan kewajiban bacanya berlaku; pertukaran amplop
  pertama menunggu siklus produksi pertama / Fase 3. Tidak ada pesan
  yang direkayasa untuk mengisi log.
- **R-13 [Rendah · DITERIMA]** Registri permintaan skill
  (`docs/research/REGISTRI_PERMINTAAN_SKILL.md`) masih kosong. Wajar:
  mekanismenya baru berumur beberapa jam saat audit berjalan dan belum
  ada agen yang mengajukan. Bukan kerusakan; akan dinilai pada audit
  berkala berikutnya.
- **Terverifikasi sehat di L5:** pemetaan tahap belajar → jenis pesan di
  Lapis S Bagian 5 konsisten dengan protokol komunikasi; migrasi format
  MASUKAN FRONTEND → amplop standar terdokumentasi rapi di
  SISTEM_KOMUNIKASI_AGEN (bukan drift); backlog Fase 3 Lapis S
  (F3-S1..F3-S6) jujur memisahkan yang sudah berjalan dari yang belum.

## L6 — Slop pipeline/workflow (metode EGM drift + protokol audit R&D)

Slop yang ditemukan dan dibersihkan — semuanya berbentuk *bunyi aturan
yang menyebar dan menua tidak serentak*, bukan langkah proses yang
mubazir (alur pipeline sendiri tidak punya langkah redundan yang
terbukti; graph terverifikasi ramping):

1. **T-01 [Tinggi · PERLU KEPUTUSAN — PK-2]** `social-media-officer.md`
   aturan 1: `max_posts_per_day` (default 2) disebut punya "rentang
   konfigurasi maksimal **2–3 unggahan/hari**". Ini bertabrakan dengan
   anchor A6 (budget maks **2 cerita unik/hari**) dan satuan B-05
   (cerita unik terbit, bukan unggahan per platform); schema.sql pun
   hanya `DEFAULT 2` tanpa CHECK rentang. Angka bisnis yang menyentuh
   anchor → tidak diubah sepihak.
2. **S-06 [Sedang · DIPERBAIKI]** `BACKLOG_EKSEKUSI.md` basi di tiga
   titik: Ide 2 masih tercatat TERTUNDA (padahal DITERAPKAN 2026-12-02
   sebagai slide_planner; rekap TERTUNDA efektif 6→5); tabel verifikasi
   memuat angka potret 1 Des (visual_qc 56/56, KAS-001 6 slide) tanpa
   penanda kekinian; baris C-02/D-06 mendeskripsikan rentang slide lama
   (bubble 4–7, 6–8 slide) yang tersusul riset 8–12. → **Adendum audit
   bertanggal** ditambahkan di akhir berkas; catatan historisnya tidak
   ditulis ulang.
3. **R-12 [Rendah · DIPERBAIKI]** `output/compare/` (sampel Zeoob) dan
   `output/thefake_assets/` (aset sumber set TheFake) tidak dirujuk
   dokumen mana pun — berkas bukti yatim. → Dicatat di
   `output/thefake/KAS-001/CATATAN.md`.
4. Duplikasi bunyi yang menyimpang dan sudah disatukan audit ini:
   status `ready` (S-01), "dua kunci" qc_notes (S-02, separuh jalan —
   sisanya PK-1), "7 agen" (R-01), "9 agen lain" (R-02), dimensi ekspor
   TheFake (R-04), angka-angka README (R-05: judul "7 Agen",
   "11 cek keras" → 10, "(React + Tailwind)" → HTML satu berkas,
   pohon tools tanpa slide_planner).

---

## Perlu Keputusan (tidak diterapkan — beralasan)

| # | Isi | Alasan menahan |
|---|---|---|
| PK-1 | Samakan bunyi qc_notes menjadi **tiga kunci** di anchor A7 `graph/graph.yaml` + komentar `supabase/schema.sql` (+ tabel A7 di LAPORAN_GRAPH_ENGINEERING mengikuti) | Menyentuh anchor beku dan berkas kontrak. Fakta operasionalnya sudah tiga kunci; yang tertinggal hanya bunyi di dua berkas terkunci itu. |
| PK-2 | Tetapkan `max_posts_per_day`: rentang 2–3 unggahan/hari (dokumen Social Officer) **atau** kunci 2 cerita unik/hari sesuai anchor A6 + satuan B-05; bila rentang dipertahankan, tambahkan CHECK di schema.sql | Angka bisnis + anchor. Rekomendasi R&D: kunci ke A6/B-05 (2 cerita unik/hari) dan hapus frasa rentang 2–3, karena satuan unggahan-per-platform membuka celah melewati budget cerita. |
| PK-3 | Registri kesalahan sebagai artefak bernama di graph (usulan Lapis S Bagian 7, sudah berlabel proyek sejak dokumen itu ditulis) | Perubahan dokumen graph resmi = aturan bisnis; manfaatnya dokumenter selama fase dokumen. Nilai ulang saat Fase 3 merancang F3-S4. |
| PK-4 | *(berdiri, bukan temuan baru)* Keputusan produksi keterbatasan TheFake L1/L2 dan pemisahan model verifier–executor (G-02, untuk Fase 3) | Sudah tercatat menunggu user dari pekerjaan sebelumnya; audit ini tidak mengubah statusnya. |

## Perbaikan yang diterapkan (dengan bukti verifikasi)

Suite akhir sesudah semua perbaikan: lint **LULUS — 0 error,
0 peringatan** · visual_qc **PASS 92/92, skor 100,0** · `--golden`
**10/10 slide diff 0,0%, 0 regresi** · `--dir` normal 92/92 tanpa
peringatan, `--dir` yatim mengeluarkan PERINGATAN · planner berjalan
dan mengonfirmasi 10 slide · `node --check` 4/4 · `py_compile` 3/3 ·
`agents.json` valid (11 agen) · `graph.yaml` parse + hitungan cocok ·
uji negatif lint: berkas hilang & JSON rusak → pesan bersih, exit 1.

Daftar perbaikan: S-01 (status `ready` dihapus) · S-03 (catatan
kejujuran Lapis S Bagian 6) · S-04 (checklist QA tahan-angka) · S-05
(odiff-bin resmi di tools/ + path bawaan dipindah) · S-06 (adendum
backlog) · R-01 (notes agents.json 11 agen) · R-02 (R&D "10 agen
lain") · R-03 (cakupan alat audit R&D +lint +planner) · R-04 (dimensi
ekspor TheFake diselaraskan) · R-05 (README 4 titik) · R-06
(SUPABASE_ANON_KEY di .env.example) · R-07 (pesan error lint bersih) ·
R-08 (peringatan --dir + kondisi disederhanakan) · R-09 (console.error
render.js) · R-12 (rujukan aset di CATATAN TheFake) · metadata qc_notes
tiga kunci di agents.json (bagian dari S-02 yang berada dalam
wewenang).

## Tinjau Nilai Perbaikan (sebelum → sesudah → vonis)

| Perbaikan | Bukti sebelum | Bukti sesudah | Vonis |
|---|---|---|---|
| S-01 status `ready` | grep: 1 sebutan status di luar enum | grep `\bready\b` di agents/*.md: 0 (dikonfirmasi Goldfish) | **Positif** |
| S-05 path odiff | `default_odiff_bin()` → `tools/spike-odiff/...` | → `tools/node_modules/...`; golden tetap 0,0% ×10 slide, regresi 0 | **Positif terukur** |
| R-07 error lint | traceback ±20 baris, exit 1 | 1 baris "ERROR: tidak bisa membaca script …", exit 1 (semantik sama) | **Positif terukur** |
| R-08 peringatan --dir | run yatim: cek data terlewat tanpa catatan apa pun | run yatim: PERINGATAN tercetak; run normal tetap 92/92 | **Positif terukur** |
| S-04 checklist QA | 3 spesifik basi (6 slide/7 agen/9 langkah) | grep ketiganya: 0; wording tahan-angka | **Positif** |
| R-01/R-02/R-03/R-04/R-05 (konsistensi dokumen) | 8 titik bunyi basi terhitung | grep semua pola basi: 0; agents.json parse valid | **Positif** |
| R-06 .env.example | ANON_KEY: checklist 1, env 0 | keduanya 1 | **Positif** |
| S-06 adendum backlog | Ide 2 terbaca TERTUNDA; angka 56/56 tanpa konteks tanggal | adendum mencatat DITERAPKAN + angka kini 92/92 + rentang tersusul | **Positif** |
| S-03 catatan Lapis S | klaim "sudah berjalan" tanpa kualifikasi | catatan bertanggal: log kosong, amplop belum pernah berjalan | **Positif** (kejujuran terdokumentasi) |
| R-12 rujukan aset | 0 rujukan ke output/compare & thefake_assets | tercatat di CATATAN TheFake | **Positif** (kecil) |
| R-09 console.error render.js | `.catch(() => {})` — diam total | jejak error ada; `node --check` OK | **Belum terbukti di runtime** — dipertahankan karena menghilangkan kegagalan diam secara konstruksi; renderer memang belum pernah dijalankan end-to-end di mesin ini, jadi nilainya baru terbukti pada uji Fase 3. Tidak dibatalkan: membatalkan berarti memulihkan kegagalan diam. |

Tidak ada perbaikan yang dibatalkan: semua yang terukur menunjukkan
nilai positif; satu-satunya yang belum teruji runtime (R-09) ditandai
terbuka di atas sesuai aturan tinjau nilai.

## Tinjau Kesesuaian Skill (termasuk pilihan dari user)

| Skill | Vonis kesesuaian |
|---|---|
| egm-drift-report | **Cocok** — bidangnya persis drift dokumen vs kenyataan; mayoritas temuan L1/L2/L6 lahir darinya. |
| egm-review | **Cocok** — dipakai sebagaimana peruntukannya: validasi konteks segar atas daftar temuan, dijalankan sebagai subagen Goldfish terpisah (14/14 lolos). Protokol interaktif penuhnya tidak dijalankan verbatim karena konteksnya subagen terdelegasi; fungsi intinya (peninjau tanpa asumsi pembuat) terpenuhi. |
| silent-failure-hunter | **Cocok** — bidangnya error tertelan; menghasilkan R-07/R-08/R-09 dan penilaian sehat atas pola catch lain. Persona-nya berbingkai PR-review; diterapkan pada audit repo tanpa mengubah substansi metodenya. |
| code-simplification | **Cocok** untuk L3 — dan hasil jujurnya adalah *sedikit* perubahan: kode sudah cukup bersih. Tidak memaksakan refactor adalah penerapan skill yang benar, bukan kekurangan. |
| peer-review + scientific-critical-thinking | **Cocok sebagian** — berguna sebagai disiplin gradasi dan standar bukti, bukan alat audit khusus. Tidak ada temuan yang kuatribusikan kepadanya selain standar penilaian. |
| unslop | **Cocok hanya untuk L4** (sesuai koreksi user 23:12). Di L4 pun nilai penuhnya butuh tampilan ter-render; dari sumber hanya tanda yang terdeteksi kode yang bisa dinilai — sisanya antrean QA (R-16). Tidak dipakai di lapisan lain. |
| egm-lite | **Kurang cocok secara harfiah** — mesin status interaktifnya (checklist/exec/goldfish dengan jeda menunggu perintah) dirancang untuk sesi langsung bersama user, bukan subagen terdelegasi yang brief-nya sudah memberi wewenang eksekusi. Yang dipakai hanya disiplin iterasinya (perubahan kecil berurutan + verifikasi tiap langkah), dan pemakaian terbatas ini dinyatakan terbuka di sini. Pengganti yang lebih pas untuk konteks subagen belum ada di rak — kandidat untuk mekanisme permintaan skill bila pola tugas seperti ini berulang. |

## Sisa risiko

1. PK-1 & PK-2 menunggu keputusan user; selama belum diputuskan,
   pembaca anchor A7/schema dan dokumen Social Officer masih bisa
   membaca bunyi lama — mitigasinya: dokumen operasional
   (quality-gate.md, orchestrator.md) sudah benar.
2. Renderer microservice tetap belum pernah dijalankan end-to-end di
   mesin ini (batas jujur sejak Fase 1) — R-09 dan seluruh penilaian
   renderer bersifat statis + `node --check`.
3. Putaran belajar Lapis S belum pernah berjalan lewat amplop
   (KOMUNIKASI_LOG kosong) — risiko utamanya adalah klaim berlebih di
   dokumen lain yang mengutipnya; catatan audit S-03 adalah
   mitigasinya sampai siklus produksi pertama.
4. Penilaian L4 bersifat sumber-kode; vonis tampilan final menunggu
   lintasan Mode Pengguna QA pada Space ter-render.
