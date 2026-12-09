# AUDIT PENUH FASE 1 — WA Content Factory

**Tanggal:** 1 Desember 2026 (saat user tennis; audit baca-saja + perbaikan dokumen aman)
**Cakupan:** README.md, agents/*.md + agents.json, contracts/script-schema.json,
supabase/schema.sql, .env.example, renderer/ (server.js, render.js, template.js,
templates/wa-slide.html, README, package.json), tools/dry_render.py,
tools/visual_qc.py, samples/KAS-001/script.json, docs/FASE2_CHECKLIST.md.
Space Mission Control hanya diperiksa konsistensi angka simulasinya terhadap
dokumen agen (sumber Space tidak ada di repo; tidak diedit).

**Total temuan: 42** — Kritis 1 · Tinggi 15 · Sedang 17 · Rendah 9.
Distribusi: A. Logika cerita 10 · B. Loop sistem 16 · C. Efisiensi 4 ·
D. Konsistensi internal 12.

---

## Ringkasan Eksekutif — Pendapat Jujur

**Sistem ini sehat di atas kertas, rapuh di sambungan-sambungannya.**

Yang kuat: kontrak Script JSON termasuk ketat untuk ukuran Fase 1 (if/then
per tipe pesan, if/then `first_contact_reason`), aturan cerita sadar-detail
(riwayat percakapan, kuota typo, kontras suara, daftar hitam sinetron), QC
dua lapis (teks lalu visual) dengan cek keras yang masuk akal, dan contoh
KAS-001 yang — setelah diaudit baris per baris — ternyata termasuk rapi:
tepat 2 typo terkoreksi, 2 `reply_to` valid, baterai dan jam konsisten,
twist gaya ketik di slide 6 disiapkan sejak slide 1. Cacat cerita yang
ditemukan bersifat halus (centang yang tidak monoton), bukan kasar.

Yang rapuh — dan ini pola utamanya: **banyak aturan hanya hidup sebagai
teks prompt untuk LLM, sementara sambungan antar-komponen tidak
terverifikasi secara deterministik.** Tiga contoh paling berbahaya:

1. Ada **dua jalur render yang saling bertentangan** di dokumen yang
   sama (B-01, Kritis): agen Renderer diperintah memanggil microservice
   Node, tetapi kebijakan mesin render menetapkan TheFake (otomasi
   browser, tanpa integrasi apa pun di repo) sebagai mesin utama.
2. **Microservice Node tidak merender `conversation_history` sama
   sekali** (B-02) — outputnya pasti gagal cek keras visual #10 untuk
   semua cerita `established`. Hanya renderer PIL dry-run yang mendukung
   fitur yang justru menjadi aturan realism paling baru.
3. **Dua field kontrak tidak nyambung antara schema dan kedua renderer**
   (D-01 `duration_seconds` vs `duration`; D-02 `date_label` vs
   `content`) — KAS-001 hanya selamat karena membawa kedua versi field
   sekaligus. Script masa depan yang patuh schema akan dirender salah
   secara diam-diam.

Pola kedua: **Quality Gate bisa di-game** karena skor komponen tidak
punya lantai dan tidak punya rubrik jangkar (B-04) — cerita dengan
logika HP berantakan bisa lolos tertolong retensi. Pola ketiga:
**beberapa penegakan kunci tidak ada pemiliknya** — rasio portofolio
70/20/10 tidak dihitung siapa pun (B-10), Part 2 tidak dijamin
diproduksi siapa pun (B-06), cerita `failed_dlq` tidak bisa dihidupkan
siapa pun (B-08), dan publikasi tidak idempoten (B-11).

**Kesimpulan:** layak lanjut ke Fase 2 (kredensial) sekarang. Sebelum
Fase 3 integrasi live, item "Perlu Keputusan" berkategori Kritis/Tinggi
— terutama B-01, B-02, B-11, B-12, D-01, D-02 — harus diputuskan, karena
semuanya menyentuh kode/SQL/kontrak. Jangan nyalakan autopilot sebelum
itu. Perbaikan level dokumen sudah diterapkan langsung dalam audit ini
untuk 18 temuan (lihat bagian "Sudah Diterapkan") — dua di antaranya
(A-05, B-13) tuntas di level aturan agen tetapi penegakan penuhnya
tetap menunggu keputusan kontrak/kode.

**Catatan Space (informatif, bukan temuan):** angka simulasi Mission
Control konsisten dengan dokumen agen — putaran 1 QC 58 REJECTED, hasil
revisi 91 APPROVED, dan sub-skor 88/92/93 memang menghasilkan
0,35×88 + 0,25×92 + 0,40×93 = 91,0 persis dengan rumus Quality Gate;
ambang ≥ 85 dan batas revisi 2x juga sesuai.

---

## A. Cacat Logika Cerita

### [A-01] Centang tidak monoton: pesan `delivered` padahal sudah dibalas — Tinggi
- **Bukti:** `samples/KAS-001/script.json` — m29 (`me`, 23:40) berstatus
  `read_status: "delivered"`, tetapi `them` membalas di m30 (23:43) dan
  m31 (23:44); m32 (`me`, 23:45) juga `delivered` padahal dibalas m33
  (23:47) dan m34 (23:48). `device_config.contact_status = "online"`
  memperparah: lawan sedang online dan membalas, tetapi centang protagonis
  tetap abu. Aturan lama hanya berbunyi "perubahan `read_status` yang
  masuk akal" (`agents/chat-writer.md`) tanpa hukum monoton.
- **Dampak:** penonton WA jeli membaca ini sebagai screenshot rekayasa:
  di WA asli, membuka chat untuk membalas mengubah semua centang
  sebelumnya menjadi biru; centang biru tidak pernah "mundur" jadi abu
  di tengah percakapan yang sama.
- **Rekomendasi:** aturan monoton eksplisit di Writer + cek di QC.
  **Sudah diterapkan** (dokumen + KAS-001 diperbaiki, lihat bawah).

### [A-02] Aturan jam melarang persis hal yang wajib terjadi: lewat tengah malam — Tinggi
- **Bukti:** niche `mistis_pov` didefinisikan "pukul 23.00–03.00 WIB"
  (`README.md`), tetapi `agents/chat-writer.md` dan
  `agents/quality-gate.md` hanya berkata jam "tidak boleh mundur" dan
  timestamp "urut" — tanpa satu kata pun tentang bungkus 23:58 → 00:03.
  Schema `contracts/script-schema.json` ($defs/time_hhmm) juga hanya
  memvalidasi format HH:MM.
- **Dampak:** cerita yang menyeberang 00:00 akan dinilai "mundur" oleh
  QC (atau Writer menghindarinya dengan memadatkan semua adegan sebelum
  tengah malam — tidak realistis untuk niche yang justru hidup di
  00:00–03:00).
- **Rekomendasi:** aturan bungkus tengah malam + `date_divider` tanggal
  baru di titik penyeberangan. **Sudah diterapkan** (dokumen).

### [A-03] Pola terlalu mekanis: baterai −1% tepat, status bar +1 tepat, jeda ±1 menit — Sedang
- **Bukti:** KAS-001 — baterai 42→41→40→39→38→37 (tepat −1 per slide,
  6 slide berurutan); `status_bar.time` selalu tepat bubble terakhir
  +1 menit (23:05→23:06, 23:15→23:16, 23:22→23:23, 23:31→23:32,
  23:40→23:41, 23:49→23:50); jeda antar-bubble beda pengirim hampir
  selalu tepat 1 menit. Aturan lama justru mendorong keteraturan ini
  ("sama atau 1–2 menit lebih maju", "turun perlahan").
- **Dampak:** keteraturan sempurna adalah sidik jari generator; penonton
  yang membandingkan antar-slide (perilaku umum di konten seperti ini)
  bisa menangkap polanya.
- **Rekomendasi:** aturan variasi wajar (baterai 0–2%/slide, status
  +0 s.d. +2 menit, jeda campuran) + cek anti-pola-mekanis di QC.
  **Sudah diterapkan** (dokumen).

### [A-04] Anomali foto bukti bisa dijelaskan sebagai pantulan pemotret sendiri — Sedang
- **Bukti:** KAS-001 m15 — Dito mengklaim memotret pantry kosong
  sebelum pulang; twist-nya adalah ujung sepatu + bayangan separuh
  badan di pantulan kaca pintu. Tetapi pemotret berdiri tepat di depan
  kaca itu: pantulan sepatu/badan di kaca adalah persis apa yang
  dihasilkan pemotret sendiri. `agents/visual-evidence.md` mengatur
  kesamaran anomali, tetapi tidak mengatur posisi anomali terhadap
  posisi kamera.
- **Dampak:** komentar "itu kan pantulan yang moto sendiri" adalah
  bantahan paling mudah dan paling mungkin viral — meruntuhkan Detail
  Detektif yang menjadi mesin retensi niche ini.
- **Rekomendasi:** uji pantulan pemotret: anomali wajib berada di
  posisi yang mustahil dihasilkan pemotret (di dalam ruangan terkunci,
  di balik kaca dari sisi dalam). **Sudah diterapkan** (dokumen
  visual-evidence).

### [A-05] Makna `content` pada pesan `deleted` ambigu — dan renderer PIL menampilkannya — Tinggi
- **Bukti:** schema tidak mendefinisikan `content` untuk `deleted`
  (hanya mewajibkan `sender` + `timestamp`). `tools/dry_render.py`
  (fungsi `bubble_layout`/`draw_bubble` cabang `deleted`) membungkus
  dan MENGGAMBAR `content` sebagai teks bubble miring; renderer Node
  (`template.js`) mengabaikan `content` dan menulis teks standar.
  KAS-001 m28 selamat hanya karena `content`-nya kebetulan berisi
  "Pesan ini telah dihapus".
- **Dampak:** Writer masa depan yang wajar menafsirkan `content` =
  isi asli pesan yang dihapus akan membuat renderer PIL menampilkan
  isi pesan "yang telah dihapus" secara terang — ilusi rusak total,
  dan perilakunya berbeda antar-renderer.
- **Rekomendasi:** (dokumen) `content` pesan `deleted` wajib teks
  standar/kosong — **sudah diterapkan** di Writer + QC. (kontrak)
  tegaskan di schema bahwa `content` pada `deleted` diabaikan /
  dilarang berisi isi asli — **Perlu Keputusan** (mengubah kontrak).

### [A-06] Klaim isi voice note tidak diuji terhadap durasinya — Sedang
- **Bukti:** tidak ada aturan di `agents/chat-writer.md` /
  `agents/quality-gate.md` yang menghubungkan `duration_seconds`
  dengan isi yang diklaim dialog. KAS-001 m27: VN 7 detik menjadi
  poros twist ("vn itu bukan suara kamu") tanpa ada definisi apa yang
  terucap dalam 7 detik itu.
- **Dampak:** twist VN mudah menjadi tidak masuk akal (klaim kalimat
  panjang dari VN 3 detik, dsb.) dan QC tidak punya dasar menolaknya.
- **Rekomendasi:** patokan ±2–3 kata/detik sebagai cek kewajaran.
  **Sudah diterapkan** (dokumen Writer).

### [A-07] Hook slide 1 KAS-001 mengklaim fakta yang tidak diucapkan di episodenya — Rendah
- **Bukti:** overlay slide 1: "satpam bilang udah pulang jam 9 tapi
  jam 11 masih ngechat". Di slide 1, Dito hanya berkata "gua udah
  pulang ya" (23:02) tanpa jam; "jam 9" adalah jam mengunci lantai 3
  (riwayat h4) dan klaim tokoh slide 6 (m33). `caption_sosmed`
  mengulang pola yang sama.
- **Dampak:** kecil tetapi nyata — penonton yang membaca ulang (target
  perilaku niche ini) menemukan hook-nya melebih-lebihkan fakta.
- **Rekomendasi:** cek akurasi hook di QC Retensi. **Sudah diterapkan**
  (dokumen quality-gate). Teks hook KAS-001 sendiri tidak diubah
  (masih dalam batas pembingkaian ulang; dicatat saja).

### [A-08] Panggilan "bay" tanpa definisi relasi antar-karakter — Rendah
- **Bukti:** KAS-001 m1/m7/m24: Dito memanggil protagonis "bay"
  (panggilan sayang) — tetapi format brief di `agents/research-brief.md`
  hanya punya `name_hint` + `voice_style` per karakter, tanpa field
  relasi; tidak ada dokumen yang menetapkan hubungan kedua tokoh ini
  (rekan kerja? pasangan?).
- **Dampak:** penonton membaca relasi yang berbeda dari maksud cerita;
  inkonsistensi relasi antar-Part mudah terjadi karena tidak pernah
  ditulis di mana pun.
- **Rekomendasi:** **Perlu Keputusan** — tambah field `relationship`
  pada format brief (perubahan format dokumen brief, bukan schema
  script) + aturan Writer bahwa panggilan sayang harus konsisten
  dengan relasi itu. Biaya: kecil. Manfaat: konsistensi lintas Part.

### [A-09] `read_status` pada `missed_call` tidak bermakna — Rendah
- **Bukti:** KAS-001 m23 (`missed_call`, sender `me`) membawa
  `read_status: "delivered"` — centang tidak berlaku untuk entri
  panggilan; schema mengizinkannya di semua tipe pesan dan tidak ada
  dokumen yang melarangnya.
- **Dampak:** data menyesatkan untuk renderer/QC di masa depan.
- **Rekomendasi:** hapus dari contoh. **Sudah diterapkan** (KAS-001:
  field dihapus dari m23). Larangan formal di schema = Perlu Keputusan
  (lihat D-01/D-02, satu paket pengetatan kontrak).

### [A-10] Wallpaper doodle berganti pola antar-slide pada renderer PIL — Sedang
- **Bukti:** `tools/dry_render.py` `render_slide()`:
  `paint_wallpaper(img, seed=slide["slide_number"] * 17 + 5)` — seed
  berbeda per slide menghasilkan susunan doodle berbeda per slide.
  Renderer Node memakai pola yang sama untuk semua slide.
- **Dampak:** dalam satu chat yang sama, wallpaper WA asli tidak
  pernah berubah antar-screenshot; penonton yang membandingkan slide
  bisa melihat pola latarnya berbeda. (Dry-run saja, tetapi output
  inilah yang selama ini ditunjukkan sebagai contoh.)
- **Rekomendasi:** **Perlu Keputusan** (kode): kunci seed wallpaper
  per cerita (mis. dari `story_id`), bukan per slide.

---

## B. Cacat Loop Sistem

### [B-01] Dua jalur render yang saling bertentangan di dokumen yang sama — KRITIS
- **Bukti:** `agents/renderer-archivist.md` bagian Peran + Larangan
  Keras: "Kamu memanggil Microservice Renderer … endpoint
  `POST /render-carousel`". Bagian Kebijakan Mesin Render di file yang
  sama: "**TheFake — mesin render UTAMA** … Dijalankan via otomasi
  browser per slide". `agents/agents.json` mendaftarkan renderer
  sebagai "Node.js 20 + Playwright Chromium + Sharp (endpoint
  POST /render-carousel)". Tidak ada satu pun berkas di repo yang
  mengintegrasikan TheFake ke pipeline (tidak ada tool, skrip, atau
  prosedur pemanggilan dari Orchestrator selain catatan prosedural).
- **Dampak:** pada Fase 3, implementer (manusia/agen) harus menebak
  jalur mana yang dibangun; dua-duanya tidak bisa benar sekaligus.
  Ini juga mengaburkan arti `RENDER_FAILED`, validasi, dan arsip —
  semuanya ditulis untuk microservice.
- **Rekomendasi:** **Perlu Keputusan.** Opsi: (1) TheFake tetap utama
  → tulis prosedur integrasinya sebagai tool resmi dan turunkan
  microservice menjadi cadangan setara renderer internal; (2)
  microservice menjadi utama → kebijakan TheFake diturunkan menjadi
  jalur manual/kalibrasi. Biaya opsi 1: pekerjaan integrasi otomasi
  browser (rapuh, tanpa API). Manfaat opsi 2: satu jalur terkendali
  penuh, tetapi kualitas tipografi yang membuat user memilih TheFake
  harus dikejar di template internal.

### [B-02] Microservice Node tidak merender `conversation_history` — pasti gagal cek keras visual #10 — Tinggi
- **Bukti:** `grep conversation_history renderer/` = nol hasil;
  `renderer/src/template.js` `buildSlideHtml()` hanya merender
  `slide.messages` dan membangun indeks `byId` hanya dari slides
  (jadi `reply_to` yang menarget pesan riwayat pun tidak akan
  ditemukan). Sebaliknya `tools/dry_render.py` merender riwayat di
  slide 1 secara eksplisit. Cek keras #10 di
  `agents/visual-authenticity-qc.md` mewajibkan ekor riwayat +
  pemisah ganda pada slide 1 cerita `established`.
- **Dampak:** 100% output microservice untuk cerita `established`
  (default sistem) akan VISUAL_FAIL → render ulang 2x (hasil identik)
  → `failed_dlq`. Loop ini membakar retry untuk cacat yang tidak akan
  pernah sembuh dengan render ulang.
- **Rekomendasi:** **Perlu Keputusan** (kode): port logika riwayat
  dari dry_render.py ke template.js (termasuk fallback 2/1 bubble +
  divider ganda), atau putuskan microservice tidak dipakai untuk
  cerita `established` sampai port selesai. Terkait erat B-01/B-16.

### [B-03] Tidak ada validasi JSON Schema yang deterministik di seluruh pipeline — Tinggi
- **Bukti:** `renderer/src/server.js` hanya memeriksa
  `Array.isArray(script.slides) && length > 0`. Tidak ada pemanggilan
  `contracts/script-schema.json` di renderer, tools, maupun dokumen
  agen sebagai langkah terprogram — Quality Gate (LLM) adalah
  satu-satunya "validator". Lebih buruk, `template.js` menutupi
  kekurangan data dengan default diam-diam: jam status bar default
  `'23:15'`, baterai default `50`, label divider default `'Hari ini'`.
- **Dampak:** script cacat lolos sampai render dan menghasilkan
  screenshot dengan jam/baterai karangan default — persis jenis
  ketidakjujuran data yang sistem ini dirancang untuk mencegah.
- **Rekomendasi:** **Perlu Keputusan** (kode): validator schema
  (mis. Ajv di renderer + skrip CLI yang sama untuk pra-QC) sebagai
  gerbang sebelum Quality Gate; hapus default diam-diam untuk field
  wajib. Biaya: kecil–sedang. Manfaat: kegagalan murah dan dini
  (lihat C-02).

### [B-04] Quality Gate bisa di-game: tanpa lantai komponen, tanpa rubrik jangkar — Tinggi
- **Bukti:** `agents/quality-gate.md` mendefinisikan bobot 35/25/40
  dan rumus, tetapi tidak mendefinisikan apa yang membedakan sub-skor
  70 dari 90 pada komponen mana pun, dan tidak ada skor minimum per
  komponen. Aritmetika: bahasa 100 + teknis 50 + retensi 100 =
  87,5 ≥ 85 → APPROVED dengan logika HP setengah rusak.
- **Dampak:** gerbang kualitas utama sistem dapat dilompati oleh
  cerita yang kuat di satu sisi dan rusak di sisi lain; skor antar-run
  juga tidak terkalibrasi (LLM menilai tanpa jangkar).
- **Rekomendasi:** lantai per komponen < 70 = REJECTED — **sudah
  diterapkan** (dokumen). Rubrik jangkar per komponen (deskripsi
  50/70/85/95) masih **Rekomendasi** untuk ditulis pada revisi prompt
  berikutnya.

### [B-05] Satuan `max_posts_per_day` bertabrakan dengan budget cerita/hari — Tinggi
- **Bukti:** `agents/orchestrator.md`: budget "maksimal 2 cerita/hari".
  `agents/social-media-officer.md` aturan 1: patuhi
  `system_config.max_posts_per_day` (default 2) dan "Hitung dari
  `publish_logs` hari berjalan" — padahal satu cerita menghasilkan
  DUA baris `publish_logs` (IG + TikTok), dan satu cerita dua Part
  menghasilkan empat. Dengan hitungan baris, kuota 2/hari habis oleh
  satu cerita satu Part.
- **Dampak:** antrean publikasi akan macet atau — bila implementer
  menafsir sebaliknya — melanggar cap yang dimaksud user. Produksi
  2 cerita/hari dan publikasi tidak akan pernah sinkron.
- **Rekomendasi:** **Perlu Keputusan.** Opsi: (1) definisikan cap
  dalam satuan cerita-terbit per hari (hitung baris DISTINCT
  story_uuid per hari); (2) naikkan default `max_posts_per_day`
  menjadi 8 dengan makna baris platform (2 cerita × 2 Part × 2
  platform). Opsi 1 lebih setia pada maksud budget; opsi 2 lebih
  sederhana di SQL yang ada.

### [B-06] Part 2 tidak dijamin diproduksi siapa pun — Tinggi
- **Bukti:** `agents/research-brief.md` mewajibkan `parts_plan`
  minimal 2 Part, dan overlay KAS-001 menjanjikan "part 2 besok" —
  tetapi tidak ada dokumen yang memerintahkan pembuatan baris Part 2
  pada run berikutnya; pipeline 06:00 selalu mulai dari Research
  Brief (premis baru). `stories` memang punya UNIQUE(story_code,
  part_number), tetapi tidak ada yang mengisinya untuk Part 2.
- **Dampak:** cliffhanger menggantung = janji palsu ke penonton;
  merusak kepercayaan seri yang justru menjadi strategi retensi.
- **Rekomendasi:** aturan antrean Part lanjutan di Orchestrator
  (Part berikutnya diproduksi sebelum premis baru, dihitung lebih
  dulu dari budget). **Sudah diterapkan** (dokumen).

### [B-07] Transisi status hilang di tengah alur — Sedang
- **Bukti:** alur di `agents/orchestrator.md`:
  `… → rendered → pending_human (kalibrasi) atau scheduled → published`.
  Tidak ada status untuk "pending_human yang SUDAH di-approve"
  (Social Officer menyebutnya hanya dengan frasa "yang sudah
  di-approve"); kata `ready` muncul sekali di orchestrator ("berstatus
  siap tayang (`scheduled` / `ready`)") tanpa definisi; `VISUAL_PASS`
  tidak punya status sendiri (cerita `rendered` yang belum lolos
  visual dan yang sudah lolos tidak bisa dibedakan dari `status`).
- **Dampak:** implementasi Fase 3 akan mengarang transisi sendiri;
  antrean Social Officer berisiko mengambil cerita yang belum
  di-approve / belum VISUAL_PASS.
- **Rekomendasi:** **Perlu Keputusan** (model status + SQL): tambah
  status eksplisit, mis. `awaiting_visual` / `approved`, dan CHECK
  constraint untuk enum status (lihat D-05).

### [B-08] `failed_dlq` adalah jalan buntu tanpa prosedur reaktivasi — Sedang
- **Bukti:** `failed_dlq` disebut di orchestrator, chat-writer,
  quality-gate, visual-authenticity-qc, agents.json — selalu sebagai
  titik akhir; tidak satu pun mendefinisikan siapa/bagaimana cerita
  keluar dari sana, atau apa yang terjadi pada `retry_count`-nya.
- **Dampak:** cerita bagus yang gagal karena sebab sesaat (API down,
  render flake) terkubur permanen; atau sebaliknya, implementer
  mengarang jalan keluar yang tidak terkendali.
- **Rekomendasi:** prosedur reaktivasi manual manusia saja.
  **Sudah diterapkan** (dokumen orchestrator).

### [B-09] Anomaly pause: "0 views" semula tanpa definisi jendela & satuan — Sedang
- **Bukti:** `agents/orchestrator.md`: "3 unggahan berturut-turut
  mencatat 0 views"; `agents/growth-analyst.md` semula hanya "unggahan
  dengan 0 views" tanpa menyebut metrik/jendela mana — padahal
  satu-satunya metrik views yang disimpan adalah `metrics_24h` /
  `metrics_72h`, dan unggahan berumur 1 jam hampir selalu 0 views.
- **Dampak:** tanpa definisi, anomaly pause bisa terpicu oleh unggahan
  yang memang belum sempat ditonton (false pause mematikan autopilot)
  atau tidak pernah terpicu karena menunggu metrik 24h.
- **Rekomendasi:** definisi tegas (views=0 pada metrics_24h jatuh
  tempo, per baris publish_logs/platform). **Sudah diterapkan**
  (dokumen growth-analyst). Konsekuensi yang diterima: deteksi
  anomaly paling cepat ±24 jam setelah unggahan ketiga — bila ingin
  lebih cepat, perlu metrik dini terpisah (Rekomendasi, bukan
  diterapkan).

### [B-10] Rasio portofolio 70/20/10 tidak ditegakkan oleh siapa pun — Sedang
- **Bukti:** `agents/research-brief.md` mewajibkan kategori "mengikuti
  rasio ini dalam skala harian/mingguan", tetapi agen itu hanya
  diperintah membaca `topic_summary` 30 hari (untuk anti-duplikat) —
  tidak ada perintah menghitung distribusi `category` aktual, dan
  tidak ada agen lain yang menghitungnya. Dengan 2 cerita/hari, rasio
  harian secara matematis mustahil (2 cerita tidak bisa dibagi
  70/20/10).
- **Dampak:** portofolio akan melayang ke kategori termudah ditulis
  (kemungkinan besar explore 100%) sambil dokumen mengklaim 70/20/10.
- **Rekomendasi:** aturan hitung distribusi 7 hari/14 cerita dan
  pilih kategori paling di bawah target. **Sudah diterapkan**
  (dokumen research-brief).

### [B-11] Publikasi tidak idempoten dan tanpa penguncian status — risiko posting ganda — Tinggi
- **Bukti:** `supabase/schema.sql` `publish_logs` tidak punya UNIQUE
  (story_uuid, platform); tidak ada status transisional (mis.
  `publishing`) di alur status; Social Officer dipanggil tiap 3 jam
  DAN bisa dipicu manual dari Mission Control. Bila unggahan API
  berhasil tetapi penulisan log / pembaruan status gagal, run
  berikutnya akan mengunggah cerita yang sama lagi.
- **Dampak:** posting ganda di akun publik — cacat yang terlihat
  langsung oleh audiens dan sulit ditarik.
- **Rekomendasi:** **Perlu Keputusan** (SQL/kode): UNIQUE
  (story_uuid, platform) di publish_logs + transisi status klaim
  (set `publishing` sebelum memanggil API, `published` sesudah log
  tersimpan) + aturan rekonsiliasi bila post_id ada tetapi status
  menggantung. Biaya: kecil. Manfaat: menutup risiko publik paling
  memalukan dari sistem ini.

### [B-12] RLS aktif tanpa policy apa pun → Space live tidak bisa membaca data — Tinggi
- **Bukti:** `supabase/schema.sql`: kelima tabel `ENABLE ROW LEVEL
  SECURITY` tanpa satu pun `CREATE POLICY`; komentar schema sendiri
  berkata "Mission Control Space berlangganan perubahan" via Realtime
  untuk stories/system_config/agent_run_logs. Dengan RLS tanpa policy,
  peran anon/authenticated menerima NOL baris dari PostgREST maupun
  Realtime — Realtime menghormati RLS. `docs/FASE2_CHECKLIST.md`
  juga tidak meminta `SUPABASE_ANON_KEY`.
- **Dampak:** mode Live Mission Control yang direncanakan Fase 3
  akan menampilkan dashboard kosong sampai jalur baca diputuskan;
  risiko jalan pintas berbahaya (menaruh service_role di frontend)
  justru muncul dari kebuntuan ini.
- **Rekomendasi:** **Perlu Keputusan.** Opsi: (1) Space membaca lewat
  backend API saja (service_role tetap di server; Realtime diganti
  polling/SSE backend) — paling aman, sesuai README Keamanan;
  (2) tambah policy SELECT khusus peran `authenticated` + Supabase
  Auth untuk admin, dan masukkan `SUPABASE_ANON_KEY` ke checklist
  Fase 2. Jangan pernah opsi service_role di browser.

### [B-13] Foto bukti yang hilang diganti placeholder — dan tetap dinyatakan RENDER_OK — Tinggi
- **Bukti:** `renderer/src/render.js` `prepareEvidence()`: bila
  `images[image_id]` tidak ada/gagal dibaca, renderer membuat
  `makePlaceholderEvidenceBuffer()` (gambar SVG berlabel teks
  "FOTO BUKTI · {image_id}") dan render berlanjut; circuit breaker
  hanya memeriksa jumlah file dan ukuran > 50 KB, yang akan lolos
  oleh placeholder. Hasil hanya *melaporkan* `evidence_placeholders`
  di respons — tidak menggagalkan apa pun.
- **Dampak:** cerita bisa terbit dengan "foto bukti" berupa gambar
  placeholder berlabel — cacat fatal yang lolos semua gerbang
  terprogram dan hanya tertangkap bila Visual QC vision jeli.
- **Rekomendasi:** aturan agen: `evidence_placeholders` tidak kosong
  = RENDER_FAILED di luar dry-run — **sudah diterapkan** (dokumen
  renderer-archivist). Penegakan di kode (render.js menggagalkan
  render) = **Perlu Keputusan** (kode).

### [B-14] `stories.qc_notes` ditulis dua agen tanpa protokol gabung — Sedang
- **Bukti:** `agents/agents.json`: Quality Gate menulis
  "qc_notes + revision_notes → stories.qc_notes"; Visual Authenticity
  QC menulis "verdict + visual_score + daftar cacat → stories.qc_notes".
  `agents/quality-gate.md` berkata hasil sub-gate dicatat "bersama
  skor teks" — tanpa struktur kunci yang disepakati (mis.
  `{text: {...}, visual: {...}}`).
- **Dampak:** penulisan kedua dapat menimpa yang pertama; Mission
  Control kehilangan salah satu dari dua skor yang wajib ditampilkan
  bersama.
- **Rekomendasi:** **Perlu Keputusan** (konvensi data ringan):
  tetapkan struktur `qc_notes = { "text_qc": {...}, "visual_qc": {...} }`
  dengan aturan merge (masing-masing agen hanya menulis kuncinya).

### [B-15] Jumlah bubble foto tidak pernah dicek terhadap budget gambar — Sedang
- **Bukti:** budget 2 gambar/cerita ditegakkan (di atas kertas) oleh
  Orchestrator/Visual Evidence, tetapi schema tidak membatasi jumlah
  pesan `type: "image"` per script dan Quality Gate semula tidak
  menghitungnya. Writer dapat menulis 4 bubble foto yang semuanya
  lolos QC teks, lalu Visual Evidence kehabisan budget di tengah.
- **Dampak:** kegagalan ditemukan di tahap termahal (setelah
  penulisan + QC penuh), bukan di gerbang teks yang murah.
- **Rekomendasi:** cek hitung bubble image di Quality Gate.
  **Sudah diterapkan** (dokumen quality-gate).

### [B-16] Render ulang untuk cacat deterministik membakar retry tanpa mengubah apa pun — Sedang
- **Bukti:** `agents/visual-authenticity-qc.md`: VISUAL_FAIL →
  render ulang maks 2 percobaan → DLQ. Untuk cacat deterministik
  (template tidak mendukung riwayat [B-02], overflow karena bubble
  terlalu banyak, field salah [D-02]), render ulang dengan input
  identik menghasilkan output identik — dua percobaan pasti gagal.
- **Dampak:** waktu dan biaya terbuang, dan cerita sehat ikut masuk
  DLQ karena cacat platform, bukan cacat cerita.
- **Rekomendasi:** **Rekomendasi** — klasifikasikan cacat visual
  menjadi "deterministik-platform" (langsung eskalasi perbaikan
  template, tanpa retry) vs "stokastik-render" (layak retry). Belum
  diterapkan; menunggu pola kegagalan nyata dari Fase 3.

---

## C. Efisiensi (tanpa mengurangi kualitas)

### [C-01] Dua renderer penuh yang divergen: PIL (dry_render.py) vs Node (template.js) — Tinggi
- **Bukti:** dua implementasi independen dari screenshot yang sama
  (748 baris Python vs 481 baris JS) dengan perilaku berbeda:
  riwayat hanya di PIL (B-02); auto-fit skala konten hanya di Node
  (`render.js autoFitMessages` mengecilkan sampai 0,55x — PIL justru
  *menggagalkan* slide yang overflow); ekor bubble: PIL hanya pada
  bubble pertama sekelompok pengirim, Node pada semua bubble; centang:
  PIL menggambar garis vektor, Node memakai glyph karakter `✓✓`
  (bertentangan dengan klaim "semua ikon SVG" di renderer/README.md
  dan dengan cek keras visual #8); wallpaper: PIL berganti per slide
  (A-10), Node tetap.
- **Dampak:** setiap perbaikan keaslian harus dikerjakan dua kali
  dan hasilnya tetap tidak identik; QC tidak bisa memastikan renderer
  mana yang dinilainya.
- **Rekomendasi:** **Perlu Keputusan** (menyatu dengan B-01): tetapkan
  SATU renderer kanonis; jadikan yang lain harness uji saja atau
  pensiunkan. Biaya: sedang (port fitur yang hilang). Manfaat:
  separuh permukaan cacat visual hilang permanen.

### [C-02] Cek-cek deterministik diserahkan ke LLM — mahal dan tidak konsisten — Tinggi
- **Bukti:** hal-hal yang bisa dihitung kode secara pasti — timestamp
  monoton (termasuk bungkus tengah malam), baterai tidak naik,
  hitungan typo tepat 1–2 + koreksi `*` di bubble berikutnya,
  `reply_to.target_id` benar-benar ada, jumlah bubble per slide 4–7,
  jumlah slide, jumlah bubble image ≤ 2, kata terlarang harfiah,
  status_bar vs bubble terakhir — semuanya saat ini adalah butir
  penilaian LLM di `agents/quality-gate.md` (model gemini-pro per
  agents.json), tanpa validator terprogram satu pun di repo
  (tools/ hanya berisi renderer + visual_qc yang memeriksa piksel,
  bukan script).
- **Dampak:** token terbuang untuk aritmetika yang LLM bisa salah
  hitung; hasil QC tidak reprodusibel antar-run untuk fakta yang
  seharusnya biner.
- **Rekomendasi:** **Perlu Keputusan** (kode): validator script
  terprogram pra-QC (satu skrip, dipakai juga oleh server renderer —
  lihat B-03); Quality Gate LLM hanya menilai yang memang butuh
  penilaian (bau AI, retensi, kewajaran). Ini pergeseran shift-left
  paling bernilai di sistem: cacat murah tertangkap dalam milidetik,
  sebelum penulisan ulang, pembuatan gambar, dan render.

### [C-03] Audit ulang penuh pada setiap revisi + konteks berulang antar-agen — Sedang
- **Bukti:** `agents/chat-writer.md` membatasi revisi hanya pada
  pesan yang disebut, tetapi `agents/quality-gate.md` tidak punya
  mode audit-delta — setiap putaran revisi menilai ulang seluruh
  script. Blok "Logging WAJIB" yang hampir identik (±15 baris)
  disalin di kedelapan prompt agen; Research Brief membaca ulang
  seluruh konteks growth_memory setiap run (wajar), tetapi tidak ada
  ringkasan berjalan untuk topic_summary selain daftar mentah 30 hari.
- **Dampak:** biaya token per cerita membengkak seiring jumlah
  revisi dan umur sistem, tanpa kenaikan kualitas yang sebanding.
- **Rekomendasi:** **Rekomendasi** — (1) QC putaran revisi menilai
  delta + regresi pada pesan tetangga saja; (2) ekstrak blok logging
  bersama menjadi satu berkas yang dirujuk semua prompt saat runtime
  agen dirakit di Fase 3. Belum diterapkan (menyentuh cara prompt
  dirakit, bukan isi aturan).

### [C-04] Prosedur TheFake semula menyiratkan pembangunan ulang chat per slide — Rendah
- **Bukti:** `agents/renderer-archivist.md` Prosedur TheFake poin 3
  memerintahkan ekspor per slide dengan mengatur scroll, tanpa
  menyatakan sesi chat-nya sama.
- **Dampak:** bila ditafsirkan sebagai bangun-ulang per slide:
  6–8x pekerjaan otomasi dan risiko inkonsistensi antar-slide.
- **Rekomendasi:** tegaskan satu sesi untuk semua slide.
  **Sudah diterapkan** (dokumen renderer-archivist poin 5 baru).

---

## D. Konsistensi Internal

### [D-01] Field durasi voice note punya tiga versi: `duration_seconds` vs `duration` — Tinggi
- **Bukti:** schema: `duration_seconds` (integer, "khusus
  type=voice_note"). Kedua renderer membaca field LAIN:
  `renderer/src/template.js`: `msg.duration || msg.content || '0:12'`;
  `tools/dry_render.py`: `msg.get("duration", "0:07")`. Tidak satu pun
  membaca `duration_seconds`. KAS-001 m27 membawa KEDUANYA
  (`"duration": "0:07"` dan `"duration_seconds": 7`) — bukti bahwa
  contoh resmi pun harus mengakali ketidaknyambungan ini.
- **Dampak:** script patuh-schema dari Writer masa depan akan dirender
  dengan durasi VN default karangan (0:12 / 0:07) — angka tampil di
  screenshot tidak sama dengan naskah yang lolos QC.
- **Rekomendasi:** **Perlu Keputusan** (kontrak/kode). Opsi: (1) schema
  tetap `duration_seconds`, kedua renderer diubah membacanya
  (dan format tampilan "M:SS" diturunkan oleh kode); (2) schema
  diganti `duration` string. Opsi 1 lebih bersih (satu sumber
  numerik, format tampilan urusan renderer).

### [D-02] Field teks `date_divider` juga tidak nyambung: `date_label` vs `content` — Tinggi
- **Bukti:** schema mewajibkan `date_label` pada pesan
  `type: "date_divider"`. `template.js` membaca
  `msg.content || msg.label || msg.date` (tidak pernah `date_label`)
  dan jatuh ke teks bawaan `'Hari ini'`; `dry_render.py` membaca
  `msg.get("content", "")`. (dry_render menghindari masalah ini hanya
  karena ia *membangun sendiri* divider riwayatnya dengan kunci
  `content`.) Selain itu `template.js` memeriksa `slide.date_label`
  — field yang tidak ada di schema slide.
- **Dampak:** divider tanggal dari Writer (mis. "Senin, 8 Desember
  2026") akan tampil sebagai "Hari ini" atau kosong, merusak
  kronologi yang justru dijaga aturan riwayat.
- **Rekomendasi:** **Perlu Keputusan** (kontrak/kode, satu paket
  dengan D-01): samakan ke `date_label` di schema dan ubah kedua
  renderer membacanya; hapus jalur `slide.date_label` yang mati.

### [D-03] `image_brief_id`: bernama ID, berisi prompt penuh — peran Writer dan Visual Evidence tumpang tindih — Sedang
- **Bukti:** schema mendeskripsikan `image_brief_id` sebagai
  "Deskripsi adegan mentah kamera HP". KAS-001 m15 mengisinya dengan
  SELURUH prompt final termasuk rangkaian kata kunci wajib milik
  Visual Evidence. `agents/visual-evidence.md` memerintahkan agen itu
  "menerjemahkan `image_brief_id` menjadi prompt" lalu MENAMBAHKAN
  rangkaian kata kunci yang sama — pada KAS-001 hasilnya kata kunci
  ganda; pemeriksaan kata terlarangnya pun menjadi tanggung jawab
  yang tidak jelas pemiliknya.
- **Dampak:** prompt gambar tidak konsisten antar-cerita (kadang
  deskripsi adegan, kadang prompt jadi), dan gerbang kata terlarang
  bisa terlewat karena diasumsikan dikerjakan agen lain.
- **Rekomendasi:** **Perlu Keputusan** (konvensi kontrak): tetapkan
  `image_brief_id` = deskripsi adegan saja (Bahasa Indonesia/Inggris
  bebas, TANPA kata kunci wajib); Visual Evidence satu-satunya yang
  menyusun prompt final + menjalankan daftar terlarang. Sesuaikan
  contoh KAS-001 pada revisi berikutnya.

### [D-04] Dua definisi "skor visual" yang berbeda — Sedang
- **Bukti:** `tools/visual_qc.py`: skor = persentase cek lolos
  (bobot sama), PASS hanya bila 100% (54/54 pada KAS-001).
  `agents/visual-authenticity-qc.md`: skor berbobot 30/25/20/25,
  PASS bila semua cek keras PASS **dan** skor ≥ 90. Alat terprogram
  juga hanya mencakup ±5 dari 11 cek keras agen (dimensi, ukuran,
  pilar, stretch, palet) — doodle, centang, overflow, ikon, foto-AI,
  dan riwayat tidak diperiksa alat.
- **Dampak:** angka "skor visual 100" dari alat dan "visual_score 93"
  dari agen adalah dua besaran berbeda dengan nama sama; ambang
  kelulusannya pun berbeda (100% vs 90).
- **Rekomendasi:** **Perlu Keputusan**: tetapkan alat terprogram
  sebagai pemilik cek keras yang bisa diprogram (dan tambahkan cek
  riwayat-slide-1 + kehadiran centang bila memungkinkan), agen vision
  hanya untuk cek penilaian; samakan nama & ambang skornya.

### [D-05] Enum status tidak konsisten dan tidak ditegakkan SQL — Sedang
- **Bukti:** status alur umumnya lowercase (`briefed`, `writing`,
  `qc`, `revision`, `visual`, `rendering`, `rendered`,
  `pending_human`, `scheduled`, `published`, `failed_dlq`) kecuali
  `RENDER_FAILED` yang kapital penuh; `stories.status` di
  `supabase/schema.sql` adalah TEXT bebas tanpa CHECK — begitu pula
  `niche`, `category`, `platform` (schema script membatasi niche ke
  2 nilai, SQL tidak).
- **Dampak:** satu typo status di kode Fase 3 menciptakan status
  hantu yang tidak dikenali agen mana pun, tanpa ada yang gagal.
- **Rekomendasi:** **Perlu Keputusan** (SQL): CHECK constraint untuk
  status/niche/category/platform + putuskan ejaan tunggal
  (`render_failed` vs `RENDER_FAILED`) di semua dokumen.

### [D-06] Jumlah slide: 6–8 (Writer) vs 1–10 (schema) vs diam (QC) — Rendah
- **Bukti:** `agents/chat-writer.md`: "6–8 slide". Schema: minItems 1,
  maxItems 10 (dengan catatan sadar bahwa ini kelonggaran).
  `agents/quality-gate.md` memeriksa bubble per slide tetapi tidak
  pernah memeriksa jumlah slide.
- **Dampak:** script 3 slide bisa lolos semua gerbang teks.
- **Rekomendasi:** **Rekomendasi** — tambah butir jumlah slide 6–8
  ke cek QC (atau ke validator C-02 bila dibangun). Belum diterapkan
  agar tidak menambah cek LLM untuk hal yang seharusnya deterministik.

### [D-07] `caption_sosmed` & `first_comment` hidup di dua tempat — Rendah
- **Bukti:** keduanya field wajib di `story_meta` script DAN kolom
  tersendiri di tabel `stories`; tidak ada dokumen yang menetapkan
  mana sumber kebenaran saat keduanya berbeda.
- **Dampak:** Social Officer bisa menerbitkan caption versi basi.
- **Rekomendasi:** **Perlu Keputusan** (konvensi ringan): tetapkan
  kolom `stories` sebagai sumber kebenaran operasional, disalin dari
  script saat QC APPROVED; script adalah arsip.

### [D-08] `active_niche` tunggal vs dua niche utama — rotasi niche tidak didefinisikan — Sedang
- **Bukti:** `system_config.active_niche` (satu nilai, default
  `mistis_pov`); Research Brief bekerja "di niche aktif"; tetapi
  `growth_memory.optimal_posting_hours` dan aturan Social Officer
  mengasumsikan kedua niche berjalan. Tidak ada dokumen yang mengatur
  kapan/bagaimana niche berganti.
- **Dampak:** tanpa keputusan, `drama_detektif` tidak akan pernah
  diproduksi (atau implementer mengarang rotasinya).
- **Rekomendasi:** **Perlu Keputusan.** Opsi: (1) `active_niche`
  menjadi bobot/jadwal (mis. berganti per hari); (2) hapus konsep
  niche aktif tunggal, Research Brief memilih niche per cerita
  mengikuti portofolio. Biaya keduanya kecil; yang mahal adalah
  membiarkannya ambigu sampai Fase 3.

### [D-09] `signal_bars`: schema mengizinkan 5, kedua renderer menggambar maksimal 4 — Rendah
- **Bukti:** schema slide.status_bar: `signal_bars` maximum 5.
  `template.js` meng-clamp ke 4 batang; `dry_render.py` menggambar
  tepat 4 kolom. KAS-001 memakai 2–4 sehingga tidak terlihat.
- **Dampak:** nilai 5 yang sah menurut schema dirender sebagai 4 —
  ketidaksetiaan kecil yang tidak perlu.
- **Rekomendasi:** **Perlu Keputusan** (kecil): turunkan schema ke
  maximum 4 (menyesuaikan Android yang digambar kedua renderer).

### [D-10] Jam tayang optimal mistis mendahului jam ceritanya sendiri — Sedang
- **Bukti:** `growth_memory` default + `agents/social-media-officer.md`:
  `mistis_pov` tayang 20:30 / 22:00 WIB. Niche yang sama didefinisikan
  sebagai POV *real-time* dengan jam cerita 23:00–03:00 dan KAS-001
  berjalan 23:02–23:50.
- **Dampak:** unggahan pukul 22:00 berisi screenshot berjam 23:50 di
  hari yang sama — screenshot "dari masa depan" hampir dua jam;
  penonton POV real-time adalah penonton yang paling mungkin
  menyadarinya.
- **Rekomendasi:** **Perlu Keputusan.** Opsi: (1) geser jam tayang
  mistis ke ≥ 23:00 (mengorbankan slot 20:30 yang mungkin memang
  jam ramai); (2) terima sebagai konvensi (cerita "nanti malam") dan
  sesuaikan jam cerita ke dekat jam tayang. Data Growth Analyst
  setelah kalibrasi bisa memutuskan dengan bukti; jangan biarkan
  default saat ini berjalan tanpa keputusan sadar.

### [D-11] Tabel agen di README tidak mencantumkan Visual Authenticity QC — Rendah
- **Bukti:** README "## 7 Agen" berisi 7 baris (Orchestrator s.d.
  Growth Analyst) tanpa sub-gate visual yang di dokumen lain disebut
  WAJIB; diagram arsitektur juga tidak menggambarkannya.
- **Dampak:** pembaca baru (dan agen baru) meremehkan satu gerbang
  yang sebenarnya memblokir publikasi.
- **Rekomendasi:** tambah baris tabel. **Sudah diterapkan** (README;
  diagram arsitektur belum digambar ulang — dicatat).

### [D-12] Wording jeda Part "8–18 jam" ambigu — Rendah
- **Bukti:** `agents/social-media-officer.md` semula: "Part 2 TIDAK
  BOLEH terbit sebelum **8–18 jam** setelah Part 1" — terbaca sebagai
  jendela wajib [8,18] jam, padahal yang dimaksud adalah jeda minimum
  yang bisa dikonfigurasi pada rentang itu (default 10). Bila dibaca
  sebagai jendela, Part 2 yang diproduksi run pagi berikutnya dan
  tayang malam berikutnya (±22 jam) akan dianggap melanggar.
- **Dampak:** implementasi Fase 3 bisa menahan Part 2 selamanya
  setelah "jendela" lewat.
- **Rekomendasi:** perjelas wording. **Sudah diterapkan** (dokumen
  social-media-officer).

---

## Sudah Diterapkan (perbaikan aman level dokumen/aturan + 1 contoh)

Semua perubahan di bawah ini murni dokumen prompt/checklist/README —
tidak mengubah schema, SQL, atau kode — kecuali baris terakhir
(KAS-001) yang merupakan koreksi inkonsistensi internal yang jelas
salah, sesuai izin tugas audit.

| # | Temuan | File yang diubah | Isi perubahan |
|---|--------|------------------|---------------|
| 1 | A-01 | `agents/chat-writer.md` | Hukum centang monoton: balasan `them` mewajibkan semua pesan `me` sebelumnya `read`; `delivered`/`sent` hanya di ekor setelah balasan terakhir |
| 2 | A-01 | `agents/quality-gate.md` | Butir cek "Centang monoton" di Logika Teknis HP |
| 3 | A-02 | `agents/chat-writer.md` | Aturan lewat tengah malam: bungkus 23:58→00:03 adalah maju + `date_divider` tanggal baru |
| 4 | A-02 | `agents/quality-gate.md` | Butir cek lewat tengah malam (jangan dinilai mundur) |
| 5 | A-03 | `agents/chat-writer.md` | Aturan anti pola mekanis (variasi baterai/status/jeda) |
| 6 | A-03 | `agents/quality-gate.md` | Butir cek anti pola mekanis → turunkan skor teknis |
| 7 | A-04 | `agents/visual-evidence.md` | Uji pantulan pemotret untuk kedua niche |
| 8 | A-05 | `agents/chat-writer.md` + `agents/quality-gate.md` | `content` pesan `deleted` wajib teks standar/kosong; QC menolak isi asli |
| 9 | A-06 | `agents/chat-writer.md` | Patokan isi VN ±2–3 kata/detik terhadap klaim dialog |
| 10 | A-07 | `agents/quality-gate.md` | Cek akurasi hook & caption (tidak boleh mengarang fakta) |
| 11 | B-04 | `agents/quality-gate.md` | Lantai per komponen < 70 = REJECTED (anti-kompensasi) |
| 12 | B-06 | `agents/orchestrator.md` | Antrean Part lanjutan wajib sebelum premis baru, dihitung dulu dari budget harian |
| 13 | B-08 | `agents/orchestrator.md` | Prosedur reaktivasi DLQ: manual manusia saja, status→`briefed`, `retry_count`→0, alasan di `error_log` |
| 14 | B-09 | `agents/growth-analyst.md` | Definisi anomaly: `views=0` pada `metrics_24h` jatuh tempo, per baris publish_logs (per platform) |
| 15 | B-10 | `agents/research-brief.md` | Penegakan portofolio terhitung: distribusi kategori 7 hari/14 cerita, pilih yang paling di bawah target |
| 16 | B-13 | `agents/renderer-archivist.md` | `evidence_placeholders` tidak kosong = RENDER_FAILED di luar dry-run |
| 17 | B-15 | `agents/quality-gate.md` | Cek jumlah bubble `image` ≤ `max_image_gen_per_story` |
| 18 | C-04 | `agents/renderer-archivist.md` | Prosedur TheFake poin 5: satu sesi chat untuk semua slide |
| 19 | D-11 | `README.md` | Baris tabel agen 4b: Visual Authenticity QC |
| 20 | D-12 | `agents/social-media-officer.md` | Wording jeda Part diperjelas: 8–18 = rentang konfigurasi jeda minimum, bukan jendela wajib |
| 21 | A-01 + A-09 | `samples/KAS-001/script.json` | m29 `delivered`→`read`; m32 `delivered`→`read` (keduanya dibalas `them` sesudahnya); `read_status` dihapus dari m23 (`missed_call`). m35 tetap `delivered` (benar: ekor tanpa balasan). JSON tervalidasi ulang terhadap schema: **0 error** |

## Perlu Keputusan (TIDAK diterapkan — menyentuh schema/SQL/kode/kontrak)

| # | Temuan | Keputusan yang diminta | Biaya / Manfaat ringkas |
|---|--------|------------------------|--------------------------|
| 1 | B-01 (Kritis) | Jalur render kanonis: TheFake-otomasi vs microservice Node | Biaya integrasi otomasi (rapuh) vs biaya mengejar kualitas template internal; menentukan seluruh Fase 3 |
| 2 | B-02 | Port `conversation_history` ke template.js (atau batasi microservice) | Kode sedang; tanpa ini microservice 100% gagal untuk `established` |
| 3 | B-03 + C-02 | Bangun validator schema + cek deterministik terprogram pra-QC | Kode kecil–sedang; kegagalan jadi murah/dini, token QC hemat, hasil reprodusibel |
| 4 | B-05 | Satuan cap publikasi: cerita-terbit vs baris platform (dan default-nya) | Konvensi + mungkin default SQL; menyinkronkan produksi ↔ publikasi |
| 5 | B-07 + D-05 | Model status lengkap (status approval & visual eksplisit) + CHECK constraint enum di SQL | SQL kecil; menutup status hantu dan antrean yang salah ambil |
| 6 | B-11 | UNIQUE (story_uuid, platform) + status klaim `publishing` | SQL/kode kecil; menutup risiko posting ganda di akun publik |
| 7 | B-12 | Jalur baca Space live: backend API saja vs policy `authenticated` + anon key di checklist Fase 2 | Keputusan keamanan arsitektur; mencegah jalan pintas service_role di frontend |
| 8 | B-13 (kode) | render.js menggagalkan render bila placeholder dipakai (di luar mode dry-run eksplisit) | Kode sangat kecil; menutup cacat fatal di gerbang terprogram |
| 9 | B-14 | Struktur `qc_notes = {text_qc, visual_qc}` + aturan merge per agen | Konvensi data ringan; dua skor tidak saling menimpa |
| 10 | D-01 + D-02 + A-05/A-09 (kontrak) | Samakan field: `duration_seconds` dibaca renderer; `date_label` untuk divider; pengetatan field per tipe pesan | Satu paket revisi kontrak + dua renderer; mengakhiri ketergantungan pada field ganda seperti di KAS-001 |
| 11 | D-03 | `image_brief_id` = deskripsi adegan saja; prompt final milik Visual Evidence | Konvensi kontrak + sesuaikan contoh KAS-001 berikutnya |
| 12 | D-04 | Samakan definisi & ambang skor visual antara tools/visual_qc.py dan agen Visual QC | Kode/dokumen kecil; satu angka, satu arti |
| 13 | D-07 | Sumber kebenaran caption/first_comment: kolom `stories` | Konvensi ringan |
| 14 | D-08 | Model niche: rotasi terjadwal vs pilihan per cerita oleh Research Brief | Konvensi + mungkin perubahan `system_config` |
| 15 | D-09 | Schema `signal_bars` maximum 5 → 4 | Satu angka di schema |
| 16 | D-10 | Jam tayang mistis vs jam cerita (geser jam tayang ≥ 23:00 atau terima konvensi) | Keputusan strategi; idealnya dibuktikan data kalibrasi |
| 17 | A-08 | Field `relationship` pada format brief | Perubahan format dokumen brief; konsistensi relasi lintas Part |
| 18 | A-10 + C-01 | Seed wallpaper per cerita (bukan per slide) + tetapkan satu renderer kanonis | Kode kecil (seed) + keputusan arsitektur (C-01) |
| 19 | B-04 (lanjutan) | Rubrik jangkar sub-skor Quality Gate (deskripsi 50/70/85/95 per komponen) | Penulisan prompt; kalibrasi skor antar-run |

## Rekomendasi yang belum diterapkan (bukan keputusan besar)

- **B-16:** klasifikasikan cacat visual deterministik vs stokastik agar
  retry tidak terbuang; terapkan setelah pola kegagalan Fase 3 terlihat.
- **B-09 (lanjutan):** bila anomaly pause ingin bereaksi < 24 jam,
  tambahkan metrik dini (mis. views 3 jam) khusus deteksi — jangan
  memakai angka sesaat untuk pause.
- **C-03:** mode audit-delta untuk QC putaran revisi; ekstrak blok
  logging bersama saat prompt dirakit di Fase 3.
- **D-06:** cek jumlah slide 6–8 sebaiknya masuk validator terprogram
  (C-02), bukan menambah beban LLM.

---

*Audit dikerjakan baca-penuh atas seluruh berkas yang tercantum di
cakupan. Tidak ada schema, SQL, atau kode yang diubah. Satu-satunya
contoh yang disentuh adalah KAS-001 (tiga koreksi centang, baris 21
pada tabel "Sudah Diterapkan"), tervalidasi ulang 0 error terhadap
`contracts/script-schema.json`.*

---

## Status Eksekusi (1 Desember 2026 — eksekusi langsung atas perintah user)

Atas perintah user ("tempatkan tingkat kegentingan berdasarkan flow dan
eksekusi langsung"), seluruh temuan audit ini digabung dengan flaw
komunikasi K-01..K-12 dan IDE_BANK ke dalam backlog bertier di
`docs/BACKLOG_EKSEKUSI.md`, dan perbaikannya DIEKSEKUSI di dalam repo.
Ringkasan status 19 item yang semula berlabel "Perlu Keputusan":

| Item | Keputusan yang dieksekusi | Status |
|------|---------------------------|--------|
| B-01 jalur render kanonis | TheFake utama; HeyFake teks-murni; microservice Node = renderer internal v2 cadangan offline; Zeoob dilarang — diseragamkan di renderer-archivist, orchestrator, README, renderer/README, agents.json | DITERAPKAN |
| B-02 conversation_history di template.js | Dirender di slide 1 (divider ganda + kelas hist-msg + fit progresif di render.js); terverifikasi 8/8 uji unit Node | DITERAPKAN |
| B-03 validator deterministik | `validateScriptBasics` di render.js (tanpa dependensi) + gerbang lengkap `tools/script_lint.py`; default diam-diam status_bar dihapus (template melempar error) | DITERAPKAN |
| B-04 lanjutan: rubrik jangkar QC | Jangkar 50/70/85/95 per komponen di quality-gate.md | DITERAPKAN |
| B-05 satuan cap publikasi | Cerita UNIK terbit per hari WIB (COUNT DISTINCT story_uuid) — orchestrator, social-media-officer, agents.json, komentar schema.sql | DITERAPKAN |
| B-07 + D-05 model status | Enum kanonis 15 nilai (tambah `visual_qc`, `approved`, `publishing`; `render_failed` huruf kecil untuk status) + CHECK constraint di schema.sql; ejaan diseragamkan di semua dokumen & agents.json | DITERAPKAN |
| B-09 lanjutan: ekstraksi blok logging bersama | Blok logging identik di 11 dokumen agen adalah salinan yang disengaja pada fase dokumen | TERTUNDA-Fase 3 (ekstraksi mekanis saat runtime dibangun) |
| B-11 idempotensi publish | UNIQUE (story_uuid, platform) + prosedur klaim `publishing` + rekonsiliasi crash di social-media-officer.md | DITERAPKAN |
| B-12 jalur baca Space live | Policy SELECT-only peran `authenticated` (Supabase Auth) pada stories/system_config/growth_memory/agent_run_logs; tulis tetap service_role; `SUPABASE_ANON_KEY` ditambah ke checklist Fase 2 | DITERAPKAN |
| B-13 placeholder di kode | render.js melempar RENDER_FAILED untuk placeholder kecuali dry-run eksplisit (payload `dry_run` / env); server.js meneruskan flag | DITERAPKAN |
| B-14 struktur qc_notes | `{"text_qc": {...}, "visual_qc": {...}}`, kepemilikan kunci per gerbang — schema.sql, quality-gate, visual-authenticity-qc, agents.json | DITERAPKAN |
| B-16 klasifikasi cacat visual | Cacat deterministik platform vs stokastik render di visual-authenticity-qc.md | DITERAPKAN |
| C-03 mode delta QC | Mode delta ronde revisi di quality-gate.md (bagian Format Output) | DITERAPKAN |
| D-01/D-02/A-05/A-09 paket kontrak | Field kanonis `duration_seconds` + `date_label`; kedua renderer + KAS-001 diselaraskan; schema menegakkan deleted/missed_call/voice_note/history; uji: KAS-001 0 error, 6 uji negatif gagal sebagaimana mestinya | DITERAPKAN |
| D-03 konvensi image_brief_id | Brief = deskripsi adegan saja; prompt final + kata terlarang milik Visual Evidence; KAS-001 m15 ditulis ulang; lint menolak kata kunci tersalin | DITERAPKAN |
| D-04 penyatuan skor visual | `programmatic_check_score` (alat, prasyarat biner) vs `visual_score` (agen, berbobot) dibedakan namanya di visual_qc.py + dokumen Visual QC | DITERAPKAN |
| D-06 penegakan jumlah slide | Ditegakkan script_lint (6–8 slide = ERROR), bukan lagi hanya dokumen Writer | DITERAPKAN |
| D-07 sumber kebenaran caption | Kolom stories (disalin dari script saat APPROVED); Social Officer membaca kolom | DITERAPKAN |
| D-08 model rotasi niche | `active_niche='auto'` default + CHECK; Research Brief memilih niche per cerita; override manual eksplisit | DITERAPKAN |
| D-09 signal_bars maks 4 | Schema maksimum 5 → 4 | DITERAPKAN |
| D-10 jam tayang vs jam cerita | Default mistis_pov → 23:10/23:55 WIB (seed growth_memory + dokumen Social/Growth); geser balik butuh bukti >= 5 postingan | DITERAPKAN |
| A-08 field relationship brief | Wajib di research-brief (skema contoh + aturan) dan dipakai chat-writer untuk sapaan & conversation_type | DITERAPKAN |
| A-10 seed wallpaper per cerita | dry_render.py: seed dari story_id (bukan nomor slide) | DITERAPKAN |

Verifikasi eksekusi (angka persis) tercatat di
`docs/BACKLOG_EKSEKUSI.md` bagian Ringkasan Verifikasi: validasi schema
0 error + 6 uji negatif, node --check 3/3, uji unit template 8/8,
py_compile 3/3, script_lint LULUS 0 error 0 peringatan, dry render
12/12 file, visual_qc PASS 56/56 (programmatic_check_score 100,0).
Catatan kejujuran: render end-to-end microservice Node (Playwright)
tetap belum dijalankan di mesin ini (dependensi belum terpasang sejak
Fase 1) — yang terverifikasi adalah logika template & validasinya.
