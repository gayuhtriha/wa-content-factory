# Uji Pasang Satori + odiff — WA Content Factory

**Tanggal:** 2026-12-02 · **Disetujui user:** 2026-12-02 15:21 WIB ·
**Lingkup:** sandbox saja (`tools/spike-satori/`, `tools/spike-odiff/`) —
tidak ada berkas produksi, renderer, atau Space yang disentuh.
**Biaya: Rp0** (paket npm publik + font yang sudah ada di mesin).
**Data uji:** naskah `samples/KAS-001/script.json` (10 slide, 56 pesan),
render internal `output/KAS-001_Part1/tiktok/slide-1..10.jpg` (1080×1920),
set TheFake `output/thefake/KAS-001/slide_01..10.png` (1215×2160).

**Ringkasan vonis:**
- **Satori 0.64.3 — TERUJI-PASANG, LAYAK diadopsi sebagai mesin ukur
  Perencana Kepadatan Slide (Ide 2), dengan syarat kalibrasi di bawah.**
  Jumlah baris sepakat 45/47 pesan (96%); tinggi bubble meniru rumus
  layout renderer sendiri secara persis untuk pesan 1 baris (deviasi
  0,0%) dan pesan ber-quote (+2,1%). Kelemahan tunggal: pesan yang
  panjangnya persis di ambang bungkus baris bisa terhitung 1 baris
  padahal render nyata 2 baris (2 kasus) — ditutup dengan margin
  keamanan, bukan dengan menolak alatnya.
- **odiff-bin 4.5.0 — TERUJI-PASANG, LAYAK jadi pendamping regresi
  `visual_qc.py`** untuk membandingkan render baru vs acuan emas dari
  mesin render yang sama. Perubahan struktural terkecil yang diuji
  (bubble bergeser 6px) tertangkap jelas (1,05%), lantai derau kompresi
  JPEG hanya 0,03%. Batasan: tidak peka pada perubahan kecerahan halus
  di area gelap pada threshold bawaan, dan tidak cocok untuk
  membandingkan dua mesin render berbeda (TheFake vs internal = 36%).

---

## Bagian A — Satori (pengukur tinggi bubble sebelum render)

### Metode

1. `npm install satori` (versi terpasang **0.64.3**) di
   `tools/spike-satori/`. Font memakai Noto Sans yang sudah ada di mesin
   (`/usr/share/fonts/truetype/noto/NotoSans-Regular/Bold/Italic.ttf`) —
   font yang sama dengan yang dipakai renderer internal proyek.
2. Model bubble di `satori_measure.mjs` meniru metrik renderer internal
   proyek (`tools/dry_render.py`) yang diskalakan ke lebar konten 330px
   (skala k = 330/1080): font 44→13,44px, line-height 57/44, padding
   14/20px, lebar bubble maks 842→257,3px. Blok reply-quote dimodelkan
   sebagai sub-bubble (nama pengirim bold + teks pratinjau). Jam pesan
   (timestamp) tidak digambar di Satori; aturan renderer "+34px bila jam
   tidak muat sebaris" ditambahkan di analisis memakai perhitungan PIL
   yang identik dengan kode renderer.
3. Acuan pembanding ada dua, keduanya dari proyek sendiri:
   - **Rumus kode** — `bubble_layout()` di `dry_render.py` direplikasi
     persis dengan PIL (`pil_layout.py`): jumlah baris, status jam
     sebaris, tinggi rumus.
   - **Piksel JPG** — tinggi bubble diukur dari JPG hasil render dengan
     metode kolom tepi (`measure_bands.py`): pindai kolom x=28 (bubble
     masuk) dan x=W−28 (bubble keluar); wallpaper doodle membuat deteksi
     warna area-penuh gagal, metode kolom tepi bersih. Jumlah pita cocok
     dengan jumlah pesan pada 9 dari 10 slide (slide 1 tidak dipakai
     per-pesan karena memuat bubble riwayat percakapan; total 47 pesan
     teks terbanding, sisi pita cocok dengan pengirim 47/47).
