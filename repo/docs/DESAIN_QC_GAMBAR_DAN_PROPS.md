# Desain: QC Gambar Pendukung + Putaran Belajarnya, dan Voice Note & Props Realisme

**Tanggal:** 3 Desember 2026
**Sumber arahan:** perintah user 2026-12-03 23:51 WIB — (A) apakah gambar
pendukung buatan AI (foto bukti di dalam chat dan foto profil tokoh) punya
penilaian/QC sendiri supaya generasinya makin realistis dari hari ke hari,
dan (B) voice note dump sebagai alat cerita formal (bubble VN tidak bisa
diputar — tidak ada sistem TTS dan carousel adalah gambar diam; fungsinya
realisme dan alur), plus konteks props realisme seperlunya.
**Status:** **DIRATIFIKASI sebagian besar oleh WP-2 Pra-Fase-3
(2026-12-05, otorisasi penuh user)** — butir QC gambar, aturan vision
(PK-RUTE-01), cek VN-1..VN-4 AKTIF, taksonomi GAG-GAM + metrik
M12/M13, kunci `image_qc`, dan rumah buku fakta seri kini berlaku
(lihat status per butir di Bagian 5). Butir yang masih Perlu
Keputusan terpisah ditandai apa adanya di Bagian 5.
**Penanggung jawab:** Visual Authenticity QC (pemilik semua bagian desain
QC) bersama piagam Chat Writer / fungsi Arsitek Cerita (pemilik bagian
alat cerita), dikoordinasikan Agen R&D.
**Delegasi:** Muse (Orchestrator/koordinator) → desain ini.

---

## Ringkasan jawaban untuk user

- **Item A:** QC gambar **sudah ada sebagian** — foto bukti dinilai Visual
  QC sesudah render (satu cek keras "foto terlihat AI" + satu komponen
  skor realisme foto 25/100 di skor slide). Tetapi **belum ada**: rubrik
  skor khusus per gambar, gerbang khusus foto profil, taksonomi kelas
  cacat gambar, dan agregasi pembelajaran prompt yang terstruktur.
  Dokumen ini merancang keempatnya sebagai **sub-gate QC Gambar
  Pendukung** milik Visual Authenticity QC.
- **Item B:** tipe pesan `voice_note` **sudah ada di kontrak** lengkap
  dengan metadata durasinya — tidak perlu perubahan skema untuk VN.
  Yang belum ada: aturan pakai VN sebagai alat cerita yang tertulis
  rinci, dan cek visual khusus bubble VN. Keduanya dirancang di sini.
  Beberapa props saudara (share lokasi, label "Diteruskan", bubble
  dokumen) belum ada di kontrak — penambahannya adalah Perlu Keputusan
  tersendiri (Bagian 5).

---

## Bagian 1 — Audit: apa yang sudah ada vs apa yang belum

### 1.1 Foto bukti (`visual-evidence` → bubble `image`)

| Aspek | Sudah ada | Belum ada |
|---|---|---|
| Aturan prompt | Kata kunci wajib + kata terlarang (D-03), aturan per niche, uji pantulan pemotret — semua di piagam Visual Evidence | — |
| Penilaian hasil | Cek keras #9 Visual QC: foto bergaya terlarang (sinematik, bokeh, 8k, watermark, stok foto) = FAIL; komponen skor "Realisme foto bukti" 25/100 pada skor slide (ambang slide ≥ 90, anchor A5) | Rubrik skor **per gambar** (yang dinilai hari ini adalah slide utuh, bukan gambarnya sendiri); penilaian **sebelum** render (hari ini cacat gambar baru ketahuan sesudah render penuh terbakar) |
| Umpan balik | Jalur PROBLEM_REPORT Visual QC → Visual Evidence sudah ada; Visual Evidence mencatat tingkat penolakan per jenis adegan/pola prompt dan jumlah generasi per foto | Kelas cacat gambar yang bernama & terhitung lintas cerita; agregasi berkala yang mengubah kegagalan menjadi perbaikan prompt terukur |
| Model | Visual Evidence = satu-satunya pemakai model gambar (Nano Banana/Imagen); penilaian semantik foto oleh Visual QC memakai penilaian vision (lihat catatan PK-RUTE-01 di Bagian 5) | — |

