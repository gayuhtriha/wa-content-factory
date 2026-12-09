# PETA AGEN TAMBAHAN — Penjaga & Peningkat Sistem WA Content Factory

**Penanggung jawab (pemilik catatan):** System_Research_Development_Agent (Agen R&D) — pemilik wilayah riset desain sistem.
**Delegasi:** Muse (Orchestrator/koordinator) → Agen R&D, dikerjakan pelaksana teknis di bawah piagam R&D.
**Tanggal:** 2026-12-03 · **Status dokumen:** riset & pemetaan saja. Dokumen ini TIDAK mengubah graph, anchor, `agents.json`, piagam agen, skema, maupun Space. Setiap penambahan agen adalah perubahan desain graph dan selalu berstatus **Perlu Keputusan** user — kecuali Kandidat 0 yang sudah diputuskan.
**Hubungan dengan dokumen lain:** peta ini menggantikan & memperluas panel "Agen & Skill Masa Depan" di Space Mission Control (yang sebelumnya hanya menyebut Continuity Editor, Compliance/Policy Checker, Finance/Cost Controller). Rute model mengikuti `docs/RUTE_MODEL_GEMINI.md` + bagian `model_routing` di `agents/agents.json`.

---

## 1. Ringkasan eksekutif

Sistem hari ini: 11 agen terancang (9 pipeline + 2 pendukung), graph 15 node (11 agen + 3 alat deterministik + 1 Human Gate), anchor A1–A10 beku. Fase 1 selesai, Fase 2 (kredensial) siap, Fase 3 (penyambungan hidup) belum mulai, Fase 4 = kalibrasi 7 hari sebelum autopilot apa pun.

**Paket rekomendasi (berurutan):**

| Urutan | Kandidat | Rekomendasi | Model |
|---|---|---|---|
| 0 | Story Architect (mandiri) | **SEKARANG** — sudah DIPUTUSKAN user 2026-12-03, masuk ronde desain pra-Fase-3 | LLM — Neon (Tier 1) / Hydrogen (free tier) |
| 1 | Ops Guardian (Penjaga Operasional) | **GERBANG FASE 3** — piagam & daftar ceknya dirancang di ronde desain pra-Fase-3, aktif saat go-live | Kode murni + Flash-Lite (ringkasan insiden) |
| 2 | Continuity Editor | **Fungsinya SEKARANG** (buku fakta seri = artefak Arsitek; cek konsistensi = sub-cek Quality Gate) — **agen mandirinya SESUDAH PELUNCURAN**, bersyarat pemicu | Hibrida — Flash (ekstraksi fakta) + Hydrogen (putusan konsistensi) |
| 3 | Compliance/Policy Checker | **SESUDAH PELUNCURAN** (atau lebih awal bila pemicu penegakan platform terjadi); selama kalibrasi, gerbang manusia menutup risikonya | Hibrida — kode (saringan pola) + Hydrogen (kasus tepi) |
| 4 | Finance/Cost Controller | **TIDAK PERLU sebagai agen mandiri** — fungsi hitungnya dilebur ke Ops Guardian, fungsi penilaiannya ke audit berkala R&D | Kode murni (bukan agen) |
| 5 | Community/Engagement Agent | **TIDAK PERLU sebagai agen otonom** — bentuk maksimalnya kelak: *perancang draf balasan* yang selalu disetujui manusia, sesudah peluncuran, bersyarat volume | Flash-Lite (klasifikasi) + Flash (draf) — tidak pernah mengirim sendiri |

**Prinsip penapisan yang dipakai** (supaya sistem tidak gemuk agen): identitas agen baru hanya layak bila lulus minimal satu dari tiga uji — (a) **independensi penilai** benar-benar dibutuhkan (penilai tidak boleh satu identitas dengan pelaksana), (b) ada **artefak persisten yang butuh satu pemilik tunggal**, atau (c) **irama kerjanya berbeda** dari semua agen yang ada. Fungsi yang tidak lulus satu pun uji lebih sehat menjadi *tugas di dalam agen/node yang sudah ada* (Orchestrator, Quality Gate, R&D) daripada menjadi agen baru. Alasan kedua bersifat skala: literatur penjaga sistem (guardian) lahir dari sistem selalu-nyala bervolume besar; sistem kita dibatasi 2 cerita/hari oleh anchor A6 — pada skala ini, agen penjaga tambahan yang buruk (mis. penjaga yang keliru menjeda produksi) bisa lebih merugikan daripada tidak ada penjaga sama sekali.

---

## 2. Tabel peta lengkap