4. Sampel lintas panjang terpenuhi dari naskah asli: pendek (3–10
   karakter), sedang (18–33), panjang multi-baris (39–46), dan 2 pesan
   dengan reply-quote (m21, m46). Pesan media (foto m20, voice note m44,
   missed call m34) tidak diukur Satori — untuk perencana, jenis itu
   memang konstanta tetap, bukan hasil pengukuran teks.

### Angka mentah per pesan (skala kanvas 1080px)

| ID | Slide | Karakter | Baris PIL | Baris Satori | Rumus kode (px) | Piksel JPG (px) | Prediksi Satori (px) | Dev vs JPG |
|---|---|---|---|---|---|---|---|---|
| m7 | 2 | 3 | 1 | 1 | 119 | 110 | 119 | +8.2% |
| m8 | 2 | 18 | 1 | 1 | 119 | 102 | 119 | +16.7% |
| m9 | 2 | 41 | 2 | 2 | 142 | 134 | 142 | +6.0% |
| m10 | 2 | 25 | 1 | 1 | 119 | 104 | 119 | +14.5% |
| m11 | 2 | 14 | 1 | 1 | 119 | 110 | 119 | +8.2% |
| m12 | 2 | 39 | 1 | 1 | 119 | 101 | 119 | +17.9% |
| m13 | 3 | 13 | 1 | 1 | 119 | 111 | 119 | +7.2% |
| m14 | 3 | 29 | 1 | 1 | 119 | 103 | 119 | +15.6% |
| m15 | 3 | 33 | 1 | 1 | 119 | 109 | 119 | +9.2% |
| m16 | 3 | 16 | 1 | 1 | 119 | 101 | 119 | +17.9% |
| m17 | 3 | 32 | 1 | 1 | 119 | 111 | 119 | +7.2% |
| m18 | 4 | 18 | 1 | 1 | 119 | 109 | 119 | +9.2% |
| m19 | 4 | 32 | 1 | 1 | 119 | 108 | 119 | +10.2% |
| m21 | 4 | 36 | 1 | 1 | 223 | 215 | 228 | +5.9% |
| m22 | 4 | 26 | 1 | 1 | 119 | 110 | 119 | +8.2% |
| m23 | 5 | 9 | 1 | 1 | 119 | 111 | 119 | +7.2% |
| m24 | 5 | 39 | 2 | 1 | 142 | 127 | 85 | -33.0% |
| m25 | 5 | 23 | 1 | 1 | 119 | 104 | 119 | +14.5% |
| m26 | 5 | 23 | 1 | 1 | 119 | 109 | 119 | +9.2% |
| m27 | 5 | 39 | 1 | 1 | 119 | 100 | 119 | +19.0% |
| m28 | 5 | 26 | 1 | 1 | 119 | 111 | 119 | +7.2% |
| m29 | 6 | 44 | 2 | 2 | 142 | 134 | 142 | +6.0% |
| m30 | 6 | 46 | 2 | 2 | 142 | 127 | 142 | +11.9% |
| m31 | 6 | 7 | 1 | 1 | 119 | 104 | 119 | +14.5% |
| m32 | 6 | 18 | 1 | 1 | 119 | 110 | 119 | +8.2% |
| m33 | 6 | 30 | 1 | 1 | 119 | 102 | 119 | +16.7% |
| m35 | 7 | 3 | 1 | 1 | 119 | 110 | 119 | +8.2% |
| m36 | 7 | 24 | 1 | 1 | 119 | 104 | 119 | +14.5% |
| m37 | 7 | 39 | 2 | 1 | 142 | 127 | 85 | -33.0% |
| m38 | 7 | 10 | 1 | 1 | 119 | 109 | 119 | +9.2% |
| m39 | 7 | 30 | 1 | 1 | 119 | 101 | 119 | +17.9% |
| m40 | 7 | 20 | 1 | 1 | 119 | 110 | 119 | +8.2% |
| m41 | 8 | 8 | 1 | 1 | 119 | 110 | 119 | +8.2% |
| m42 | 8 | 21 | 1 | 1 | 119 | 107 | 119 | +11.3% |
| m43 | 8 | 6 | 1 | 1 | 119 | 100 | 119 | +19.0% |
| m45 | 8 | 23 | 1 | 1 | 119 | 102 | 119 | +16.7% |
| m46 | 8 | 29 | 1 | 1 | 223 | 220 | 228 | +3.5% |
| m47 | 9 | 4 | 1 | 1 | 119 | 111 | 119 | +7.2% |
| m48 | 9 | 36 | 1 | 1 | 119 | 104 | 119 | +14.5% |
| m49 | 9 | 26 | 1 | 1 | 119 | 110 | 119 | +8.2% |
| m50 | 9 | 29 | 1 | 1 | 119 | 111 | 119 | +7.2% |
| m51 | 10 | 19 | 1 | 1 | 119 | 110 | 119 | +8.2% |
| m52 | 10 | 20 | 1 | 1 | 119 | 101 | 119 | +17.9% |
| m53 | 10 | 43 | 2 | 2 | 142 | 134 | 142 | +6.0% |
| m54 | 10 | 29 | 1 | 1 | 119 | 110 | 119 | +8.2% |
| m55 | 10 | 28 | 1 | 1 | 119 | 102 | 119 | +16.7% |
| m56 | 10 | 40 | 2 | 2 | 142 | 133 | 142 | +6.8% |