### 1.2 Foto profil tokoh

| Aspek | Sudah ada | Belum ada |
|---|---|---|
| Keberadaan aset | Foto profil dibuat **sekali per tokoh**, disimpan sebagai aset, dipakai ulang semua part/cerita (keputusan rute model; contoh nyata: aset avatar Dito di `output/thefake_assets/`) | Agen pemilik yang ditunjuk untuk membuat & menilai foto profil (hari ini dibuat manual/ad-hoc); gerbang kualitas foto profil; peta tertulis tokoh → berkas aset |
| Kontrak | `device_config` memuat `contact_name` + `contact_status` | Field identitas foto profil di kontrak (tidak ada `profile_photo_id`); tidak ada pemeriksaan "orang yang sama" bila suatu hari foto profil tokoh diganti |

### 1.3 Putaran belajar (Lapis S)

Sudah ada dan dipakai desain ini apa adanya: 5 kelas kegagalan
`GAG-KON/REN/QC/SIS/KOM`, aturan pola sama ≥ 3x → proposal cek permanen,
registri sebagai rekap berkala R&D dari log yang ada (bukan tabel baru),
metrik M1–M11 (M5 = tingkat lolos pertama Visual QC), aturan rollback,
dan larangan menghapus catatan kegagalan. Yang belum ada: sub-kelas
cacat khusus gambar dan metrik khusus gambar.

### 1.4 Voice note & props

| Prop | Status di kontrak (`contracts/script-schema.json`) |
|---|---|
| `voice_note` | **ADA** — lihat audit persis di Bagian 4.1 |
| `deleted` ("Pesan ini telah dihapus") | ADA (kontrak A-05: isi asli tidak pernah disimpan) |
| `missed_call` (`call_type: voice/video` + label) | ADA |
| Kutip balasan (`reply_to`, termasuk mengutip VN & foto) | ADA (properti pesan, bukan tipe tersendiri) |
| `date_divider` | ADA |
| Share lokasi (bubble peta) | **BELUM ADA** |
| Label "Diteruskan" (forwarded) | **BELUM ADA** |
| Bubble dokumen/file (mis. "laporan.pdf") | **BELUM ADA** |
| Stiker | **BELUM ADA** |
| Kartu kontak (vCard) | **BELUM ADA** |
| Bubble panggilan terjawab (yang ada hanya tak terjawab) | **BELUM ADA** |

