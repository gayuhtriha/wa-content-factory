# Rute Model Gemini — WA Content Factory

**Status:** keputusan user, 2026-12-03 (versi final) — **DIRATIFIKASI & DISELARASKAN WP-2, 2026-12-05** (seluruh PK-* disetujui; field `suggested_model` sudah diselaraskan; Arsitek Cerita kini agen mandiri).
**Dicatat oleh:** System_Research_Development_Agent (Agen R&D), atas delegasi
Orchestrator/Muse sebagai koordinator.
**Rujukan mesin:** bagian `model_routing` di `agents/agents.json` — dokumen ini
adalah penjelasan bahasa manusianya; bila ada perbedaan, `agents.json` yang
diperbarui lebih dulu lewat keputusan berikutnya.

Dokumen ini menjawab satu pertanyaan sederhana: *setiap agen di pabrik konten
ini memakai model AI Gemini yang mana, dan kenapa?*

## Istilah, dijelaskan singkat

- **Kelas model** — model Gemini berkelompok menurut kekuatan & harga:
  *Frontier* (terkuat, termahal — contohnya Gemini 4 Neon), *Flash* (kelas
  menengah-cepat — contohnya Gemini 3.8 Flash dan Gemini 4 Hydrogen, yaitu
  anggota keluarga Gemini 4 di kelas Flash), *Flash-Lite* (paling ringan &
  murah), dan *model gambar* (kelas Nano Banana/Imagen, khusus membuat gambar).
- **Tier (jenjang pemakaian API)** — *free tier* = jenjang gratis dengan jatah
  harian kecil; *Tier 1* = jenjang berbayar pertama, sistemnya **prabayar**
  (isi saldo awal mulai Rp 81.000, terpotong sesuai pemakaian nyata — bukan langganan
  bulanan; tagihan hulu Google dalam USD ditranslasikan otomatis ke Rupiah lewat kurs acuan terkonfigurasi `usd_to_idr_rate` = Rp 16.200).
- **Kuota per model** — jatah panggilan harian Gemini dihitung **per model per
  proyek**, bukan per kunci. Jatah satu model habis tidak menghabiskan jatah
  model lain.
- **Fallback (pengalihan cadangan)** — bila jatah harian satu model habis,
  sistem mengalihkan panggilan ke model lain di kelas yang sama.
- **Eskalasi** — menaikkan satu peran ke model yang lebih kuat, hanya bila ada
  bukti terukur bahwa model sekarang tidak cukup.
- **Circuit breaker (pemutus arus)** — batas keras yang sudah dikunci proyek:
  maksimal **2 cerita per hari**, maksimal **2 gambar AI per cerita**, revisi
  penulis maksimal **2 putaran**. Batas inilah yang menjaga biaya tidak bisa
  membengkak diam-diam.

## Tabel rute per agen

Identifier di kolom pertama adalah id persis yang dipakai `agents/agents.json`
dan `graph/graph.yaml`.