Catatan membaca tabel: kolom "Piksel JPG" secara sistematis 8–18px lebih
kecil dari "Rumus kode" — itu penyusutan metode ukur piksel (sudut bubble
yang membulat memotong kolom tepi + artefak JPEG), bukan kesalahan
Satori. Acuan yang mewakili maksud renderer adalah rumus kodenya;
deviasi Satori terhadap rumus itulah vonis utamanya.

### Rekap deviasi

| Kategori | n | Dev vs rumus kode | Dev vs piksel JPG |
|---|---|---|---|
| 1 baris | 38 | **+0,0% (sd 0,0)** | +11,8% (sd 4,2) |
| 2 baris | 7 | −11,4% (sd 18,1) — ditarik 2 kasus ambang | −4,2% (sd 18,3) |
| Dengan quote | 2 | **+2,1% (sd 0,0)** | +4,7% (sd 1,2) |
| Semua | 47 | −1,6% (sd 8,1) | +9,1% (sd 9,9) |

- **Kesepakatan jumlah baris: 45/47 (96%).** Dua yang meleset — m24 dan
  m37, keduanya 39 karakter — adalah pesan yang baris terakhirnya persis
  di ambang lebar maksimum: pengukuran teks Satori/Yoga sedikit lebih
  ramping daripada PIL sehingga kata terakhir masih muat, sedangkan
  renderer nyata membungkusnya ke baris kedua. Ini sifat pesan di
  perbatasan, bukan kesalahan acak: pada 39 karakter yang lain (m12,
  m27) kedua pihak sepakat 1 baris.
- Tinggi mentah Satori terkuantisasi persis pada rumus renderer: 1 baris
  = 85px (sebelum aturan jam), 2 baris = 142px, quote menambah ~109px
  (rumus: 104px). Artinya mesin layout Satori dan PIL proyek mengukur
  teks Noto Sans secara konsisten.

### Uji tumpukan satu slide (yang menentukan luapan slide di Ide 2)

Prediksi = jumlah prediksi Satori per pesan teks + konstanta terukur
untuk bubble media + celah antar-bubble 6px ala kode; dibandingkan
dengan rentang piksel terukur (bubble pertama s.d. terakhir) per slide:

| Slide | Terukur (px) | Prediksi (px) | Deviasi |
|---|---|---|---|
| 2 | 773 | 767 | −0,7% |
| 3 | 627 | 619 | −1,2% |
| 4 | 1200 | 1181 | −1,6% |
| 5 | 775 | 710 | **−8,4%** |
| 6 | 884 | 868 | −1,8% |
| 7 | 774 | 710 | **−8,2%** |
| 8 | 856 | 843 | −1,5% |
| 9 | 502 | 494 | −1,6% |
| 10 | 806 | 790 | −2,0% |