Penilaian hasil render VN: kedua renderer menegakkan `duration_seconds`
(D-01) dan menggambar waveform + durasi; uji TheFake 2026-12-01 lulus
(waveform, ikon play, mic hijau, durasi tepat 0:07, visual saja).
`tools/visual_qc.py` **tidak** punya cek khusus VN, dan piagam Visual QC
tidak punya cek keras khusus VN (cek ikon #8 dan centang #7 berlaku umum).

---

## Bagian 2 — Desain sub-gate QC Gambar Pendukung (Item A)

**Pemilik:** Visual Authenticity QC. **Objek nilai:** gambarnya sendiri
(foto bukti & foto profil), dinilai **pada level aset, sebelum gambar
masuk paket render** — melengkapi, bukan menggantikan, cek keras #9 dan
komponen realisme foto yang menilai slide hasil render. Alasannya:
cacat gambar yang tertangkap di level aset menghemat percobaan render
(anggaran render ulang maks 2) dan memberi Visual Evidence umpan balik
yang murni soal gambar, tidak tercampur cacat slide.

Sub-gate berjalan untuk **setiap** gambar pendukung baru, apa pun
sumbernya — dibuat manual selama simulasi free tier, atau lewat API di
Tier 1. Penilaian menempel pada berkas hasil, bukan pada cara
membuatnya, jadi putaran belajarnya utuh di kedua rezim.

### 2.1 Rubrik foto bukti — cek keras (satu gagal = gambar ditolak, regenerasi)

1. **Watermark/label generator terlihat** di gambar.
2. **Anatomi rusak pada subjek yang terlihat jelas** — wajah meleleh,
   mata/gigi menyatu, tangan/jari berlebih atau menyatu — pada bagian
   yang memang terlihat penonton (bukan bayangan samar di tepi frame).
3. **Teks ngawur yang mengundang dibaca** — tulisan pada area fokus
   (papan, struk, layar, label) terbaca sebagai huruf acak/tidak
   bermakna. Teks latar yang memang buram karena kompresi tidak
   termasuk.
4. **Gagal uji pantulan pemotret** — anomali/detail bukti bisa
   dijelaskan sebagai pantulan/bayangan pemotret sendiri (aturan yang
   sudah berlaku di piagam Visual Evidence, diangkat jadi cek keras
   level aset).
5. **Kadar anomali salah untuk mistis** — sosok/wajah/efek horor
   eksplisit (melanggar aturan niche: anomali wajib sangat samar).
6. **Isi bertabrakan dengan klaim naskah** — mis. foto diklaim ruangan
   kosong tetapi ada orang jelas di dalamnya, atau objek bukti yang
   dijanjikan brief tidak ada sama sekali.

### 2.2 Rubrik foto bukti — skor 0–100 (sesudah semua cek keras lolos)

Jangkar penilaian mengikuti pola Quality Gate: 95 = tanpa cacat
terdeteksi, 85 = cacat minor saja, 70 = cacat nyata terlokalisasi,
50 = cacat sistemik pada komponen itu.

| Komponen | Bobot | Yang dinilai |
|---|---:|---|
| Realisme jepretan HP | 30 | Noise ISO, sedikit blur gerak, framing miring wajar, cahaya ambient tidak rata — terasa seperti jepretan HP mid-range terburu-buru yang terkompresi WA, bukan karya AI/stok |
| Kesesuaian konteks & setting | 25 | Setting Indonesia sehari-hari (lantai keramik, saklar lokal, kursi plastik, meja HPL, lampu neon putih dingin/tungsten redup) dan cocok dengan adegan di `image_brief_id` |
| Konsistensi dengan naskah | 20 | Objek bukti yang dijanjikan benar-benar ada & terlihat; sudut pandang masuk akal sebagai foto yang diambil tokoh itu pada momen itu |
| Kebersihan artefak halus | 15 | Tepi benda, tangan samar, tekstur latar, teks latar yang tidak fokus — tidak ada sisa artefak generasi yang mengganggu |
| Kesesuaian komposisi bubble | 10 | Subjek aman dari crop bubble WA (mode "Original"), objek kunci tidak mepet tepi, caption tetap terbaca di atas gambar |

**Pita keputusan (USULAN — ambang baru, Perlu Keputusan #1):**
skor ≥ 85 → LOLOS, gambar boleh masuk paket render; 70–84 →
REGENERASI TERARAH (satu kali regenerasi dengan catatan perbaikan
prompt spesifik per komponen yang jatuh); < 70 → TOLAK (regenerasi
penuh dari brief; dua kali berturut < 70 untuk brief yang sama =
eskalasi PROBLEM_REPORT ke Chat Writer bahwa brief-nya mungkin tidak
bisa dihasilkan realistis). Anggaran gambar A6 (maks 2 gambar/cerita)
**tidak** berubah: regenerasi dihitung di dalam anggaran generasi
Visual Evidence yang sudah ada, bukan anggaran baru.

### 2.3 Gerbang foto profil — lebih ketat, satu kali per tokoh

Foto profil adalah aset permanen: dibuat sekali, tampil di header
setiap slide setiap part. Karena itu gerbangnya **cek keras semua**
(tidak ada pita skor):

1. Wajah jelas terlihat, masuk akal, tanpa distorsi anatomi apa pun.
2. Kesesuaian dengan brief tokoh: rentang usia, jenis kelamin, dan
   penampilan sehari-hari Indonesia sesuai deskripsi tokoh.
3. Bukan wajah orang nyata yang bisa dikenali publik (bukan selebritas,
   bukan foto stok berwajah jelas).
4. Terasa seperti foto profil WA sungguhan: kualitas wajar (boleh
   sedikit terkompresi — terlalu tajam/mengkilap justru mencurigakan),
   latar keseharian, bukan potret studio.
5. Aman crop lingkaran header pada semua ukuran tampil.

**Aturan konsistensi identitas (mengikat begitu gerbang ini disahkan):**
kemunculan berikutnya selalu memakai **berkas aset yang sama** —
konsistensi dijaga oleh pemakaian ulang aset, bukan penilaian ulang.
Foto profil BARU untuk tokoh yang sudah punya foto kanonis (mis. beat
cerita "dia ganti foto profil") wajib lolos **cek orang-yang-sama**:
penilaian vision membandingkan wajah terhadap foto kanonis; dinilai
orang berbeda = FAIL keras. Peta tokoh → berkas foto kanonis dicatat
di buku fakta seri (artefak Arsitek yang prinsipnya sudah disetujui
user) — lihat Perlu Keputusan #6 untuk alternatif pencatatan di
kontrak.

### 2.4 Format catatan hasil

Hasil sub-gate dicatat per gambar: `image_id`, sumber (`manual` /
`api`), versi prompt, verdict, skor + rincian komponen, dan kode cacat
(Bagian 3) bila gagal. Penampungnya mengikuti konvensi yang ada:
ringkasan per cerita di `stories.qc_notes` — kunci baru yang diusulkan
`image_qc` (mengubah konvensi B-14 → Perlu Keputusan #2); rincian per
kejadian tetap hidup di `agent_run_logs` + daftar `defects`, sesuai
sumber registri Lapis S yang sudah ada (bukan tabel baru).

---

## Bagian 3 — Putaran belajar gambar (Item A, lanjutan)

### 3.1 Kelas cacat gambar (usulan sub-kelas registri)

Kegagalan gambar dicatat sebagai gejala `GAG-REN` dengan akar di
Visual Evidence, ditambah kode rinci `GAG-GAM-xx` berikut (penambahan
taksonomi registri — lihat Perlu Keputusan #4 soal penampungannya):

| Kode | Kelas cacat | Contoh |
|---|---|---|
| `GAG-GAM-01` | Artefak anatomi | Jari berlebih, wajah meleleh, gigi menyatu |
| `GAG-GAM-02` | Teks ngawur | Tulisan struk/papan terbaca huruf acak |
| `GAG-GAM-03` | Wajah tidak konsisten | Tokoh sama terlihat orang berbeda antar kemunculan / vs foto kanonis |
| `GAG-GAM-04` | Konteks setting meleset | Perabot/saklar/kendaraan/papan tanda bukan keseharian Indonesia, atau tidak cocok brief |
| `GAG-GAM-05` | Gaya terlalu AI | Sinematik, bokeh, terlalu tajam, watermark — gaya terlarang lolos dari prompt |
| `GAG-GAM-06` | Kadar anomali salah | Terlalu eksplisit (mistis) atau terlalu samar sampai Detail Detektif hilang |
| `GAG-GAM-07` | Pantulan pemotret | Anomali bisa dijelaskan sebagai pantulan pemotret |
| `GAG-GAM-08` | Komposisi bubble buruk | Subjek terpotong crop, objek bukti keluar frame efektif |

### 3.2 Alur belajarnya (mengikuti Lapis S apa adanya)

1. **Catat** — setiap penilaian sub-gate (lolos maupun gagal) tercatat
   dengan kode cacat + skor per komponen (Bagian 2.4). Kegagalan tidak
   pernah dihapus (aturan registri Bagian 2.3 dokumen induk).
2. **Agregasi** — rekap berkala R&D (audit ringan mingguan, mekanisme
   registri yang sudah ada) menghitung per jendela: histogram kode
   `GAG-GAM-*`, skor rata-rata per komponen, tingkat hard-fail.
3. **Konversi jadi perbaikan** — pola yang sama ≥ 3x memicu kewajiban
   proposal cek permanen (aturan Lapis S Bagian 2.2), jalurnya:
   - Perbaikan **kebiasaan prompt** di dalam daftar kata wajib/terlarang
     yang sudah ada (urutan, penekanan, struktur brief) → tingkat
     (a)/(b), pemilik Visual Evidence, diumumkan lewat LEARNING_SHARE.
   - Perubahan **daftar kata wajib/terlarang itu sendiri** → bukan
     tingkat (a) menurut piagam Visual Evidence; naik sebagai usulan
     (b)/(c) seperti aturan yang sudah berlaku.
   - Cek permanen baru di piagam Visual QC atau di `visual_qc.py` →
     menyentuh A5/A3 → DECISION_NEEDED (Perlu Keputusan #3 mencakup
     gelombang pertamanya).
4. **Ukur** — metrik khusus gambar (USULAN menambah ke tabel metrik
   Lapis S → Perlu Keputusan #4):
   - **M12** — skor realisme gambar rata-rata per jendela (7 hari /
     minimal 20 gambar; di bawah itu dibaca sebagai observasi).
   - **M13** — tingkat hard-fail gambar per 20 gambar.
   Arah baik: M12 naik dan M13 turun antar jendela **tanpa**
   melonggarkan ambang atau cek keras mana pun (aturan anti-Goodhart
   Lapis S berlaku penuh: skor naik karena penilai melunak adalah
   temuan `GAG-QC`, bukan keberhasilan). Perbaikan prompt yang
   metriknya menurun di jendela pembanding masuk aturan rollback
   Lapis S Bagian 4.3.
5. **Peninjau agregat** — R&D pada audit berkala (pemilik outer loop),
   dengan Visual QC sebagai pemilik data penilaian dan Visual Evidence
   sebagai pemilik tindak lanjut prompt. Ringkasannya masuk Laporan
   Swabelajar ke user seperti pembelajaran lain.

### 3.3 Catatan rezim sumber gambar

- **Free tier / simulasi:** gambar dibuat manual (seperti aset avatar
  yang sudah ada). Sub-gate tetap menilai berkas hasilnya; catatan
  diberi sumber `manual` agar data belajar tidak hilang dan bisa
  dibandingkan dengan era API.
- **Tier 1:** generasi lewat API oleh Visual Evidence; sub-gate,
  kelas cacat, dan metriknya identik. Perbandingan M12/M13 antar
  rezim adalah bukti terukur untuk menilai apakah generasi API
  benar-benar lebih baik dari jalur manual — bukan asumsi.
- **Sumber Hugging Face (DIRATIFIKASI WP-2; rumah resminya di piagam
  `agents/visual-evidence.md` — pilihan penempatan WP-2 karena daftar
  ini mengikat pekerjaan Visual Evidence sehari-hari):** jalur manual
  HF berlabel sumber `manual-hf`, daftar putih lisensi **Apache 2.0
  SAJA** — FLUX.1-schnell, FLUX.2 [klein] 4B, Qwen-Image,
  Z-Image-Turbo. **DIBLOKIR untuk output terbit:** seluruh keluarga
  FLUX [dev] dan PuLID.

---

## Bagian 4 — Voice note & props realisme (Item B)

### 4.1 Audit kontrak: voice note SUDAH ADA (persisnya)

Di `contracts/script-schema.json`, `$defs.message`:

- `type` adalah enum: `["text", "image", "deleted", "missed_call",
  "voice_note", "date_divider"]` — `voice_note` adalah tipe resmi.
- Cabang `allOf` untuk `voice_note` mewajibkan: **`sender`,
  `timestamp`, `duration_seconds`**.
- `duration_seconds`: integer, `minimum: 1`, deskripsi persisnya
  *"Durasi voice note dalam detik, khusus type=voice_note."*
- Field opsional yang sah untuk VN: **`waveform`** (array angka 0–1,
  amplitudo; renderer membuat default bila absen), **`reply_to`**
  (VN bisa dikutip pesan lain dan bisa mengutip), dan **`read_status`**
  (tidak dilarang untuk VN — yang dilarang membawanya hanya
  `missed_call`).
- Penegakan sudah berjalan: kedua renderer menolak VN tanpa
  `duration_seconds` (D-01); uji negatif schema memuat skenario itu;
  KAS-001 memakainya nyata (pesan m44, 7 detik, dikutip balik dengan
  pratinjau "Pesan suara (0:07)"); uji TheFake 2026-12-01 membuktikan
  render visualnya (waveform, play, mic hijau, durasi tepat).

**Kesimpulan: TIDAK perlu perubahan skema untuk voice note.** Yang
kurang bukan kontraknya, melainkan aturan pakai tertulis (4.2) dan
cek visual khusus (4.4).

### 4.2 Aturan pakai voice note (untuk piagam Chat Writer / Arsitek)

Prinsip penopang: **VN adalah tekstur, bukan pembawa isi.** Pembaca
carousel tidak bisa mendengar apa pun — bubble VN meyakinkan pembaca
bahwa chat ini asli dan menyampaikan *emosi* pengirimnya (panik,
malas mengetik, berbisik, menangis), bukan informasi.

1. **Kapan dipakai:** di puncak emosi atau urgensi — tokoh terlalu
   panik/takut/terburu-buru untuk mengetik, atau justru menghindari
   mengetik (sedang bersembunyi, sedang menyetir, tidak mau ada
   tulisan yang tertinggal). VN tanpa alasan emosional terasa tempelan.
2. **Kuota lembut (aturan piagam, bukan gerbang):** paling banyak
   1–2 VN per part; tidak pada dua slide berurutan; tidak di slide 1
   (pembaca belum kenal suara tokohnya — bangun dulu lewat teks).
3. **Durasi realistis:** VN harian umumnya 3–20 detik. Dump panik
   boleh 30–60 detik. Di atas 60 detik langka dan harus disengaja
   (ceramah/penjelasan panjang memang karakter orang tertentu). Klaim
   dialog tentang isi VN wajib muat dalam durasinya — patokan yang
   sudah ada di piagam Writer: ±2–3 kata per detik (VN 7 detik ≈
   maksimal ±15 kata).
4. **ATURAN REVEAL (keras di level naskah):** VN **tidak pernah**
   menjadi satu-satunya pembawa reveal atau fakta kritis plot. Fakta
   wajib mendarat juga di bubble teks — sebelum VN (penyiapan) atau
   sesudahnya (reaksi/pengakuan). KAS-001 adalah pola bakunya: isi VN
   tidak pernah terdengar pembaca; twist-nya dibawa teks *"vn itu
   bukan suara kamu"* dan pengakuan teks sesudahnya. Bila satu-satunya
   "bukti" cerita adalah isi VN, cerita itu cacat desain.
5. **Pola-pola sah:**
   - **VN + susulan teks** — pengirim atau penerima menindaklanjuti
     dengan teks ("dengerin vn gua", atau reaksi atas VN barusan);
     teksnya yang membawa fakta.
   - **VN tak terjawab** — VN berstatus `read` tetapi tak dibalas
     (ketegangan: lawan membaca, mendengar, lalu diam), atau ekor
     `delivered` di akhir part sebagai gantungan.
   - **VN dump seri** — 2–3 VN pendek beruntun dari tokoh panik,
     diselingi teks pendek lawan ("bay?", "jawab dulu") — dump
     adalah rangkaian dalam satu slide/momen, bukan kebiasaan
     sepanjang part (tetap tunduk kuota butir 2 dihitung per momen
     dump sebagai satu pemakaian).
   - **VN dikutip untuk konfrontasi** — `reply_to` ke VN lama dengan
     pratinjau "Pesan suara (0:XX)" ("trs yg kirim vn ini siapa").
6. **Riwayat percakapan:** VN di `conversation_history` hanya yang
   mundane (sesuai aturan riwayat; Quality Gate sudah menolak VN
   mencurigakan di riwayat sebagai pembocor twist).
7. **Centang VN** mengikuti hukum centang monoton yang sama dengan
   teks. Catatan kejujuran: WA asli membedakan status "sudah diputar"
   (mic berubah warna) dari sekadar terbaca; kontrak tidak punya
   field itu dan renderer mendekatinya lewat `read_status` — ini
   pendekatan yang diterima, bukan hal yang diusulkan berubah.

### 4.3 Audit props saudara — mana yang layak jadi alat cerita

Prinsip sama dengan VN: prop yang tidak bisa "dibuka" pembaca adalah
**tekstur, bukan pembawa isi** — fakta plot tetap wajib mendarat di
teks. Penilaian kelayakan (penambahan apa pun ke kontrak = Perlu
Keputusan #5, karena kontrak adalah anchor A1):

| Prop | Status | Nilai tekstur | Rekomendasi |
|---|---|---|---|
| Share lokasi | Belum ada | **Tinggi** — "shareloc" sangat khas chat Indonesia; bubble peta + label tempat langsung terasa asli; kuat untuk beat "aku di sini" / bukti posisi tokoh | Calon tambah prioritas 1 — tipe pesan baru + render peta statis sederhana |
| Label "Diteruskan" | Belum ada | Sedang-tinggi — properti kecil di atas bubble; menandai gosip/bukti yang diteruskan antar tokoh, sangat WA | Calon tambah prioritas 2 — properti pesan, bukan tipe baru; murah |
| Bubble dokumen/file | Belum ada | Tinggi untuk `drama_detektif` — "laporan.pdf", "rekaman_cctv.mp4" sebagai bukti yang berpindah tangan; isinya tak bisa dibuka pembaca = tekstur murni | Calon tambah prioritas 3 — tipe baru, render sederhana (ikon + nama file + ukuran) |
| Panggilan terjawab | Belum ada (hanya `missed_call`) | Sedang — bubble "Panggilan suara • 12:34" membuktikan dua tokoh benar-benar bicara; berguna sebagai bukti alibi | Calon tambah prioritas 4 — varian dari `missed_call` (label/status baru) |
| Stiker | Belum ada | Rendah-sedang — stiker memang khas, tetapi gaya gambar stiker yang tidak konsisten mudah terasa tempelan dan berisiko menabrak realisme | Tunda — nilai ulang bila mesin render membuktikan dukungan rapi |
| Kartu kontak | Belum ada | Rendah — jarang menentukan beat cerita pada niche ini | Tidak diusulkan sekarang |

### 4.4 Cek visual khusus bubble voice note (usulan untuk Visual QC)

Cek keras baru — **DIRATIFIKASI WP-2: keempatnya berstatus AKTIF
sebagai cek keras** (satu gagal = FAIL pada slide terkait), bukan
lagi cek pengamatan:

- **VN-1 Waveform tampil** — bubble VN dirender dengan gelombang
  waveform yang terlihat (bukan bubble kosong, bukan bubble teks),
  beserta ikon play.
- **VN-2 Durasi cocok persis** — label durasi pada render sama dengan
  format `duration_seconds` naskah (7 → "0:07"; 43 → "0:43").
- **VN-3 Sisi & indikator mic konsisten** — bubble di sisi yang benar
  menurut `sender` (me = keluar/kanan, them = masuk/kiri); indikator
  mic tampil dengan warna konsisten terhadap status baca/putar yang
  dinyatakan `read_status` naskah.
- **VN-4 Bukan tempelan** — VN bukan hasil tempelan eksternal pada
  mesin yang tidak mendukungnya (sudah tercakup cek keras #11 untuk
  HeyFake; cek ini menegaskan pasangan positifnya untuk semua mesin).

Catatan kejujuran teknis: VN-2 paling mudah dikodifikasi kelak, tetapi
membaca label durasi dari piksel butuh OCR — untuk sekarang keempatnya
adalah cek penilaian vision/manual di meja Visual QC, bukan cek
terprogram `visual_qc.py`.

---

## Bagian 5 — Status keputusan (diperbarui WP-2, 2026-12-05)

1. **DIRATIFIKASI (WP-2) — Ambang sub-gate gambar baru** — rubrik
   Bagian 2.2 dengan pita ≥ 85 lolos / 70–84 regenerasi terarah /
   < 70 tolak, dan gerbang foto profil serba-keras Bagian 2.3 kini
   berlaku (anchor A5 v1.1 mencatat ambang image_qc >= 85).
2. **TERWUJUD (WP-1) — Kunci `image_qc` di `stories.qc_notes`** —
   konvensi kini 4 kunci (`text_qc`/`hook_qc`/`image_qc`/`visual_qc`),
   dikunci constraint skema WP-1; hasil sub-gate gambar punya rumah
   resmi di Mission Control.
3. **DIRATIFIKASI (WP-2) — Cek keras VN-1 s.d. VN-4 AKTIF** sebagai
   cek keras Visual QC (dari status cek pengamatan); anchor A5 v1.1
   sudah mencatatnya. Kodifikasi mekanis di `visual_qc.py` mengikuti
   pekerjaan alat terpisah (anchor A3).
4. **DIRATIFIKASI (WP-2) — Taksonomi `GAG-GAM-*` + metrik M12/M13
   masuk dokumen induk Lapis S** — kini sub-kelas resmi registri
   (Bagian 2.1.1) + metrik M12/M13 (Bagian 4.1) di
   `docs/LAPIS_SWABELAJAR.md`.
5. **Props baru ke kontrak (anchor A1)** — per prop, sebagai paket
   terpisah sesuai prioritas Bagian 4.3: (a) tipe share lokasi,
   (b) properti label "Diteruskan", (c) tipe bubble dokumen/file,
   (d) varian panggilan terjawab. Masing-masing adalah perubahan
   `contracts/script-schema.json` + dukungan renderer + uji regresi
   emas A8.
6. **TERWUJUD (WP-1/WP-2) — Rumah peta tokoh → foto profil kanonis**
   memakai pilihan **(a) buku fakta seri**: `series.fact_book_json`
   (skema WP-1), dikelola Story Architect (piagam WP-2). Pilihan (b)
   field kontrak tidak dipakai, sesuai rekomendasi desain ini.
7. **DIRATIFIKASI (WP-2) — Kaitan dengan PK-RUTE-01 TUTUP.** Keputusan
   rute final: penilaian vision **tetap ada** di Visual QC **hanya
   untuk cerita bergambar** (sub-gate gambar Bagian 2 berjalan penuh);
   cerita teks murni deterministik (visual_qc.py + DOM Playwright).
   Konsekuensi "tanpa model sama sekali" tidak dipilih user.
8. **Kuota VN sebagai aturan keras** — desain ini menempatkan kuota
   VN (Bagian 4.2 butir 2) sebagai aturan piagam Writer/Arsitek.
   Mengkodifikasikannya ke `script_lint` menyentuh anchor A2 —
   keputusan terpisah, hanya bila pelanggaran kuota terbukti berulang
   (pola ≥ 3x, jalur Lapis S yang biasa).

---

*Dokumen desain ini adalah artefak tingkat sistem: ia mengusulkan,
bukan menetapkan. Penerapan tiap bagiannya mengikuti Perlu Keputusan
di Bagian 5 dan tingkat wewenang Lapis S — sama seperti dokumen
desain proyek lainnya.*