| Agen (id) | Pekerjaan | Model yang dipakai |
|---|---|---|
| `research-brief` — tahap 1 | Mengumpulkan + meringkas bahan sumber menjadi brief terstruktur | **Flash-Lite** (+ Google Search Grounding, sesuai piagam) |
| `research-brief` — tahap 2 | Mengevaluasi kandidat, menilai potensi naratif, menyusun daftar pendek topik untuk Arsitek Cerita | **Gemini 4 Hydrogen** (satu panggilan kecil per siklus riset) |
| `story-architect` | Memvalidasi brief, merancang arsitektur cerita (alur mini-arc tiap part: setup → eskalasi → satu pengungkapan → gantungan), mengelola buku fakta seri + ekstraksi fakta pasca-APPROVED | **Gemini 4 Neon** pada profil PRODUKSI; **Gemini 4 Hydrogen** pada profil SIMULASI |
| `chat-writer` — panggilan penulisan | Menulis dialog menjadi **Script JSON** dari kerangka story-architect + revisi (maks 2 putaran) | **Flash** (Gemini 3.8 Flash atau sekelas) |
| `quality-gate` | Lint dulu (kode), lalu peninjauan akhir naskah terhadap rubrik skor 35/25/40 + sub-gerbang hook & cliffhanger | Lint: **kode murni**. Peninjauan akhir: **Gemini 4 Hydrogen** |
| `visual-evidence` | Membuat foto bukti/properti yang diminta naskah | **Model gambar** kelas Nano Banana/Imagen — aktif penuh di profil PRODUKSI |
| `renderer-archivist` | Mengubah Script JSON menjadi gambar slide carousel + arsip | **Tanpa model bahasa** — kode murni (`renderer/` Node.js, mesin utama) |
| `visual-authenticity-qc` | Cek keaslian visual hasil render | Cerita bergambar: **vision Gemini 4 Hydrogen** (image_qc pra-render ≥ 85 + verifikasi pasca-render). Cerita teks murni: **kode deterministik** (`tools/visual_qc.py` + validasi DOM Playwright), tanpa vision |
| `ops-guardian` | Penjaga operasional read-only: kuota, kegagalan API/metrik, saldo, pemutus arus | **Kode murni**; **Flash-Lite** hanya untuk ringkasan insiden |
| `social-media-officer` | Menyusun caption + publikasi ke Instagram, Threads, TikTok | Caption: **Flash-Lite**; publikasi: logika API platform (deterministik) |
| `growth-analyst` | "Growth Brain": menganalisis data performa (metrik 24 jam/72 jam, hipotesis yang menang/kalah) | **Gemini 4 Hydrogen** |
| `orchestrator` | Routing, jadwal, retry, pemutus arus | **Kode deterministik** — di luar cakupan keputusan rute ini |

Dua agen pendukung (`system_research_development`, `frontend_qa_uiux`) berada di
luar pipeline produksi dan di luar cakupan keputusan rute ini.

### Arsitek Cerita kini agen mandiri (DIRATIFIKASI WP-2)

Sejak graph v1.1 (WP-2, ratifikasi PK-RUTE-02), **Arsitek Cerita adalah
agen mandiri `story-architect`** (piagam `agents/story-architect.md`),
terpisah dari `chat-writer`. Ia memvalidasi `brief_json` (menutup celah
G-06), merancang mini-arc, mengelola `series.fact_book_json`, dan
mengekstrak fakta pasca-APPROVED. Rutenya: **Neon pada profil PRODUKSI,
Hydrogen pada profil SIMULASI**. `chat-writer` kini hanya menulis dialog
(Flash) dari kerangka yang diterimanya.

## Kenapa pembagiannya begini

- **Neon hanya untuk merancang, bukan menulis.** Merancang alur adalah
  pekerjaan paling menuntut penalaran dan paling sedikit panggilannya (sekali
  per cerita) — model terkuat di titik itu murah dan tepat guna. Menulis
  dialog adalah pekerjaan bervolume terbesar; Flash memang kuat di dialog
  pendek bahasa Indonesia.
- **Peninjauan akhir memakai Hydrogen, bukan Neon.** Memeriksa naskah terhadap
  rubrik tetap adalah pekerjaan *verifikasi berkriteria jelas* — kekuatan
  kelas Flash — dan sebagian gerbang sudah deterministik (lint terprogram,
  sub-gerbang hook, aturan satu pengungkapan per part). Peninjau juga sengaja
  *bukan* model yang sama dengan penulisnya.
- **Growth Brain cukup Hydrogen.** Analisis performa berjalan jarang (malam
  hari + laporan mingguan) dan bekerja di atas data angka yang sudah
  terstruktur; kelas Flash generasi 4 memadai.
- **Riset dibagi dua tahap: volume vs penilaian** (amendemen user
  2026-12-03). Tahap 1 `research-brief` — mengumpulkan + meringkas bahan
  sumber — adalah pekerjaan mekanis bervolume, jadi Flash-Lite. Tahap 2 —
  mengevaluasi kandidat, menilai potensi naratif, menyusun daftar pendek
  topik untuk Arsitek Cerita — adalah pekerjaan *penilaian*, jadi Hydrogen,
  sekelas dengan peninjauan akhir dan Growth Brain. Tambahan volumenya
  nyaris nol: hanya satu panggilan kecil per siklus riset, berbagi jatah
  Hydrogen dengan dua peran penilaian lainnya.