Pola yang jelas: 7 dari 9 slide meleset hanya −0,7%..−2,0% (bias kecil
yang stabil, mudah dikalibrasi). Dua slide yang meleset −8% adalah
persis slide yang memuat pesan ambang m24 (slide 5) dan m37 (slide 7):
satu baris yang hilang ≈ 57px pada tumpukan ~775px. Jadi kesalahan
tumpukan didominasi kasus ambang bungkus, bukan oleh derau pengukuran.

### Vonis Satori

**Layak diadopsi sebagai mesin ukur Ide 2 (Perencana Kepadatan Slide),
dengan tiga syarat kalibrasi:**

1. **Margin keamanan tumpukan ≥10%** dari tinggi area chat sebelum
   sebuah slide dinyatakan penuh — menutup kasus ambang terburuk yang
   teramati (−8,4%) plus bias −2%.
2. **Aturan konservatif di ambang bungkus:** pesan yang lebar baris
   tunggalnya ≥ ±95% lebar inner bubble dihitung sebagai baris tambahan
   (atau diukur dengan kedua mesin dan diambil yang lebih besar).
3. Bubble media (foto, voice note, missed call) memakai konstanta tetap
   dari rumus renderer (foto 572px terukur termasuk caption 0 baris di
   KAS-001; voice note & missed call mengikuti rumus kodenya), bukan
   pengukuran Satori.

**Keterbatasan jujur:** (a) korpus KAS-001 pendek — pesan terpanjang 46
karakter, jadi perilaku 3+ baris dan pesan sangat panjang (100+
karakter) BELUM teruji; validasi ulang wajib pada naskah pertama yang
memuat pesan panjang. (b) Pengukuran piksel pada set TheFake gagal
(metode kolom tepi tidak menemukan pita — palet/tepi TheFake berbeda),
jadi kalibrasi ini berlaku untuk renderer internal; jalur TheFake
memang jalur pratinjau manual, bukan jalur yang direncanakan
perencana. (c) Model Satori di uji ini meniru metrik renderer internal
proyek, bukan piksel asli aplikasi WhatsApp — untuk perencanaan
kepadatan render internal itulah yang relevan.

---

## Bagian B — odiff (pembanding gambar untuk regresi visual)

### Metode

`npm install odiff-bin` (versi terpasang **4.5.0**, binary bawaan jalan
di Node 24). Skrip `odiff_test.mjs` menjalankan `compare()` pada
pasangan-pasangan berikut; gambar modifikasi dibuat terprogram dengan
PIL (`prep_images.py`). Opsi bawaan odiff: threshold 0,1, antialiasing
menyala, kecuali disebut lain.

### Hasil mentah

| Uji | Pasangan | Hasil | diffPercentage |
|---|---|---|---|
| (a) Identik | TheFake slide_01 vs dirinya | MATCH | 0% |
| (b) Beda ukuran | TheFake slide_01 (1215×2160) vs dry slide-1 (1080×1920) | BEDA | 58,60% (angka tak bermakna — ukuran beda) |
| (b2) Antar-mesin, ukuran disamakan | TheFake slide_01 vs dry slide-1 diskalakan 1215×2160 | BEDA | **36,04%** |
| (c1) Bubble bergeser | TheFake slide_02 vs salinan dengan wilayah bubble digeser 6px | BEDA | **1,05%** (27.542 px) |
| (c1) ambang 0,2 | sama | BEDA | 0,73% |
| (c1) ambang 0,3 | sama | BEDA | 0,44% |
| (c1) antialiasing mati | sama | BEDA | 1,05% (sama) |
| (c2) Petak digelapkan 8% (200×60, area gelap) | TheFake slide_02 vs modifikasi | MATCH di thr 0,1 / 0,05 / 0,3 & AA mati | 0% |
| (c2) ambang 0,01 | sama | BEDA | 0,02% (430 px — sebagian petak) |
| (c3) Petak digelapkan 30% | TheFake slide_02 vs modifikasi | MATCH di thr 0,1 & 0,05; BEDA di thr 0,01 | 0,46% di thr 0,01 (= seluruh petak) |
| (kontrol) Petak diisi magenta pekat | TheFake slide_02 vs modifikasi | BEDA | 0,46% (12.000 px = persis luas petak) |
| (d) Lantai derau JPEG | dry slide-2 asli vs disimpan-ulang JPEG q80 (isi identik) | BEDA | **0,03%** (578 px) |
| (d) antialiasing menyala | sama | BEDA | 0,03% (sama) |
| (d) ambang 0,2 | sama | MATCH | 0% |