| # | Kandidat | Tugas inti (singkat) | Kebutuhan model | Pemicu terukur utama | Rekomendasi |
|---|---|---|---|---|---|
| 0 | Story Architect | Merancang mini-arc & struktur antar-part; pemilik dokumen alur + buku fakta seri | LLM Neon/Hydrogen | — (sudah diputuskan) | SEKARANG (DIPUTUSKAN) |
| 1 | Ops Guardian | Cek kesehatan harian: cerita macet, run menggantung, laju bakar kuota/biaya, kejadian circuit breaker, kewaspadaan saldo prabayar | Kode murni + Flash-Lite | Go-live Fase 3 itu sendiri | GERBANG FASE 3 |
| 2 | Continuity Editor | Buku fakta seri (tokoh, lini masa, fakta tetap vs berubah); cek naskah baru vs buku fakta | Flash + Hydrogen + kode | ≥2 seri aktif / ≥12 part terbit / ≥1 kontradiksi lolos terbit | Fungsi SEKARANG; agen SESUDAH PELUNCURAN |
| 3 | Compliance/Policy Checker | Saring naskah+caption vs kebijakan TikTok/IG/Threads: konten mengejutkan/grafis, bunuh diri, label AIGC, kemiripan karya | Kode + Hydrogen | Autopilot penuh / ≥1 tindakan penegakan platform / ≥2 cerita ditandai sensitif saat kalibrasi | SESUDAH PELUNCURAN |
| 4 | Finance/Cost Controller | Akuntansi biaya per cerita dari `agent_run_logs.cost_estimate_idr`; bukti aktivasi Tier 1 | Kode murni | Belanja > Rp 405.000/bln atau varians biaya tak terjelaskan | TIDAK PERLU (agen mandiri) |
| 5 | Community/Engagement | Klasifikasi komentar + draf balasan untuk disetujui manusia | Flash-Lite + Flash | >50 komentar/minggu berkelanjutan | TIDAK PERLU (agen otonom) |

---

## 3. Detail per kandidat

### Kandidat 0 — Story Architect (agen mandiri)

- **Status:** DIPUTUSKAN user 2026-12-03 (opsi B) — fungsi perancangan mini-arc dipisah dari `chat-writer`. Dicantumkan di peta ini demi kelengkapan; bukan usulan baru. Ronde desainnya berjalan sebelum penyambungan Fase 3 bersama perubahan graph yang menyertainya (node + edge + piagam baru) — seluruhnya tetap jalur Perlu Keputusan yang sudah diberikan user.
- **Tugas inti:** merancang mini-arc tiap part (setup → eskalasi → satu reveal → cliffhanger) dan struktur antar-part untuk seri `mistis_pov` (TERAKHIR DILIHAT) dan `drama_detektif` (BELUM TERJAWAB); menulis dokumen alur yang dikonsumsi `chat-writer`; **pemilik buku fakta seri** (artefak yang dipakai Kandidat 2 — lihat di sana).
- **Kebutuhan model:** **LLM — Gemini 4 Neon** bila Tier 1 aktif; kelas Hydrogen/Flash selama free tier. Ini pekerjaan merancang (penalaran terbuka), bukan memeriksa — satu-satunya peran yang dibenarkan memakai frontier oleh keputusan rute 2026-12-03. Validasi mekanis atas dokumen alurnya (setiap part punya tepat satu reveal, dst.) adalah kode/lint, bukan model.
- **Plus:** akuntabilitas rancangan vs penulisan terpisah; titik periksa struktur paling murah (sebelum dialog ditulis); kesinambungan seri punya pemilik. **Minus:** satu node + edge baru; dokumen alur menjadi permukaan gagal baru (brief disalahbaca penulis) — dimitigasi format dokumen alur yang terstruktur.
- **Pemicu:** tidak berlaku — keputusan sudah diambil.

### Kandidat 1 — Ops Guardian / Penjaga Operasional

