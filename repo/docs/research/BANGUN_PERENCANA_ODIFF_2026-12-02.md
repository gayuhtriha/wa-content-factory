# Laporan Bangun — Perencana Kepadatan Slide (Satori) + Regresi Emas (odiff)

**Tanggal:** 2026-12-02 · **Disetujui user:** 2026-12-02 15:47 WIB
("Bangun keduanya: Perencana Slide + odiff ke QC").
**Dasar bukti:** `docs/research/UJI_PASANG_SATORI_ODIFF_2026-12-02.md`
(angka kalibrasi di sana mengikat dan diterapkan apa adanya).
**Biaya: Rp0.** Tidak ada anchor beku, ambang Quality Gate/Visual QC,
atau aturan bisnis yang diubah; cek lama `visual_qc.py` menghasilkan
hasil yang sama untuk masukan yang sama (dibuktikan di bagian
Verifikasi: 92/92 PASS sebelum dan sesudah).

---

## Bangun 1 — Perencana Kepadatan Slide (Ide 2): `tools/slide_planner.mjs`

### Cara pakai

```bash
node tools/slide_planner.mjs samples/KAS-001/script.json
node tools/slide_planner.mjs samples/KAS-001/script.json --out rencana.json
node tools/slide_planner.mjs naskah.json --margin 0.12   # margin < 0,10 ditolak (exit 2)
```

Dependensi dirapikan ke folder alat: `tools/package.json` kini memuat
`satori ^0.64.3` dan `tools/node_modules/` terpasang lokal (font memakai
Noto Sans sistem, sama seperti renderer). Keluaran: ringkasan terbaca
manusia ke stdout + JSON rencana (ke stdout, atau ke berkas `--out`)
berisi penilaian per slide asli, rencana slide, perbandingan, dan
rincian pengukuran per pesan.

### Cara kerja

- **Teks/deleted diukur Satori dua cara, diambil yang lebih besar:**
  (1) render bubble ala renderer internal di Satori (model yang sama
  dengan uji pasang), (2) rumus `dry_render.bubble_layout` yang
  direplikasi dengan lebar teks terukur Satori (bungkus kata greedy
  dengan lebar string utuh, keputusan jam + lebar bubble dihitung dari
  lebar terukur itu).
- **Non-teks = konstanta tetap dari rumus `bubble_layout`, dilabeli
  "taksiran tetap"** di keluaran: divider 58px; voice note 126px;
  missed call 200px (label 2 baris pada KAS-001); foto 589px untuk m20
  (470px foto + chrome rumus + caption 1 baris terukur; rumus renderer,
  bukan angka piksel 572px dari uji pasang).
- **Kapasitas:** area chat master 1080×1920 dari y=218 s.d. 1774 =
  1556px/slide. Overlay mengurangi kapasitas setinggi banner-nya
  (slide 1 top banner → 1412px; slide 10 bottom banner → 1466px,
  konservatif). Slide 1 established: ekor riwayat + divider ganda ikut
  dihitung; bila tak muat bermargin, riwayat dipangkas 4→2→1 bubble
  (meniru renderer) dengan peringatan.
- **Aturan kalibrasi wajib diterapkan persis:** margin tumpukan ≥10%
  (slide hanya "muat" bila tumpukan × 1,10 ≤ kapasitas); pesan yang
  lebar satu barisnya ≥95% lebar inner bubble dihitung +1 baris dan
  ditandai `dekat_ambang_lipat`; keputusan jam dengan slack <8px
  dihitung jam turun baris (+34px) dan ditandai `jam_dekat_ambang`.
- **Batas beat:** blok beat (satu slide naskah) atomik — tidak pernah
  dipecah; blok `contains_reveal` selalu menutup slide rencana; blok
  `ig_extension` berdiri sendiri; blok ber-overlay membuka slide
  rencana baru. Perencana mengusulkan + memperingatkan, bukan gerbang.

### Validasi per pesan (53 pesan teks KAS-001 vs rumus renderer/PIL)

| Hasil | Jumlah | Keterangan |
|---|---|---|
| Persis sama | 48 | termasuk seluruh pesan 2 baris dan kedua pesan ambang m24/m37 (142px — kali ini kedua mesin perencana sepakat 2 baris dengan rumusnya) |
| Di atas rumus (+57px) | 4 | m12, m21, m27, m48 — semuanya picuan aturan konservatif ambang lipat (lebar baris 766–795 dari inner 802 = 95,5–99,1%); disengaja dan ditandai |
| Di atas rumus (+5px) | 1 | m46 — blok quote pada render Satori sedikit lebih tinggi dari rumus |
| Di bawah rumus | **0** | perencana tidak pernah meremehkan tinggi |