### Cara membaca hasil

- **Perubahan struktural tertangkap andal.** Bubble bergeser 6px —
  perubahan yang lolos dari lirikan mata sekilas — menghasilkan 1,05%
  dan tetap terdeteksi sampai ambang 0,3 (0,44%). Peta diff PNG
  dihasilkan untuk semua pasangan yang berbeda.
- **Lantai derau rendah dan terukur.** Menyimpan ulang JPEG yang sama
  pada kualitas 80 hanya menimbulkan 0,03% — jadi ambang lapor
  **diffPercentage > 0,1%** berada aman di atas derau kompresi dan di
  bawah perubahan struktural terkecil yang diuji (0,44%).
- **Titik buta yang jujur: perubahan kecerahan halus di area gelap.**
  Petak latar nyaris hitam (nilai piksel ±10–22) yang digelapkan 8%
  bahkan 30% tidak tertangkap pada threshold bawaan 0,1 maupun 0,05 —
  selisih mutlaknya memang hanya ±2–7 tingkat warna. Baru pada
  threshold 0,01 perubahan itu terlihat. Untuk regresi render chat
  (tema gelap), artinya: odiff bawaan menangkap perubahan bentuk/teks/
  posisi, bukan pergeseran nuansa warna halus. Kontrol magenta
  membuktikan binary-nya sehat (luas beda persis luas petak).
- **Antar-mesin render tidak bisa dibandingkan.** TheFake vs render
  internal untuk slide "yang sama" berbeda 36% — memang dua tampilan
  yang berbeda susunan (posisi gulir, riwayat, gaya). odiff hanya
  bermakna melawan acuan emas dari mesin yang sama.
- Opsi `antialiasing` tidak mengubah hasil pada kedua pasangan uji
  (geser & derau JPEG) — aman dibiarkan menyala (bawaan).

### Vonis odiff

**Layak diadopsi sebagai pendamping `visual_qc.py`** untuk cek regresi
"render baru vs acuan emas" pada mesin render yang sama, dengan
pengaturan awal:

- `threshold: 0.1`, `antialiasing: true`, peta diff selalu disimpan.
- **Ambang lapor: diffPercentage > 0,1% = periksa** (lantai derau JPEG
  terukur 0,03%; perubahan struktural teruji ≥0,44%).
- Bila masukan berupa JPEG dan ingin menekan derau sampai nol, varian
  `threshold: 0.2` membuat pasangan simpan-ulang menjadi MATCH penuh,
  sementara pergeseran 6px masih tertangkap (0,73%).
- Jangan pakai untuk membandingkan TheFake vs internal, dan jangan
  mengandalkannya untuk perubahan nuansa warna halus di area gelap
  (turunkan threshold ke 0,01 hanya untuk investigasi khusus, dengan
  derau yang naik).

---

## Rekomendasi adopsi

| Alat | Status baru | Rekomendasi |
|---|---|---|
| vercel/satori | **TERUJI-PASANG** | **Adopsi** sebagai mesin ukur Ide 2 di jalur renderer internal, dengan margin tumpukan ≥10% + aturan konservatif ambang bungkus; validasi ulang pada naskah berpesan panjang pertama. |
| dmtrKovalenko/odiff | **TERUJI-PASANG** | **Adopsi** sebagai pendamping regresi visual_qc (intra-mesin), threshold 0,1, ambang lapor >0,1%, peta diff disimpan. |

Artefak uji (semua di sandbox, boleh dihapus tanpa dampak):
`tools/spike-satori/` (`satori_measure.mjs`, `pil_layout.py`,
`measure_bands.py`, `analyze.py`, `analysis_input.json`,
`satori_results.json`) dan `tools/spike-odiff/` (`odiff_test.mjs`,
`prep_images.py`, gambar `mod_*.png`, `dry*.png`, peta `diff_*.png`).