- **Masalah yang dijaga:** saat sistem hidup (Fase 3+), kegagalan paling berbahaya adalah yang *senyap*: cerita berhenti di status tengah tanpa ada yang menyadarinya, run agen tercatat `started` tanpa `completed`, kuota model habis di tengah hari, atau saldo prabayar Tier 1 menyentuh nol (semua kunci API berhenti di saldo Rp 0). Orchestrator menegakkan circuit breaker (anchor A6) *di dalam* alur; belum ada pihak yang *mengawasi dari luar alur* dan melaporkannya sebagai kesehatan sistem. Literatur guardian menyebut pola ini persis: fungsi Monitor (mengamati & melacak untuk pengawasan) dipasang lebih dulu sebelum fungsi penjaga yang lebih agresif (Gartner, via HackerNoon — lihat Sumber).
- **Tugas inti (konkret, di atas artefak nyata):**
  1. **Deteksi macet:** query berkala atas `stories` — baris yang `updated_at`-nya tidak bergerak melewati ambang per status (mis. `qc`/`rendering` > 3 jam, `scheduled` melewati jam tayang + 6 jam), dan `agent_run_logs` dengan `step_status='started'` tanpa penutup > 30 menit (pola "pipeline stall" dari literatur self-healing guardian).
  2. **Rekonsiliasi metrik jatuh tempo:** `publish_logs` dengan `metrics_24h`/`metrics_72h` kosong melewati jendela 24/72 jam padahal `is_analyzed_*` masih false — memastikan sinyal anomaly 0-views (A6) tidak buta karena metrik tidak pernah tiba.
  3. **Laju bakar (burn rate):** agregasi `agent_run_logs.cost_estimate_idr` per hari/cerita/agen (kolom sumber: `model_id`, `input_tokens`, `output_tokens`; dibaca lewat view `v_token_cost_summary_idr`); proyeksi biaya bulanan vs amplop keputusan rute dalam Rupiah — satuan operasional tunggal IDR (realistis Rp 65.000 – Rp 115.000/bulan ≈ Rp 1.100 – Rp 1.900/cerita, plafon peringatan `monthly_budget_cap_idr` Rp 150.000/bulan, terburuk pada batas pemutus arus penuh Rp 195.000/bulan; kurs acuan `usd_to_idr_rate` Rp 16.200; saldo awal prabayar Tier 1 Rp 81.000); peringatan bertingkat: serapan 80% plafon = Rp 120.000 = alarm Ops Guardian, 100% plafon = PROBLEM_REPORT prioritas tinggi ke Orchestrator. Rumus baku: `cost_estimate_idr = round(((input_tokens / 1_000_000 * rate_in_usd) + (output_tokens / 1_000_000 * rate_out_usd) + (images_generated * rate_img_usd)) * usd_to_idr_rate, 2)`.
  4. **Buku kejadian circuit breaker:** setiap anomaly pause, DLQ baru (`failed_dlq`), dan lonjakan `retry_count` dicatat sebagai kejadian terstruktur (bahan M11 + audit R&D), bukan sekadar baris log.
  5. **Kewaspadaan saldo prabayar:** membandingkan laju bakar dengan angka saldo yang dikonfigurasi — *catatan kejujuran:* saldo Gemini tidak terbaca dari database kita; angka saldo harus diisi manual ke konfigurasi atau diambil dari ekspor Cloud Billing di Fase 3. Yang bisa dijaga kode sejak hari pertama adalah *laju bakar dan proyeksi hari-bertahan (runway)*, bukan saldo riil.
  6. **Laporan kesehatan harian** ringkas (Telegram/Mission Control): run kemarin, kejadian, proyeksi biaya — dirangkai Flash-Lite dari temuan kode.
- **Batas wewenang (penting):** Ops Guardian **read-only + pelapor**. Ia TIDAK menulis transisi status (isolasi graph: hanya Orchestrator), TIDAK menjeda autopilot sendiri — ia mengirim sinyal; Orchestrator yang bertindak. Ini disengaja: penjaga yang bisa bertindak sendiri adalah permukaan gagal baru.
- **Kebutuhan model:** **KODE MURNI** untuk semua deteksi (aritmetika ambang atas SQL — deterministik, dapat diaudit, tidak halusinasi) + **Flash-Lite** hanya untuk merangkai ringkasan insiden berbahasa awam. Penalaran frontier tidak dibutuhkan dan tidak dibenarkan di fungsi keselamatan.
- **Plus:** menutup kelas kegagalan senyap yang tidak dijaga siapa pun; datanya sudah ada (`agent_run_logs` memang dirancang untuk ini, termasuk kolom `cost_estimate_idr`); irama ceknya bisa menumpang siklus Orchestrator yang ada (06:00 / 3-jaman / 23:00). **Minus:** node non-produksi baru + permukaan QA Space baru; ambang yang buruk = alarm palsu yang melelahkan (dimulai konservatif, dikalibrasi dari data Fase 4); sebagian ceknya tumpang tindih tugas Orchestrator sehingga batas tugas harus ditulis tegas di piagam.
- **Pemicu terukur:** go-live Fase 3 itu sendiri (sebelumnya tidak ada sistem hidup untuk dijaga). Ambang kalibrasi ulang: bila alarm palsu > 30% kejadian di bulan pertama, ambang ditinjau R&D.
- **Rekomendasi: GERBANG FASE 3** — piagam + daftar cek dirancang di ronde desain pra-Fase-3 (murah, di atas kertas), diaktifkan tepat saat sistem mulai hidup.

### Kandidat 2 — Continuity Editor (Editor Kesinambungan)