Catatan jujur: pada uji pasang, render *bubble* Satori menghitung
m24/m37 sebagai 1 baris; pada perencana, mesin rumus (bungkus dengan
lebar string terukur Satori) dan render teks-murni menghitung 2 baris,
dan aturan ambil-yang-terbesar membuat hasil akhir benar. Bendera
`jam_dekat_ambang` menyala pada sebagian besar pesan 1 baris — itu
sifat konstruksi renderer (aturan pelebaran bubble membuat slack jam
≈0), dan hasil tingginya cocok dengan renderer pada 45/45 pesan
1 baris di korpus ini; bendera tetap dipertahankan sebagai penanda
risiko, sesuai mandat kalibrasi.

### Hasil pada KAS-001 — perencana MENGONFIRMASI struktur 10 slide

Penilaian per slide asli (semua status "pas", terisi 36,8–86,8%):

| Slide asli | Pesan* | Prediksi (px) | Kapasitas (px) | Terisi | Status |
|---|---|---|---|---|---|
| 1 | 10 | 1226 | 1412 | 86,8% | pas |
| 2 | 6 | 846 | 1556 | 54,4% | pas |
| 3 | 5 | 641 | 1556 | 41,2% | pas |
| 4 | 5 | 1272 | 1556 | 81,7% | pas |
| 5 | 6 | 846 | 1556 | 54,4% | pas |
| 6 | 6 | 893 | 1556 | 57,4% | pas |
| 7 | 6 | 789 | 1556 | 50,7% | pas |
| 8 | 6 | 874 | 1556 | 56,2% | pas |
| 9 | 4 | 573 | 1556 | 36,8% | pas |
| 10 | 6 | 820 | 1466 | 55,9% | pas |

\* slide 1 termasuk 2 divider + 2 bubble riwayat (lihat perbedaan).

**Rencana usulan = 10 slide, pengelompokan identik dengan naskah.**
Tidak ada penggabungan blok yang lolos margin: pasangan paling ringan
pun (slide 2 + 3 = 1487px × 1,10 = 1636px) melampaui kapasitas 1556px,
jadi perencana tidak mengusulkan penggabungan apa pun — perbedaan
usulan terhadap struktur lama hanya dua, keduanya berupa peringatan:

1. **Slide 1 — riwayat diusulkan 2 bubble, render aktual memakai 4.**
   Tumpukan dengan 4 bubble riwayat ≈1470px: lolos di renderer (yang
   tidak memakai margin), tetapi × 1,10 = ±1617px > kapasitas
   bermargin 1412px. Perencana memilih 2 bubble + peringatan. Ini
   perbedaan yang disengaja oleh aturan margin ≥10%, bukan kesalahan:
   slide 1 adalah slide terketat di naskah (86,8% bahkan setelah
   pemangkasan versi perencana).
2. **Slide 10 — kapasitas dikurangi banner bawah** (1466px) sebagai
   kehati-hatian; renderer sendiri tidak menguranginya. Slide tetap
   pas dengan longgar (55,9%).

Peringatan per pesan yang menonjol: `dekat_ambang_lipat` pada m12,
m21, m27, m48 (dijelaskan di validasi) — tidak ada slide kepenuhan dan
tidak ada slide di bawah ambang kosong 35% (terendah slide 9: 36,8%).

### Integrasi dokumen

- `docs/research/IDE_BANK.md`: Ide 2 → **DITERAPKAN** + catatan
  kalibrasi dan batasan.
- `agents/chat-writer.md`: paragraf baru "Perencana Kepadatan Slide
  (Pemeriksa Pra-Render)" — sifat usulan/peringatan, bukan gerbang.

---

## Bangun 2 — odiff sebagai cek regresi di `tools/visual_qc.py`

### Cara pakai

```bash
python3 tools/visual_qc.py --golden output/golden/KAS-001
python3 tools/visual_qc.py --dir output/KAS-001_Part1 --golden output/golden/KAS-001 \
    [--diff-out <dir>] [--odiff-bin <path>]
# path binary: --odiff-bin > env ODIFF_BIN > bawaan spike-odiff (@odiff/linux-x64)
```

Untuk tiap slide kandidat di `tiktok/` (jpg/jpeg/png, dipasangkan
berdasarkan nomor slide) yang punya pasangan di dir acuan: odiff
dijalankan dengan threshold 0,1 + antialiasing menyala; peta diff
ditulis ke `<story_dir>/odiff_diff/` (atau `--diff-out`). Hasil masuk
laporan JSON sebagai `golden_regression` dan dicetak sebagai seksi
terpisah berlabel temuan TAMBAHAN. **Skor, status, dan exit code QC
lama tidak berubah** — regresi odiff tidak menggagalkan QC; ia
menandai untuk diperiksa manusia/agen.

- Ukuran sama & diff > 0,1% → status **REGRESI**.
- Ukuran beda → kandidat diskalakan ke ukuran acuan, status
  **beda_mesin_atau_ukuran** (bukan vonis), sesuai batasan alat.
- Tanpa pasangan → `tanpa_acuan` / `acuan_tanpa_kandidat`; kegagalan
  odiff → `odiff_error` (tidak menjatuhkan QC lama).