- **Yang bisa dikerjakan kode, dikerjakan kode.** Lint naskah, cek visual
  terprogram, render, dan routing tidak memakai model bahasa sama sekali —
  lebih murah, lebih cepat, dan hasilnya konsisten.

## Kebijakan tier & eskalasi

## Profil model (DEFINISI EKSPLISIT — diratifikasi WP-2)

Sistem mengenal **dua profil konfigurasi** (satu setelan, dicatat per
cerita di `stories.model_profile`):

- **Profil SIMULASI (Free Tier)** — **HANYA untuk tes pipa teknis
  Fase 3**: membuktikan alur generate → render → terbit → tarik metrik
  berjalan mulus. Pada profil ini `story-architect` memakai Hydrogen.
  Hasil SIMULASI **tidak** dipakai menilai kualitas final.
- **Profil PRODUKSI (Tier 1 prabayar Rp 81.000)** — **WAJIB untuk Kalibrasi
  7 Hari Fase 4**, agar kualitas Neon Story Architect, gambar
  otomatis, dan grounding teruji **tanpa bias** free tier. Pada profil
  ini `story-architect` memakai Neon dan kuota model gambar terbuka.

1. **Fase 3 memakai SIMULASI.** Jatah gratis (acuan akhir 2026: Flash utama
   ±20 permintaan/hari per model, Flash-Lite ±500/hari, Hydrogen 20/hari)
   cukup untuk tes pipa pada batas produksi kita sendiri (2 cerita/hari).
2. **Kalibrasi Fase 4 WAJIB PRODUKSI.** Aktivasi Tier 1 (menempel akun
   penagihan + isi saldo mulai Rp 81.000) adalah **syarat kalibrasi**, bukan
   pilihan menunggu free tier terbukti gagal — alasannya bias kualitas:
   kalibrasi di free tier akan menilai Hydrogen, bukan Neon yang akan
   dipakai produksi sungguhan. Mengaktifkan Tier 1 tidak mengubah peta
   rute; ia mengangkat `story-architect` ke Neon dan membuka kuota
   model gambar.
3. **Eskalasi Gerbang Kualitas.** Bila kalibrasi Fase 4 menemukan cerita lemah
   lolos peninjauan Hydrogen, peninjauan akhir `quality-gate` naik ke Neon —
   perubahan satu baris konfigurasi rute, diputuskan dari bukti kalibrasi.
4. **Langganan konsumen bukan jalan pintas.** Google AI Plus/Pro adalah
   langganan aplikasi konsumen; menurut dokumentasi Google sendiri ia **tidak
   memengaruhi kuota API sama sekali** dan bukan bagian dari desain ini.

## Satu kunci untuk semua peran

User cukup menyerahkan **satu `GEMINI_API_KEY`** — satu kali, lewat jalur aman
saat Fase 3 dimulai. Tidak ada konfigurasi model yang perlu diurus user di
mana pun: sistem memilih model di setiap panggilan mengikuti tabel di atas,
memantau jatah per model, dan mengalihkan ke cadangan sekelas bila jatah satu
model habis (galat 429 ditangani dengan jeda *backoff*, bukan kegagalan
cerita).

## Jangkauan luar Research Brief di Fase 3 (catatan spesifikasi penyambungan)

Catatan untuk ronde penyambungan Fase 3 — dari mana `research-brief` versi
produksi (program server) mengambil bahan luarnya:

- **API platform resmi** — data dari platform tempat konten diterbitkan,
  lewat jalur API resminya.
- **Grounding penelusuran web bawaan Gemini** — kemampuan penelusuran web
  yang melekat pada Gemini API, memakai `GEMINI_API_KEY` yang sama; inilah
  jangkauan web agen produksi.

Yang **bukan** sumbernya: **Agent Reach** adalah alat riset *waktu-desain*
di sisi Muse (dipakai Agen R&D dan Muse di lingkungan ini untuk riset
desain, audit, dan pencarian skill). Ia **tidak bisa dipanggil oleh
pipeline yang sudah terpasang** (program server Fase 3), jadi jangan
dirancang sebagai ketergantungan runtime.

## Amplop biaya (bila Tier 1 aktif)