- **Masalah yang dijaga:** cerita kita *berseri*: tokoh, tempat, dan fakta yang sama hidup lintas part dan lintas seri. Hari ini `chat-writer` hanya menerima `brief_json` + `revision_notes` — **tidak ada artefak kesinambungan sama sekali** yang dibaca penulis. Bukti eksternal kuat dan jujur: uji 20 bab oleh Scribistiq menemukan fakta yang dinyatakan di premis/bible bertahan konsisten, sedangkan fakta yang "diciptakan di tengah jalan" oleh model adalah yang bergeser; dan pemeriksa kontinuitas mereka awalnya menemukan *nol* kontradiksi — bukan karena tidak ada, tetapi karena ringkasan bab tidak pernah mencatat fakta tetapnya. Setelah ekstraksi fakta diperbaiki (fakta tetap dicatat dengan kutipan), pemeriksa yang sama menemukan 4 dari 5 masalah. **Pelajaran penentunya: pemeriksa kontinuitas tanpa buku fakta yang diekstrak dengan benar hanyalah teater.** Maka urutan bangunnya: buku fakta dulu, pemeriksa kemudian.
- **Tugas inti:**
  1. **Buku fakta seri (series bible):** per seri — daftar tokoh (ciri tetap: nama, umur, relasi, foto profil aset), tempat, lini masa kejadian per part, fakta tetap vs fakta berubah (pembedaan "stable vs evolving facts" dari praktik series bible), benang terbuka (pertanyaan yang belum terjawab) vs tertutup. Disimpan sebagai artefak terstruktur yang dibaca Arsitek + Penulis (penyimpanannya — kolom JSONB baru / tabel baru — adalah perubahan skema = Perlu Keputusan di ronde desain).
  2. **Ekstraksi fakta pasca-setujui:** setelah Quality Gate APPROVED, ekstrak fakta baru dari `script_json` (dengan kutipan bubble asal) dan usulkan penambahan ke buku fakta; Arsitek menyetujui sebagai pemilik artefak.
  3. **Cek konsistensi naskah baru:** bandingkan `script_json` draf vs buku fakta — nama/umur/relasi berubah, kejadian yang bertabrakan dengan lini masa, benang yang "terjawab dua kali". Temuan masuk sebagai sub-cek di peninjauan Quality Gate (yang memang sudah membandingkan naskah vs brief untuk Detail Detektif).
- **Kebutuhan model:** **HIBRIDA** — ekstraksi fakta terstruktur (dengan kutipan wajib): **Flash**; putusan konsistensi (menilai apakah dua pernyataan bertentangan dalam konteks naratif): **Hydrogen** (sekelas peninjauan akhir Quality Gate); pencocokan nama/angka/tanggal persis: **kode**. Tanpa kutipan, temuan dibuang (mengikuti bukti Scribistiq).
- **Plus:** menutup risiko kualitas yang *pasti* tumbuh seiring jumlah part — penonton seri chat sangat peka kontradiksi tokoh; buku fakta juga memperkuat Arsitek & Penulis, bukan hanya pemeriksa. **Minus:** artefak baru yang harus dirawat (buku fakta basi lebih berbahaya daripada tidak ada); menambah konteks di panggilan penulis/QC (token); bila dijadikan agen mandiri terlalu dini, ia menganggur di volume 2 cerita/hari.
- **Pemicu terukur (untuk agen mandiri):** ≥2 seri aktif bersamaan, ATAU total ≥12 part terbit, ATAU ≥1 kontradiksi kontinuitas lolos sampai terbit, ATAU buku fakta melampaui ±8.000 token konteks QC.
- **Rekomendasi:** **fungsi dasarnya SEKARANG** — buku fakta + ekstraksi dimasukkan sebagai artefak & tugas Arsitek pada ronde desain pra-Fase-3, cek konsistensi sebagai sub-cek Quality Gate; **agen mandiri SESUDAH PELUNCURAN** hanya bila pemicu di atas terpenuhi.

### Kandidat 3 — Compliance/Policy Checker (Pemeriksa Kepatuhan Platform)