### Acuan emas awal

`output/golden/KAS-001/` = salinan md5-identik render internal
`output/KAS-001_Part1/tiktok/slide-1..10.jpg`, dibekukan 2026-12-02;
asal, tanggal, dan aturan pembaruan dicatat di
`output/golden/KAS-001/CATATAN.md`.

### Uji diri tiga arah (angka aktual)

| Uji | Hasil |
|---|---|
| (a) kandidat = acuan itu sendiri | 10/10 slide **0,0%**, 0 regresi; skor QC lama tetap 92/92 PASS |
| (b) slide 2 digeser bubble-nya 6px (terprogram) | hanya slide 2 **REGRESI 0,15%** (> ambang 0,1%); 9 slide lain 0,0%; peta diff tersimpan (`diff-slide-2.png`). Persentase lebih kecil dari uji pasang (1,05%) karena wilayah yang digeser lebih kecil — tetap tertangkap |
| (c) kandidat = set TheFake (1215×2160) | 10/10 slide **beda_mesin_atau_ukuran**, diff 29,16–50,36% (slide 1: 36,84%, konsisten dengan 36,04% uji pasang); 0 dihitung regresi — laporan menyatakannya sebagai beda mesin render, bukan vonis cacat |

### Perbaikan bug sampingan (dilaporkan apa adanya)

Mode `--dir` pada `visual_qc.py` sebelumnya **selalu crash**
(`NameError: name 'ROOT' is not defined` pada pencarian script
pendamping) — terverifikasi sebelum perubahan. Diperbaiki dengan
satu perubahan identifier (`ROOT` → variabel lokal `root` yang memang
sudah ada). Tidak ada logika cek yang berubah: mode `--dir` kini
menghasilkan 92/92 PASS yang sama dengan mode bawaan pada set yang
sama. Perbaikan ini diperlukan agar `--golden` dapat dipakai bersama
`--dir` (dipakai pada uji b dan c di atas).

---

## Verifikasi akhir (semua dijalankan setelah pembangunan)

| Pemeriksaan | Hasil |
|---|---|
| `script_lint` pada KAS-001 | **LULUS — 0 error, 0 peringatan** (sama seperti sebelum bangun) |
| `visual_qc` mode normal pada set internal | **PASS, programmatic_check_score 100,0 (92/92)** — hitungan identik dengan baseline sebelum bangun |
| `visual_qc --dir` pada set internal | PASS 92/92 (sebelumnya crash) |
| `visual_qc --golden` uji a/b/c | sesuai tabel di atas |
| `slide_planner` pada KAS-001 | jalan dari baris perintah sesuai contoh header; `--margin 0.05` ditolak exit 2; keluaran JSON valid |
| `python3 -m py_compile tools/visual_qc.py` | OK |

## Keterbatasan yang masih ada

1. **Kalibrasi perencana hanya berlaku untuk jalur renderer internal.**
   Set TheFake tidak bisa diukur metodenya (sudah terbukti di uji
   pasang) — memang bukan jalur yang direncanakan perencana.
2. **Pesan 3+ baris belum teruji** (terpanjang di KAS-001: 46
   karakter). Validasi ulang wajib pada naskah pertama yang memuat
   pesan panjang (100+ karakter) — aturan ambang dirancang untuk itu,
   tetapi belum ada korpusnya.
3. Perencana menilai **tinggi**, bukan rasa/pacing: penggabungan blok
   yang "muat" tetap keputusan penulis; di KAS-001 kebetulan tidak ada
   penggabungan yang diusulkan.
4. odiff tidak peka pada perubahan nuansa warna halus di area gelap
   pada threshold 0,1 (temuan uji pasang) — regresi warna halus masih
   wilayah cek palet QC lama dan mata agen Visual QC.
5. Acuan emas membeku pada render internal per 2026-12-02; setiap
   perubahan sah pada renderer akan menyalakan REGRESI sampai acuan
   diperbarui secara sadar (itulah gunanya — tetapi pembaruan acuan
   adalah keputusan, bukan kebiasaan).
6. Bendera `jam_dekat_ambang` perencana berisik pada pesan 1 baris
   (sifat konstruksi renderer); ia penanda risiko, bukan kesalahan.

## Berkas yang dibuat/diubah

- **Baru:** `tools/slide_planner.mjs`, `tools/package.json` +
  `tools/package-lock.json` + `tools/node_modules/` (satori),
  `output/golden/KAS-001/` (10 JPG + `CATATAN.md`), laporan ini.
- **Diubah:** `tools/visual_qc.py` (mode `--golden` tambahan +
  perbaikan `ROOT`→`root`), `docs/research/IDE_BANK.md` (Ide 2),
  `agents/chat-writer.md` (satu bagian pendek).
- **Tidak disentuh:** anchor beku, ambang Quality Gate/Visual QC,
  `script_lint.py`, `dry_render.py`, Space, renderer produksi.