Perkiraan dari harga terbit akhir 2026, dihitung pada batas pemutus arus
proyek sendiri:

- **Satuan operasional TUNGGAL adalah Rupiah (Rp / IDR).** Angka USD
  di dokumen ini hanya muncul sebagai *tarif hulu* Google (lihat rumus
  di bawah); semua amplop, saldo, dan plafon dinyatakan dalam Rp.
- **Saldo awal prabayar Tier 1: Rp 81.000.**
- **Realistis: Rp 65.000 – Rp 115.000 per bulan** (≈ Rp 1.100 –
  Rp 1.900 per cerita) — Neon hanya beberapa panggilan per hari,
  Hydrogen & Flash murah per panggilan, gambar hanya sesekali.
- **Plafon peringatan anggaran: `monthly_budget_cap_idr` =
  Rp 150.000 per bulan;** alarm Ops Guardian berbunyi pada serapan
  80% = **Rp 120.000**.
- **Terburuk pada batas pemutus arus penuh: Rp 195.000 per bulan** —
  bila setiap batas harian dipukul penuh setiap hari (2 cerita,
  4 gambar AI, revisi penuh).
- **Rumus baku biaya per eksekusi agen** (kolom `cost_estimate_idr`
  di `agent_run_logs`, bersama `model_id`, `input_tokens`,
  `output_tokens`; ringkasannya dibaca dari view
  `v_token_cost_summary_idr`):

  `cost_estimate_idr = round(((input_tokens / 1_000_000 * rate_in_usd) + (output_tokens / 1_000_000 * rate_out_usd) + (images_generated * rate_img_usd)) * usd_to_idr_rate, 2)`

  `rate_in_usd` / `rate_out_usd` / `rate_img_usd` adalah tarif hulu
  Google dalam USD untuk `model_id` terkait; `usd_to_idr_rate` adalah
  kurs acuan terkonfigurasi di `system_config` (default
  Rp 16.200). Blok mesinnya: `token_pricing_idr` di dalam
  `model_routing` pada `agents/agents.json`.
- **Foto profil tokoh dibuat sekali** per tokoh, disimpan sebagai aset, dan
  dipakai ulang di semua part dan cerita berikutnya — biaya berulangnya
  praktis nol; yang berulang hanya foto properti di dalam chat (maks
  2/cerita).
- Di free tier biaya uangnya **nol**; yang dibayar hanyalah jatah harian yang
  lebih sempit, dan itu ditanggung desain fallback di atas.

## Klarifikasi: siapa membuat gambarnya?

Sering tertukar, jadi ditegaskan di sini:

- **`chat-writer` menulis naskah** — Script JSON berisi teks dialog, cap waktu,
  status baca, dan penanda adegan. Ia **tidak** membuat gambar.
- **`renderer-archivist` membuat gambarnya** — mengubah naskah menjadi slide
  carousel bergaya tangkapan layar WhatsApp lewat `renderer/` Node.js
  (mesin utama, dual-viewport native), tanpa model bahasa. TheFake hanya
  pratinjau manual opsional.
- **`visual-evidence` membuat foto di dalam cerita** — hanya bila naskah memuat
  gelembung foto (foto bukti/properti), maksimal 2 gambar per cerita.

## Bendera — status sesudah WP-2 (semua DIRATIFIKASI)

- **PK-RUTE-01 — DIRATIFIKASI (WP-2, 2026-12-05).** Panggilan vision
  (Hydrogen) **hanya untuk cerita bergambar** (image_qc pra-render
  ambang >= 85 + verifikasi pasca-render); cerita teks murni dinilai
  deterministik oleh `visual_qc.py` + validasi DOM Playwright. Piagam
  Visual QC, Quality Gate, Visual Evidence, dan anchor A5 sudah
  diselaraskan.
- **PK-RUTE-02 — DIRATIFIKASI (WP-2, 2026-12-05).** Arsitek Cerita
  menjadi agen mandiri `story-architect` di graph v1.1 (lihat bagian
  di atas).
- **Field `suggested_model` SUDAH diselaraskan (WP-2).** Seluruh field
  `suggested_model` di `agents.json` kini mengikuti `model_routing`
  yang berlaku; tidak ada lagi model generik usang di field itu.