- **Masalah yang dijaga:** niche kita hidup di wilayah sensitif platform. Pedoman Komunitas TikTok (rilis Agustus 2026) melarang konten "extremely graphic, violent, or disturbing" dan membatasi kelayakan For You feed untuk tema sensitif; bunuh diri/menyakiti diri adalah toleransi-nol; media hasil AI yang menggambarkan orang/adegan realistis **wajib diberi label** (relevan langsung untuk foto bukti AI dari `visual-evidence`); konten tak orisinal/kekayaan intelektual juga diatur. IG & Threads punya rezim serupa (Meta). Satu tindakan penegakan (konten dihapus / tidak layak FYF / akun diperingatkan) jauh lebih mahal daripada satu pemeriksaan pra-terbit — pola "pre-publish compliance check" adalah kategori produk yang sudah mapan di industri (lihat Sumber: AuditSocials, DoneThat).
- **Tugas inti:**
  1. **Saringan pola deterministik** atas `script_json` + `caption_sosmed`/`first_comment` (sumber kebenaran publikasi, D-07): daftar istilah/pola terlarang & sensitif yang *berversi dan dimiliki* (istilah bunuh diri, gore eksplisit, ujaran kebencian, klaim menyesatkan) — daftar ini milik R&D, diperbarui mengikuti perubahan kebijakan platform.
  2. **Penilaian konteks (kasus tepi):** membedakan horor fiksi yang sah dari konten mengejutkan yang melanggar — mis. deskripsi adegan di `image_brief_id` yang berpotensi menghasilkan foto grafis; fiksi adalah konteks yang meringankan di kebijakan, tapi visual grafis tetap berisiko.
  3. **Cek label AIGC:** setiap cerita dengan foto bukti AI wajib membawa penanda/label sesuai aturan platform tujuan sebelum `social-media-officer` menerbitkan.
  4. **Cek kemiripan:** menandai premis/nama/kejadian yang terlalu mirip karya nyata yang dikenal (risiko kekayaan intelektual & tuduhan menjiplak) — penilaian, bukan putusan hukum.
  5. Keluaran bertingkat seperti praktik industri: **BLOKIR / PERINGATAN / INFO** dengan tingkat keyakinan; yang BLOKIR menahan cerita ke Human Gate, bukan membuangnya.
- **Kebutuhan model:** **HIBRIDA** — saringan pola: **kode murni** (daftar versi-terkontrol); penilaian konteks kasus tepi: **Hydrogen**; penilaian visual foto bukti sudah ditangani lensa vision `visual-authenticity-qc` (menambah kriteria "grafis/mengejutkan" ke lensa itu menyentuh PK-RUTE-01 yang masih Perlu Keputusan — dicatat, tidak diputuskan di sini).
- **Plus:** melindungi aset terbesar sistem — akun-akunnya; risiko penegakan bersifat asimetris (satu pelanggaran berat >> biaya ribuan pemeriksaan murah); saringan kodenya nyaris tanpa biaya. **Minus:** positif palsu menggosok cerita horor yang sah (niche kita memang horor — pemeriksa yang terlalu takut membunuh produk); kebijakan platform berubah sehingga daftar pola adalah utang perawatan permanen; gerbang tambahan = latensi + permukaan gagal.
- **Pemicu terukur:** autopilot dinyalakan penuh (gerbang manusia dicabut), ATAU ≥1 tindakan penegakan platform apa pun, ATAU ≥2 cerita ditandai sensitif selama kalibrasi Fase 4, ATAU ekspansi niche/platform baru.
- **Rekomendasi: SESUDAH PELUNCURAN** (atau segera saat pemicu pertama berbunyi). Selama kalibrasi Fase 4 semua cerita melewati mata manusia (`pending_human`) sehingga risiko tertutup; langkah murah sejak ronde desain: panduan "daftar hindari" tingkat prompt di piagam Research Brief/Penulis (wewenang tingkat-a, tanpa menyentuh anchor).

### Kandidat 4 — Finance/Cost Controller (Pengendali Biaya)

- **Tugas yang dibayangkan:** akuntansi biaya per cerita, penegakan amplop anggaran, dan penyusunan bukti kapan Tier 1 layak diaktifkan.
- **Penilaian jujur — TIDAK PERLU sebagai agen mandiri.** Tiga alasan:
  1. **Datanya sudah tercatat dan hitungannya deterministik.** `agent_run_logs.cost_estimate_idr` sudah ada per run sejak skema Fase 1; agregasi per cerita/hari/bulan adalah SQL — pekerjaan kode, bukan penilaian. Literatur FinOps agen memang menegaskan "pengukuran per tugas adalah fondasi" — dan fondasi itu *sudah terpasang*; yang diatur literatur adalah gerbang penegakan di jalur eksekusi pada skala besar, bukan identitas agen baru pada skala Rp 65.000 – Rp 115.000/bulan.
  2. **Penegakan keras sudah ada dan berbentuk kode:** circuit breaker anchor A6 (maks 2 cerita/hari, maks 2 gambar/cerita, revisi maks 2) membatasi pembengkakan biaya secara struktural — amplop tidak bisa lari tanpa mengubah anchor (keputusan user). Literatur yang sama memperingatkan kontrol biaya "membatasi, bukan menurunkan" biaya; di sistem kita batas itu sudah menjadi anchor.
  3. **Fungsi penilaiannya sudah berumah:** bukti aktivasi Tier 1 (proyeksi laju bakar vs kuota) adalah bahan audit berkala R&D + laporan Growth; menjadikannya agen berarti node, piagam, dan permukaan QA baru untuk pekerjaan yang muncul sebulan sekali.
- **Pembagian fungsi pengganti:** agregasi + peringatan ambang amplop → **Ops Guardian** (Kandidat 1, tugas 3); memo bukti Tier 1 → **audit berkala R&D** dengan data laju bakar dari Ops Guardian.
- **Kebutuhan model (fungsi, bukan agen):** **KODE MURNI.** Tidak ada panggilan LLM untuk akuntansi.
- **Pemicu peninjauan ulang:** belanja aktual > Rp 405.000/bulan, ATAU Tier 1 aktif DAN varians biaya per cerita tidak terjelaskan dua bulan berturut-turut, ATAU volume produksi dinaikkan user melewati A6 — barulah pertanyaan agen mandiri dibuka lagi.
- **Rekomendasi: TIDAK PERLU** (sebagai agen); fungsinya dilebur seperti di atas.

### Kandidat 5 — Community/Engagement Agent (Agen Komunitas)

- **Tugas yang dibayangkan:** membaca & membalas komentar di IG, Threads, TikTok.
- **Penilaian jujur — TIDAK PERLU sebagai agen otonom; konsensus eksternal kuat melawannya.** Kaidah yang berulang di literatur otomasi media sosial: "otomatiskan distribusi, bantu produksi, jaga percakapan tetap manusia" — aturan platform menargetkan *engagement* otomatis (suka/ikuti/DM tak diminta/komentar massal) sebagai perilaku tidak autentik/spam (lihat Sumber: automationsocialmedia, Moimobi, Postify). Balasan yang salah di ruang publik merusak kepercayaan — persis aset yang dilindungi gerbang-gerbang kita — dan selama kalibrasi pun belum ada volume komentar apa pun untuk diotomatisasi.
- **Bentuk maksimal yang dapat dibenarkan kelak (bukan agen baru):** *perancang draf* di dalam wilayah `growth-analyst`/`social-media-officer` — mengklasifikasi komentar (pertanyaan/teori penonton/pujian/spam), menyusun **draf** balasan ke antrean persetujuan manusia (Mission Control/Telegram), manusia yang mengirim. Template yang disetujui, batas laju, log penuh, dan tombol jeda adalah syarat praktik aman menurut literatur. Komentar penonton sebagai *sinyal* (menangkap cacat sistematis) sudah menjadi tugas `growth-analyst` hari ini — itu jalur nilai yang aman dan sudah ada.
- **Kebutuhan model (bila bentuk draf dibangun):** klasifikasi **Flash-Lite**, penyusunan draf **Flash**; pengiriman selalu manusia. Tidak ada varian "kirim otomatis" yang direkomendasikan pada skala & risiko ini.
- **Plus (bentuk draf):** menghemat waktu baca saat volume naik; teori komentar penonton adalah bahan seri yang berharga. **Minus:** permukaan risiko reputasi tertinggi dari semua kandidat; ketergantungan API komentar tiga platform yang berbeda-beda; kebijakan balasan (nada, hal yang tidak boleh dijanjikan) harus disetujui user lebih dulu (Perlu Keputusan).
- **Pemicu terukur:** > 50 komentar/minggu berkelanjutan di semua kanal, ATAU waktu baca komentar manual user > 30 menit/hari, DAN kebijakan balasan sudah disetujui user.
- **Rekomendasi: TIDAK PERLU** (agen otonom) — nilai ulang hanya sebagai fungsi draf sesudah peluncuran bila pemicu terpenuhi.

---

## 4. Kandidat yang dipertimbangkan dan DITOLAK

| Kandidat | Alasan penolakan |
|---|---|
| Agen Keamanan/Rahasia (penjaga kredensial) | Kredensial adalah urusan arsitektur (RLS, service_role, vault), bukan agen. Agen yang memegang akses rahasia justru memperbesar permukaan serangan. Pengawasan keamanannya sudah menjadi bahan audit R&D. |
| Agen Meta-Verifier runtime (penilai para penilai, berjalan harian) | Duplikasi outer loop R&D yang memang sudah menugaskan konsistensi penilai (GAG-QC) pada audit berkala. Penilai runtime kedua menambah biaya & kebingungan wewenang tanpa independensi baru. |
| Agen Eksperimen A/B mandiri | `growth-analyst` sudah memikul disiplin hipotesis (keep/discard ≥5 post) + skill experimental-design/statistical-power. Memisahkannya menambah serah-terima tanpa kemampuan baru. |
| Agen Scout Tren terpisah dari Research Brief | `research-brief` sudah pemilik riset premis dengan Google Search Grounding. Pemisahan = edge palsu baru (pelanggaran semangat Uji Edge). |
| Agen Penerjemah/Lokalisasi | Konten berbahasa Indonesia untuk penonton Indonesia; tidak ada bukti permintaan pasar bahasa lain. Dibuka lagi hanya bila user memutuskan ekspansi. |
| Agen Spesialis Caption/SEO | Caption adalah tugas `social-media-officer` (dari `caption_sosmed` final) dan jam tayang adalah tugas `growth-analyst`. Tidak ada celah terbukti. |
| Agen Backup/Pemulihan | Backup adalah cron infrastruktur deterministik (dump database, arsip Drive) — masuk daftar cek operasional Fase 3, bukan identitas agen. |
| Agen Penasihat Hukum | Pemeriksa Kepatuhan (Kandidat 3) menandai risiko; putusan hukum tetap manusia. Agen "pengacara" akan memberi otoritas palsu. |
| Agen Prompt Engineer | Penyetelan prompt adalah swabelajar tingkat-a tiap agen + tulis-balik R&D (Lapis S). Identitas terpisah mengaburkan kepemilikan wilayah. |

---

## 5. Temuan sampingan (di luar peta, untuk ronde desain)

**`publish_logs.platform` belum memuat Threads.** Skema Fase 1 (`supabase/schema.sql`) membatasi `platform IN ('instagram','tiktok')`, padahal `social-media-officer` sudah bertugas menerbitkan ke Threads dan checklist Fase 2 sudah menyiapkannya. Baris log Threads akan ditolak database pada hari pertama Fase 3, dan pemantauan publikasi (termasuk Ops Guardian) akan buta terhadapnya. Karena skema adalah anchor A7, perbaikannya adalah **Perlu Keputusan** — dicatat di sini sebagai bahan ronde desain pra-Fase-3, tidak diubah oleh dokumen ini.

---

## 6. Sumber eksternal

1. *Guardian Agents: The Emerging Discipline of Agents That Watch Agents* — HackerNoon (taksonomi Gartner: Reviewers, Monitors, Guardrails; proyeksi guardian agent 10–15% pasar agentic AI pada 2030; amplifikasi halusinasi antar-agen). https://hackernoon.com/guardian-agents-the-emerging-discipline-of-agents-that-watch-agents
2. *How to Build a Self-Healing AI Agent System: Lessons from 70+ Production Bugs* — DevPlaybook (deteksi stall pipeline, pemantauan laju bakar anggaran, cek lahir dari insiden produksi nyata). https://devplaybook.cc/blog/how-to-build-ai-agent-self-healing-system/
3. *Cost controls: budgets, metering, and per-task attribution* — LLM Digest (pengukuran per tugas adalah fondasi; batas keras di jalur eksekusi; kontrol membatasi biaya, bukan menurunkannya). https://www.llm-digest.com/topic/cost-controls
4. *AI Agent Governance Framework for Cost Control* — nOps (anggaran berjenjang: peringatan → pelambatan/penurunan model → berhenti; anggaran butuh pemilik bernama). https://www.nops.io/blog/ai-agent-governance/
5. *Agentic FinOps: Autonomous AI Cost Governance* — TMLS (Gartner: >40% proyek agentic AI dibatalkan sebelum akhir 2027, biaya membengkak termasuk sebab utama; biaya per tugas sebagai KPI). https://www.tmls.nyc/research/agentic-finops
6. *Pre-Publish Compliance Check for AI Content via MCP* — AuditSocials (pola pemeriksaan pra-terbit: aturan pola deterministik + penalaran AI atas kebijakan platform yang hidup; temuan bertingkat keyakinan). https://www.auditsocials.com/blog/pre-publish-compliance-check-ai-content-workflows-mcp-model-context-protocol-2026
7. *Pre-flight creative and compliance QA* — DoneThat (pengklasifikasi menandai, manusia memutuskan; aturan harus berversi & berpemilik; jangan mengarang nilai lulus saat aturan belum terdefinisi). https://donethat.ai/ai-adoption/marketing/launch/pre-flight-creative-and-compliance-qa
8. *TikTok Community Guidelines — Policies & engagement overview* — TikTok (konten shocking/graphic, kelayakan For You feed, kewajiban label AIGC untuk penggambaran realistis, toleransi-nol bunuh diri). https://www.tiktok.com/safety/en/policies-and-engagement/overview?_d=f6h12am0f16kka&_svg=1&share_app_id=1233&share_iid=7708278489590728466&share_link_id=9ecffbb5-73e0-4c08-80bb-86f5d6e673e&share_region=BD&social_share_type=4&timestamp=1795321437&ug_btm=b0813%2Cb0813&ugbiz_name=UNKNOWN&utm_campaign=client_s
9. *How to keep characters consistent in an AI-written novel* — Scribistiq (uji 20 bab: fakta bible bertahan, fakta karangan-ditengah bergeser; pemeriksa kontinuitas gagal total sampai ekstraksi fakta tetap berkutipan diperbaiki, lalu menemukan 4/5 masalah). https://www.scribistiq.com/guides/ai-novel-continuity
10. *How to Create an AI Book Series That Stays Consistent* — Gamibooks (series bible sebagai rujukan terkendali; pisahkan fakta tetap dari fakta berubah; daftar benang terbuka vs terjawab). https://www.gamibooks.com/blog/how-to-create-an-ai-book-series-with-consistent-characters-tone-and-story
11. *How to Automate Social Media (Without Going Quiet)* — automationsocialmedia.com (otomatiskan distribusi, bantu produksi, jaga percakapan tetap manusia; aturan platform menargetkan engagement otomatis). https://automationsocialmedia.com/
12. *Auto Comment* — Moimobi Glossary (alur komentar otomatis yang lebih aman: antrean moderasi, template disetujui, batas laju, log, akuntabilitas manusia). https://www.moimobi.com/en/resources/glossary/auto-comment
13. *Social media automation: what to automate in 2026* — Postify (yang aman diotomatisasi lewat API resmi: penjadwalan & balasan yang diminta pengguna; yang dilarang: engagement tak diminta). https://postify.tech/blog/social-media-automation

---

## 7. Delta panel Space "Agen & Skill Masa Depan" (untuk jalur Frontend QA — dokumen ini TIDAK mengubah Space)

Panel saat ini menyebut tiga calon: Continuity Editor, Compliance/Policy Checker, Finance/Cost Controller. Agar selaras dengan peta ini, panel perlu:

1. **Tambah Kandidat 0 — Story Architect** dengan status **DIPUTUSKAN (user, 2026-12-03)** dan keterangan "masuk ronde desain pra-Fase-3" (panel saat ini tidak memuatnya sebagai keputusan selesai).
2. **Tambah Ops Guardian / Penjaga Operasional** (belum ada di panel) — status GERBANG FASE 3, model "kode murni + Flash-Lite".
3. **Ubah status Continuity Editor** dari "calon agen" menjadi dua baris: fungsi dasar (buku fakta + sub-cek QC) = "masuk ronde desain pra-Fase-3 (di dalam Arsitek)"; agen mandiri = "SESUDAH PELUNCURAN, bersyarat pemicu (≥2 seri / ≥12 part / ≥1 kontradiksi terbit)".
4. **Ubah status Compliance/Policy Checker** menjadi "SESUDAH PELUNCURAN — pemicu: autopilot penuh / tindakan penegakan platform / ≥2 cerita sensitif saat kalibrasi", model "kode + Hydrogen".
5. **Ubah Finance/Cost Controller** dari "calon agen" menjadi **"DITOLAK sebagai agen mandiri — fungsi dilebur ke Ops Guardian (hitung) + audit R&D (nilai)"**, dengan pemicu tinjau ulang > Rp 405.000/bulan.
6. **Tambah Community/Engagement** dengan vonis "TIDAK PERLU (otonom) — maksimal bentuk draf + persetujuan manusia, bersyarat >50 komentar/minggu + kebijakan balasan user".
7. **Tambah bagian "Dipertimbangkan & Ditolak"** (daftar Bagian 4 dokumen ini) bila panel mendukungnya, agar penolakan tercatat dan tidak diusulkan ulang tanpa bukti baru.
8. Selaraskan label model panel dengan `model_routing` di `agents.json` (rujukan otoritatif) — mis. jangan lagi menampilkan placeholder Fase 1 ("gemini-pro") sebagai rute berlaku.

---

## 8. Daftar Perlu Keputusan yang lahir dari peta ini

1. **Ops Guardian** sebagai node pendukung baru (piagam + daftar cek + batas read-only) — aktif di gerbang Fase 3.
2. **Buku fakta seri** sebagai artefak resmi Arsitek: bentuk penyimpanannya (skema baru/kolom baru = menyentuh A7) + kewajiban ekstraksi fakta pasca-APPROVED.
3. **Perbaikan `publish_logs.platform`** agar memuat `'threads'` (temuan Bagian 5; menyentuh anchor A7).
4. **Compliance/Policy Checker**: waktu aktivasi mengikuti pemicu Bagian 3.3; penambahan kunci catatan kepatuhan (skema/`qc_notes`) bila ia dibangun — termasuk kaitannya dengan PK-RUTE-01 (kriteria vision "grafis/mengejutkan").
5. **Community drafter** (bukan agen): hanya bila pemicu volume terpenuhi DAN kebijakan balasan disetujui user.
6. Penolakan Finance/Cost Controller sebagai agen mandiri (Bagian 3.4) — cukup dicatat sebagai keputusan desain R&D yang dilaporkan; dibuka lagi hanya oleh pemicunya.

*— Akhir dokumen. Pemetaan ini adalah usulan R&D; tidak ada satu pun kandidat (selain #0 yang sudah diputuskan user) yang berlaku sebelum keputusan user atas butir-butir Bagian 8.*
