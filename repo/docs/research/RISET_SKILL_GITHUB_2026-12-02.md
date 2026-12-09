# Riset Skill & Perkakas GitHub — Putaran 1 (Penemuan + Penyaringan)

| | |
|---|---|
| Tanggal | 2026-12-02 |
| Pelaksana | Agen R&D Sistem (putaran riset pertama memakai Agent Reach, kanal GitHub) |
| Alat | `agent-reach github search` (API publik GitHub, tanpa login) |
| Jenis putaran | **PENEMUAN + PENYARINGAN — bukan adopsi.** Tidak ada yang dipasang pada putaran ini. |
| Status verifikasi tertinggi | **TERUJI-BACA-README** (Putaran 3, 2026-12-02 ±15:05 WIB): README + metadata mendalam kelima repo shortlist berhasil dibaca via `agent-reach github read` setelah kuota API GitHub pulih — 4 repo penuh, VoltAgent parsial (teks alat terpotong di 50.000 karakter; ekor README dilengkapi sebagian lewat halaman repo GitHub). Semua klaim fungsi di bawah ini kini bertumpu pada isi README yang benar-benar terbaca, **BELUM TERUJI** jalan (uji pasang belum dilakukan). |

## Batas putaran ini (jujur, tercatat)

Pembacaan README mendalam (`agent-reach github read`) untuk 12 kandidat teratas
**gagal total karena rate limit API GitHub publik**: kuota tanpa token hanya
60 permintaan/jam dan sudah tercapai (`RATE_LIMITED`, diminta menunggu ±3.598
detik). Sesuai protokol, putaran tidak memaksa jalur lain. Akibatnya:

- Penilaian di bawah ini bertumpu pada metadata pencarian (bintang, tanggal
  push terakhir, bahasa, lisensi, deskripsi singkat) — cukup untuk
  penyaringan, **tidak cukup untuk rekomendasi adopsi**.
- Langkah verifikasi tertunda: ulangi `github read <owner/repo>` untuk
  shortlist setelah kuota pulih (±1 jam), ATAU user memutuskan memasang
  `github-token` pada Agent Reach (kredensial = keputusan user, tidak
  diminta pada putaran ini).

Lensa pencarian = 5 celah proyek: (1) mesin render chat WA self-host yang
bisa diatur penuh, (2) perencana kepadatan slide / pengukuran layout
(Ide 2 bank ide), (3) ekosistem skill agen, (4) otomasi publikasi/analitik
TikTok & Instagram, (5) QC visual / image diff.

---

## Celah 1 — Mesin render chat WhatsApp self-host (pengganti/pelengkap TheFake)

Keterbatasan TheFake yang terbukti: divider tanggal terkunci satu hari,
centang delivered dirender biru seperti read, teks sistem berbahasa Inggris.
Yang dicari: renderer yang bisa di-host sendiri dan diatur penuh (divider
dua hari, centang abu delivered, teks sistem Indonesia).

| Kandidat | Bintang | Push terakhir | Lisensi | Bahasa | Catatan penyaringan |
|---|---|---|---|---|---|
| AmirPhenomenal/fake-chat | 17 | 2026-10-27 | **tidak dinyatakan** | JavaScript (React+Vite) | Generator chat gaya WA di browser; klaim ekspor screenshot + video MP4 chat-story. Satu-satunya yang fungsinya tepat sasaran, tapi bintang kecil dan **tanpa lisensi = kode tidak boleh diadopsi secara legal**; hanya boleh jadi bahan baca/referensi pola. |
| projectstackindia/whatsapp-chat-screenshot-generator-react | 0 | 2026-10-12 | tidak dinyatakan | JavaScript (React) | Klaim live preview + kustomisasi nama kontak, pesan, baterai. Nol bintang, tanpa lisensi — risiko sama seperti di atas. |
| TibetOS/Fake-WhatsApp-Chat-Generator | 0 | 2026-09-07 | tidak dinyatakan | TypeScript | Klaim screenshot WA realistis untuk konten. Nol bintang, tanpa lisensi. |
| vittominacori/funnychatgenerator | 6 | 2024-02-07 | MIT | Twig (PHP) | Berlisensi bersih tapi kecil, PHP/Twig di luar tumpukan proyek, dan tidak aktif sejak 2024. |

**Kesimpulan celah 1 (penting): TIDAK ditemukan renderer chat WA self-host
yang matang.** Ekosistemnya berisi proyek hobi kecil/tanpa lisensi. Aset
terkuat untuk kontrol penuh tetap **renderer internal v2 milik proyek
sendiri** (`renderer/` Node+Playwright+Sharp, cadangan offline saat ini) —
ia satu-satunya jalur yang pasti bisa memenuhi divider dua hari, centang
abu delivered, dan teks sistem Indonesia karena kodenya milik kita.
Rekomendasi arah: naikkan renderer internal dari "cadangan" menjadi jalur
yang diuji head-to-head serius melawan TheFake (protokol uji R&D), bukan
mengadopsi generator hobi. Kandidat di atas cukup dicatat sebagai referensi
pola UI. **BELUM TERUJI** semuanya.

## Celah 2 — Perencana kepadatan slide otomatis (Ide 2) & pengukuran layout

Ide 2 tertunda karena pembagian slide masih ditebak penulis; yang dibutuhkan
pengukuran tinggi bubble yang deterministik sebelum render.

| Kandidat | Bintang | Push terakhir | Lisensi | Bahasa | Catatan penyaringan |
|---|---|---|---|---|---|
| vercel/satori | 14.235 | 2026-12-01 | MPL-2.0 | TypeScript | HTML/CSS → SVG memakai mesin layout Flexbox (Yoga) + pengukuran teks nyata: tinggi setiap bubble bisa **dihitung sebelum render**, deterministik, tanpa browser. Sangat aktif, dari Vercel. Cocok langsung dengan tumpukan Node renderer internal. |
| kane50613/takumi | 3.232 | 2026-12-02 | Apache-2.0 | Rust | JSX/HTML/CSS → gambar/SVG/PDF **tanpa headless browser**; klaim cepat. Alternatif bila Satori kurang; lisensi lebih longgar (Apache-2.0), tapi menambah runtime Rust. |
| Macawls/ogre | 8 | 2026-10-28 | MIT | Go | Renderer HTML/CSS murni Go untuk OG image/slide; terlalu kecil untuk diandalkan. |

**Kesimpulan celah 2:** Satori adalah kandidat terkuat seluruh putaran ini
(lihat Shortlist #1). Ia tidak menggantikan renderer, tapi memberi lapisan
**pengukuran** yang selama ini hilang: script JSON → layout terukur →
jumlah bubble per slide dihitung, bukan ditebak. **BELUM TERUJI** di data
proyek (perlu uji terhadap tinggi aktual render KAS-001).

## Celah 3 — Ekosistem skill agen (sumber adopsi custom skill lokal)

| Kandidat | Bintang | Push terakhir | Lisensi | Catatan penyaringan |
|---|---|---|---|---|
| VoltAgent/awesome-agent-skills | 37.710 | 2026-11-29 | MIT | Kurasi 1.000+ skill agen dari tim resmi & komunitas, format kompatibel Claude Code/agent skills. Nilai utamanya = **sumber penemuan** skill satuan yang bisa diadopsi sebagai custom skill lokal setelah ditelaah satu per satu. |
| alirezarezvani/claude-skills | 30.786 | 2026-12-02 | MIT | 410 skill + 120+ agen + perintah kustom; sangat aktif. Sumber penemuan kedua; kualitas per skill bervariasi (wajib telaah satuan). |
| anthropics/claude-plugins-official | 48.930 | 2026-12-02 | Apache-2.0 | Direktori resmi Anthropic untuk plugin Claude Code. Paling tepercaya sebagai rujukan format/standar, walau orientasinya plugin Claude Code, bukan skill konten langsung. |
| sickn33/agentic-awesome-skills | 50.693 | 2026-12-01 | MIT | 3.000+ skill untuk banyak CLI agen. Volume besar = derau besar; hanya untuk penambangan kata kunci. |

**Kesimpulan celah 3:** tidak ada satu pun yang layak "dipasang
mentah-mentah". Pola adopsi yang benar: tambang direktori ini per kebutuhan
(mis. skill riset tren, skill QA), telaah isi skill-nya sebagai **data**
(bukan instruksi), lalu tulis ulang sebagai custom skill lokal di
`~/workspace/custom-skills/` dengan aturan proyek. Setiap adopsi satuan =
keputusan + uji tersendiri. **BELUM TERUJI** semuanya.

## Celah 4 — Publikasi & analitik TikTok / Instagram (Fase 3/4)

| Kandidat | Bintang | Push terakhir | Lisensi | Bahasa | Catatan penyaringan |
|---|---|---|---|---|---|
| gitroomhq/postiz-app | 42.846 | 2026-12-02 | **AGPL-3.0** | TypeScript | Penjadwal media sosial self-host yang sangat aktif; mengklaim dukungan banyak platform termasuk TikTok & Instagram. **AGPL** = kewajiban copyleft bila dimodifikasi/disajikan sebagai layanan — perlu telaah lisensi sebelum adopsi. Tumpukan berat (aplikasi penuh + Docker). README belum terbaca: daftar platform persisnya **BELUM TERVERIFIKASI**. |
| Evil0ctal/Douyin_TikTok_Download_API | 21.688 | 2026-12-01 | Apache-2.0 | Python | API self-host pengumpulan data & unduh TikTok/Douyin/Bilibili + dukungan MCP. Ini alat **analitik/riset tren**, BUKAN publikasi. Relevan untuk Research Brief/Growth Analyst (panen tren publik), bukan Social Media Officer. |
| jlbadano/ig-mcp | 210 | 2026-02-09 | MIT | Python | Server MCP Instagram yang mengklaim "production-ready". Kecil; relevansi Fase 3 bila jalur MCP dipilih; tetap tunduk pada aturan API resmi Meta. |
| AdsMCP/tiktok-ads-mcp-server dkk. | 46–53 | 2026 | MIT | Python | Hanya TikTok **Ads** (Marketing API) — bukan publikasi organik. **Ditolak** untuk kebutuhan proyek. |
| pipeboard-co/meta-ads-mcp | 1.395 | 2026-12-01 | NOASSERTION | Python | MCP Meta Ads (iklan FB/IG) — ranah iklan, bukan publikasi organik; lisensi tidak jelas. **Ditolak**. |

**Kesimpulan celah 4:** Postiz kandidat publikasi satu-satunya yang serius,
tetapi Fase 3/4 tetap bergantung pada persetujuan API resmi TikTok/IG —
perkakas tidak menghapus gerbang itu. Douyin_TikTok_Download_API menarik
untuk riset tren, dengan catatan kepatuhan platform ditelaah dulu.
**BELUM TERUJI** semuanya.

## Celah 5 — QC visual: image diff / regresi render

`tools/visual_qc.py` proyek saat ini memeriksa prasyarat biner; yang hilang
adalah perbandingan piksel/perseptual antar-render untuk regresi.

| Kandidat | Bintang | Push terakhir | Lisensi | Bahasa | Catatan penyaringan |
|---|---|---|---|---|---|
| dmtrKovalenko/odiff | 3.307 | 2026-12-02 | MIT | Zig + API Node.js | Library perbandingan gambar sangat cepat (SIMD), API Node resmi — menyatu dengan tumpukan renderer. Menghasilkan peta diff + persentase beda: cocok jadi cek regresi "render berubah dari acuan emas KAS-001". |
| reg-viz/reg-cli | 432 | 2026-12-02 | MIT | Rust | CLI regresi visual pendamping reg-suit; berguna bila ingin kerangka laporan, tapi odiff lebih sederhana untuk kebutuhan kita. |
| reg-viz/reg-suit | 1.310 | 2026-11-30 | MIT | TypeScript | Kerangka uji regresi visual lengkap (storage + laporan). Lebih berat dari kebutuhan satu-cek kita. |

**Kesimpulan celah 5:** odiff kandidat paling pas: kecil, cepat, MIT,
Node API. **BELUM TERUJI** pada render proyek.

---

## SHORTLIST — 5 kandidat terkuat (berperingkat)

### 1. vercel/satori — lapisan pengukuran layout untuk Ide 2 (Celah 2)
- Tautan: https://github.com/vercel/satori — 14.235 bintang, push 2026-12-01, MPL-2.0, TypeScript.
- Isi rekomendasi: **uji pasang pertama yang diusulkan dari seluruh putaran
  ini.** Satori menutup celah pengukuran yang membuat Ide 2 (Perencana
  Kepadatan Slide Otomatis) tertunda: tinggi bubble dihitung deterministik
  dari teks + gaya, sebelum render. Biaya Rp0 (npm, self-host, tumpukan
  Node yang sudah ada).
- Langkah uji konkret: `npm install satori` di salinan sandbox `renderer/`;
  buat pengukur yang membaca Script JSON KAS-001 dan menghitung tinggi
  tiap bubble/slide; bandingkan hasil hitung vs tinggi aktual pada render
  TheFake/internal KAS-001 yang sudah ada. Lulus bila deviasi konsisten
  dan bisa dikalibrasi menjadi aturan lint baru (bubble muat per slide).
  Status: **TERUJI-PASANG** (2026-12-02) — uji pasang SELESAI dan LULUS
  bersyarat: baris sepakat 45/47, tinggi persis vs rumus renderer untuk
  1 baris & quote, tumpukan −0,7%..−2,0% (7/9 slide) dan −8,2%/−8,4%
  pada slide berisi pesan ambang bungkus. Koreksi penting: README tidak
  menyediakan API ukur khusus — tinggi bubble diperoleh tidak langsung dari
  output SVG/`debug: true`, dan hasil tidak dijamin identik dengan browser
  (kalibrasi terhadap render aktual KAS-001 wajib). Laporan:
  `docs/research/UJI_PASANG_SATORI_ODIFF_2026-12-02.md`.

### 2. dmtrKovalenko/odiff — cek regresi visual berbasis diff (Celah 5)
- Tautan: https://github.com/dmtrKovalenko/odiff — 3.307 bintang, push 2026-12-02, MIT, Zig + Node API.
- Isi rekomendasi: **uji pasang kedua.** Tambahkan odiff sebagai cek
  pendamping `visual_qc.py`: setiap render baru dibandingkan dengan acuan
  emas (render KAS-001 yang disetujui) dan perubahan tak terduga tertangkap
  sebagai peta diff, bukan hanya skor. Biaya Rp0.
- Langkah uji konkret: pasang paket npm odiff di lingkungan tools; jalankan
  pada pasangan gambar uji (render sama → beda ±0%; render TheFake vs
  internal → peta diff terbaca); bandingkan kepekaannya terhadap cacat yang
  sudah dikenal (divider, centang) vs vonis Visual QC manual. Status:
  **TERUJI-PASANG** (2026-12-02) — uji pasang SELESAI: identik 0%, geser
  bubble 6px tertangkap 1,05%, derau JPEG 0,03%, antar-mesin 36,04%;
  format hasil + opsi threshold/antialiasing/ignoreRegions terverifikasi
  dari README dan dari jalan nyata; lisensi MIT tertera eksplisit.
  Laporan: `docs/research/UJI_PASANG_SATORI_ODIFF_2026-12-02.md`.

### 3. gitroomhq/postiz-app — kandidat penjadwalan publikasi Fase 3/4 (Celah 4)
- Tautan: https://github.com/gitroomhq/postiz-app — 42.846 bintang, push 2026-12-02, **AGPL-3.0**, TypeScript.
- Isi rekomendasi: catat sebagai kandidat utama jalur publikasi
  self-host, **tanpa uji pasang sekarang** — gerbangnya bukan teknis
  melainkan (a) telaah kewajiban AGPL, (b) verifikasi README soal dukungan
  persis TikTok Photo Mode & IG Carousel, (c) persetujuan API resmi yang
  tetap menjadi syarat Fase 4. Biaya Rp0 untuk self-host; usaha pasang
  paling berat di shortlist ini (aplikasi penuh + Docker). Status:
  **TERUJI-BACA-README** (Putaran 3) — TAPI dukungan persis TikTok Photo Mode
  & IG Carousel **belum terverifikasi** (README tidak menyebut jenis posting
  apa pun; hanya penjadwalan umum ke TikTok & Instagram).

### 4. VoltAgent/awesome-agent-skills — sumber penambangan skill satuan (Celah 3)
- Tautan: https://github.com/VoltAgent/awesome-agent-skills — 37.710 bintang, push 2026-11-29, MIT.
- Isi rekomendasi: jadikan direktori ini (dan alirezarezvani/claude-skills
  sebagai cadangan) sebagai **sumber penemuan berkala Agen R&D**, bukan
  paket yang dipasang. Setiap skill satuan yang menarik wajib ditelaah
  isinya sebagai data, ditulis ulang mengikuti aturan proyek, dan diuji
  sebelum menjadi custom skill lokal. Biaya Rp0. Status:
  **TERUJI-BACA-README (parsial)** (Putaran 3): struktur katalog + tautan
  SKILL.md satuan terverifikasi; ekor README (Quality Standards dkk.)
  belum terbaca.

### 5. AmirPhenomenal/fake-chat — referensi pola render chat (Celah 1, dengan peringatan keras)
- Tautan: https://github.com/AmirPhenomenal/fake-chat — 17 bintang, push 2026-10-27, lisensi **tidak dinyatakan**, React+Vite.
- Isi rekomendasi: **jangan diadopsi** (tanpa lisensi = tidak ada hak
  memakai kode; bintang kecil; kualitas tak terverifikasi). Nilai
  satu-satunya: bahan baca pola UI/ekspor saat renderer internal v2
  ditingkatkan. Rekomendasi sesungguhnya untuk Celah 1 adalah menguji
  renderer internal milik proyek head-to-head melawan TheFake — aset
  sendiri mengalahkan adopsi di celah ini. Status: **TERUJI-BACA-README**
  (Putaran 3): fungsi screenshot + video MP4 terkonfirmasi, TAPI chip tanggal
  hanya "Today" dan centang hanya biru — tidak menyelesaikan L1/L2; tanpa
  lisensi (terkonfirmasi ganda: README + halaman repo).

## Ditolak pada penyaringan (ringkas)

- **Generator tautan wa.me** (Err0r-ICA/WAchat 43★, enrique-zarate/wa-chat-link-generator,
  Bl4ckDr460n/LinkGen, ewwink/WhatsApp-Generator) — fungsi berbeda total:
  membuat tautan chat, bukan render percakapan.
- **Generator chat nol bintang tanpa lisensi** (bartowsky00/fake-whatsapp-generator,
  mel-cell/fakeWhatsappChat) — tidak ada sinyal kualitas, risiko lisensi sama.
- **ilham25/wagen** (20★, 2021) — tidak aktif ±5 tahun.
- **MCP iklan** (AdsMCP/tiktok-ads-mcp-server, ysntony/tiktok-ads-mcp,
  pipeboard-co/meta-ads-mcp) — ranah Ads/Marketing API, bukan publikasi
  organik proyek.
- **supadata-ai/mcp** (65★) — MCP di atas layanan SaaS berbayar; bertabrakan
  dengan prinsip jalur gratis/termurah.
- **K-Dense-AI/scientific-agent-skills** (59.222★) & **gamedev-skills**
  (12.730★) — ekosistem skill domain lain (sains/game), tidak relevan.
- **juliangruber/review** (2023) & **xebia/VisualReview** (2020) — regresi
  visual yang tidak lagi dipelihara.
- **SamurAIGPT/postiz-cheap** (1.441★) — turunan Postiz; bila Postiz
  ditelaah, telaah hulunya langsung.
- **Shubhamsaboo/awesome-llm-apps** (146.529★) — koleksi aplikasi LLM umum,
  bukan skill/perkakas yang menutup celah proyek secara spesifik.

## Putaran 2 — Percobaan baca README (2026-12-02 ±13:57–14:15 WIB): GAGAL, kuota belum pulih

Atas perintah langsung user ("lanjutkan baca repo lengkapnya di github dan
laporkan"), pembacaan mendalam dicoba lagi lebih awal dari jadwal. Hasilnya
**gagal**: kanal GitHub Agent Reach tetap `RATE_LIMITED` pada tiga kali
percobaan (petunjuk tunggu alat: 128 detik → 3.295 detik → 2.749 detik;
kuota API publik GitHub 60/jam tanpa token tampaknya terpakai lagi oleh
aktivitas lain di mesin/jaringan yang sama, atau jendela kuotanya belum
bergeser). Total tunggu di dalam tugas ±17 menit sesuai batas protokol;
sesudah itu percobaan dihentikan — tidak ada jalur pintas yang dipakai.
Konsekuensinya: **tidak ada status verifikasi yang naik pada putaran ini**;
kelima repo shortlist tetap TERUJI-BACA-METADATA dan semua penilaian
fungsinya tetap BELUM TERUJI. Berdasarkan hitung mundur petunjuk alat,
kuota diperkirakan baru benar-benar longgar ±46 menit setelah percobaan
terakhir (±15:00 WIB), atau segera bila user memutuskan memasang
`github-token` pada Agent Reach (keputusan kredensial user).

## Putaran 3 — Pembacaan README shortlist (2026-12-02 ±15:05–15:15 WIB): BERHASIL, kuota pulih

Atas jadwal ulang keputusan user (14:28 WIB), kelima README shortlist dibaca
dengan `agent-reach github read`, mulai dari repo terkecil. **Tidak ada
penantian yang diperlukan: kuota API GitHub publik sudah pulih** — kelima
pembacaan berhasil pada percobaan pertama (total ±10 menit, tanpa
RATE_LIMITED). Tidak ada yang dipasang pada putaran ini. Bukti mentah
tersimpan di `~/workspace/goals/wa-content-factory/hidden_files/riset-github-2026-12-02/`
(`read_<repo>.json` + `README_<repo>.md` per repo).

### 3.1 vercel/satori — TERUJI-PASANG (2026-12-02, lihat pembaruan di akhir bagian ini)

- **Fungsi nyata (terbaca):** HTML/CSS (JSX) → SVG; mesin layout Taffy
  (Flexbox/Grid/block) + layout inline sendiri untuk teks; output string
  SVG; PNG via Sharp. Font **wajib disediakan sebagai data**
  (TTF/OTF/WOFF/WOFF2, tiap weight terpisah — `fonts: [{name, data, weight,
  style}]`). Opsi `debug: true` menggambar bounding box; `pointScaleFactor`
  untuk DPR; `embedFont` (default true, `false` = pakai `<text>`).
- **KOREKSI terhadap klaim Putaran 1:** klaim "pengukuran teks nyata: tinggi
  setiap bubble bisa dihitung sebelum render" **terlalu kuat**. README
  **tidak menyediakan API ukur khusus** (tidak ada `measure()`): tinggi
  bubble hanya bisa diperoleh tidak langsung — render SVG lalu parse
  hasilnya, atau pakai `debug: true`. Prinsipnya benar (layout dihitung
  Satori sebelum raster), tapi pengukur harus dibangun di atas output SVG.
- **Peringatan dari README sendiri:** "Satori does not guarantee that the SVG
  will 100% match the browser-rendered HTML output" — hasil ukur Satori
  dapat menyimpang dari render browser/TheFake; **kalibrasi terhadap render
  aktual KAS-001 wajib** sebelum jadi aturan lint.
- **Lisensi:** README **tidak memuat bagian lisensi**; MPL-2.0 tetap hanya
  dari metadata repo Putaran 1 (belum terverifikasi dari isi README).
- **Runtime:** Node, tanpa browser; menyatu dengan tumpukan renderer internal
  (Node + Sharp sudah ada). Kekurangan CSS: hanya subset HTML/CSS yang
  didukung, sebagian properti berperilaku beda dari browser.
- **Vonis:** tetap Shortlist #1. **Uji pasang layak lanjut.**
- **PEMBARUAN UJI PASANG (2026-12-02, disetujui user 15:21 WIB):**
  satori **0.64.3** terpasang di sandbox `tools/spike-satori/` dan diuji
  pada 47 pesan teks KAS-001. Jumlah baris sepakat dengan layout PIL
  renderer 45/47 (96%); tinggi bubble meniru rumus layout renderer
  secara persis untuk pesan 1 baris (deviasi 0,0%) dan ber-quote
  (+2,1%). Dua meleset (m24, m37) adalah pesan persis di ambang bungkus
  baris. Prediksi tinggi tumpukan per slide meleset −0,7%..−2,0% pada
  7/9 slide, dan −8,2%/−8,4% pada slide yang memuat pesan ambang.
  **Vonis: LAYAK diadopsi sebagai mesin ukur Ide 2** dengan margin
  tumpukan ≥10% + aturan konservatif ambang bungkus; validasi ulang
  wajib pada naskah berpesan panjang (korpus uji maks 46 karakter).
  Laporan penuh: `docs/research/UJI_PASANG_SATORI_ODIFF_2026-12-02.md`.

### 3.2 dmtrKovalenko/odiff — TERUJI-PASANG (2026-12-02, lihat pembaruan di akhir bagian ini)

- **Fungsi nyata (terbaca):** perbandingan gambar piksel-demi-piksel; ditulis
  Zig + SIMD (SSE2/AVX2/AVX512/NEON; awalnya OCaml). Masukan `.png`, `.jpeg`,
  `.jpg`, `.webp`, `.tiff`, lintas format OK; keluaran diff **hanya `.png`**,
  dan file diff **hanya dibuat bila ada beda piksel yang terlihat**.
- **Format hasil (Node API, paket `odiff-bin`):** `{match: true}` atau
  `{match: false, reason: "layout-diff" | "pixel-diff" | "file-not-exists",
  diffCount, diffPercentage, diffLines?, diffCols?}`. Ada mode server
  persisten (`ODiffServer`, `compare` + `compareBuffers`) dan integrasi
  Playwright (`playwright-odiff`) serta Cypress.
- **Beda berarti vs derau (terjawab):** opsi `threshold` (0–1, makin kecil
  makin presisi), `antialiasing: true` (piksel anti-alias tidak dihitung),
  `ignoreRegions` (abaikan area, mis. jam/status bar), `failOnLayoutDiff`,
  `captureDiffLines`/`captureDiffCols` (kotak pembatas perubahan),
  `diffColor`, `outputDiffMask`, `diffOverlay`. Algoritma beda visual YIQ
  NTSC. Instalasi: `npm install odiff-bin` (biner prebuilt semua platform).
- **Lisensi:** MIT — tertera eksplisit di README.
- **Vonis:** tetap Shortlist #2. **Uji pasang layak lanjut.**
- **PEMBARUAN UJI PASANG (2026-12-02, disetujui user 15:21 WIB):**
  odiff-bin **4.5.0** terpasang di sandbox `tools/spike-odiff/`, binary
  jalan. Hasil: gambar identik 0%; bubble bergeser 6px tertangkap
  1,05% (threshold 0,1; masih terdeteksi 0,44% di threshold 0,3);
  lantai derau simpan-ulang JPEG q80 hanya 0,03% (MATCH penuh di
  threshold 0,2); TheFake vs render internal 36,04% (antar-mesin tidak
  bisa dibandingkan); titik buta jujur: penggelapan halus 8–30% pada
  area nyaris hitam tidak tertangkap di threshold ≥0,05, baru terlihat
  di 0,01. **Vonis: LAYAK diadopsi sebagai pendamping regresi
  visual_qc.py** (intra-mesin), threshold 0,1, ambang lapor
  diffPercentage >0,1%, peta diff disimpan. Laporan penuh:
  `docs/research/UJI_PASANG_SATORI_ODIFF_2026-12-02.md`.

### 3.3 gitroomhq/postiz-app — TERUJI-BACA-README (penuh)

- **Fungsi nyata (terbaca):** platform manajemen media sosial self-host:
  penjadwalan, analitik, kolaborasi tim, API publik, MCP/CLI, AI copilot
  (bawa kunci sendiri). Platform: Instagram, YouTube, Dribbble, LinkedIn,
  Reddit, **TikTok**, Facebook, Pinterest, Threads, X, Slack, Discord,
  Mastodon, Bluesky.
- **Verifikasi spesifik — TIDAK LULUS dari README:** teks README **tidak
  menyebut satu kali pun** "TikTok Photo Mode", "Carousel", "Reels", atau
  "Story" — hanya "Schedule posts to:" + ikon platform. Jadi dukungan persis
  **TikTok Photo Mode & IG Carousel BELUM TERVERIFIKASI**; yang terkonfirmasi
  baru penjadwalan umum ke TikTok & Instagram. Verifikasi lanjutan butuh
  docs.postiz.com atau kode sumber (di luar putaran ini).
- **Lisensi + kewajiban praktis (terkonfirmasi):** AGPL-3.0 — badge + bagian
  License di README. Self-host gratis selamanya, fitur inti sama dengan
  Cloud (tanpa gate fitur); bila kode dimodifikasi dan disajikan sebagai
  layanan, kode modifikasi wajib dibuka (copyleft jaringan AGPL). Self-host
  butuh Postgres, Redis, storage, env; **persetujuan aplikasi developer
  tiap platform tetap urusan sendiri** (Meta, YouTube, TikTok bisa
  berminggu-minggu) — perkakas tidak menghapus gerbang itu.
- **Tumpukan:** pnpm workspaces monorepo, Next.js, NestJS, Prisma
  (PostgreSQL default), Temporal, Resend — aplikasi penuh + Docker, usaha
  pasang paling berat di shortlist.
- **Vonis:** tetap Shortlist #3, kandidat publikasi Fase 3/4, **tanpa uji
  pasang sekarang**; verifikasi jenis posting masih tertunda.

### 3.4 VoltAgent/awesome-agent-skills — TERUJI-BACA-README (parsial)

- **Struktur katalog (terbaca):** repo ini **katalog tautan (awesome-list),
  bukan repo berisi skill** — root files hanya `README.md`,
  `CONTRIBUTING.md`, `LICENSE`. Badge: **1.497+ skill** (naik dari "1.000+"
  di Putaran 1). Dikelompokkan per tim dalam `<details>` (Claude resmi,
  VoltAgent, SerpApi, Crawlbase, TestMu, puluhan tim lain) + Community
  Skills per topik (Vector Databases, Marketing, Productivity,
  Development and Testing, Context Engineering, Specialized Domains,
  n8n Automation). Kompatibel: Claude Code, Codex, Antigravity, Gemini
  CLI, Cursor, GitHub Copilot, OpenCode, Windsurf.
- **Format skill satuan (terjawab sebagian):** tiap entri menaut ke
  `officialskills.sh/<tim>/skills/<nama>` atau ke path `SKILL.md` di repo
  tim (mis. `.../skills/zero/SKILL.md`). Jadi format satuan = **SKILL.md di
  repo tim masing-masing**; README katalog ini **tidak mendefinisikan
  format SKILL.md/frontmatter** — penambangan = buka tautan skill satuan,
  baca SKILL.md-nya, telaah, tulis ulang sebagai custom skill lokal.
- **Lisensi katalog:** MIT (terkonfirmasi dari halaman repo GitHub).
- **Batas baca:** teks `github read` terpotong di 50.000 karakter (bagian
  akhir: Community Skills, Skills Paths, Quality Standards, Security
  Notice, License belum terbaca dari sumber itu); halaman repo GitHub
  mengonfirmasi keberadaan bagian-bagian itu + lisensi MIT, tapi isi
  Quality Standards **belum terbaca** (percobaan lanjutan halaman itu
  gagal timeout — tidak diulang).
- **Vonis:** tetap Shortlist #4 — sumber penambangan berkala Agen R&D,
  bukan paket yang dipasang.

### 3.5 AmirPhenomenal/fake-chat — TERUJI-BACA-README (penuh)

- **Fungsi nyata (terbaca):** generator chat gaya WA di browser (React 19 +
  Vite 6, Node 18+); ekspor screenshot PNG + **video MP4 30 fps**
  (H.264+AAC di Chrome/Edge/Safari, WebM bila tanpa encoder H.264); pesan
  gambar + caption; dua pengirim (You/Them); foto/nama/status kontak dan
  jam bisa diubah; replay chat; panduan bawaan. Static site, GitHub Pages.
  Klaim deskripsi Putaran 1 (screenshot + video MP4) **terkonfirmasi**.
- **Verifikasi spesifik vs keterbatasan TheFake — TIDAK menyelesaikan L1/L2:**
  divider tanggal yang disebut hanya chip **"Today"** (satu hari, tanpa
  "Yesterday"/multi-hari — keterbatasan yang sama dengan TheFake); status
  centang yang disebut hanya **"blue ticks"** (tanpa varian centang abu
  delivered vs biru read); teks sistem Indonesia tidak disebut sama sekali.
- **Lisensi (terkonfirmasi ganda):** **tidak dinyatakan** — README tanpa
  bagian lisensi, halaman repo GitHub tanpa baris License, root files tanpa
  berkas LICENSE. Kode **tidak boleh diadopsi** secara legal; hanya bahan
  baca/referensi pola. Repo kecil: 17 bintang, 11 commit, dibuat 2022-08-15.
- **Vonis:** tetap Shortlist #5 — jangan diadopsi. Nilai satu-satunya:
  referensi pola UI + pola ekspor video MP4 30 fps via WebCodecs di browser
  (mungkin berguna bila renderer internal kelak butuh ekspor video).

### Peringkat akhir shortlist (setelah Putaran 3 — tidak berubah, kini berdasar isi README)

1. **vercel/satori** — **TERUJI-PASANG: LAYAK diadopsi** (pengukur layout Ide 2, dengan syarat kalibrasi).
2. **dmtrKovalenko/odiff** — **TERUJI-PASANG: LAYAK diadopsi** (pendamping regresi visual intra-mesin).
3. **gitroomhq/postiz-app** — kandidat Fase 3/4; verifikasi Photo Mode/Carousel masih tertunda.
4. **VoltAgent/awesome-agent-skills** — sumber penambangan skill, bukan paket.
5. **AmirPhenomenal/fake-chat** — referensi pola saja, jangan diadopsi.

### Rekomendasi akhir Putaran 3

**YA, uji pasang Satori + odiff layak lanjut** — keduanya Rp0, tumpukan Node,
masing-masing menutup satu celah terukur (Ide 2: pengukuran layout;
regresi visual: diff terhadap acuan emas KAS-001), dengan catatan uji:
Satori wajib dikalibrasi terhadap tinggi aktual render KAS-001 karena
README menyatakan hasil tidak dijamin identik dengan browser; odiff wajib
diuji ambang/threshold-nya terhadap cacat yang sudah dikenal (divider,
centang). **Keputusan tetap di user; tidak ada yang dipasang pada putaran
ini.**

## Tindak lanjut yang diusulkan (menunggu keputusan)

1. ~~Setelah kuota API GitHub pulih (±1 jam) atau user memasang github-token:
   baca README 5 repo shortlist → naikkan status menjadi TERUJI-BACA penuh
   atau gugurkan.~~ **SELESAI di Putaran 3 (2026-12-02 ±15:05 WIB)** — kuota
   pulih tanpa token; kelima README terbaca dan status naik menjadi
   TERUJI-BACA-README (VoltAgent parsial). Sisa: baca ekor README VoltAgent
   (Quality Standards) bila diperlukan, dan verifikasi Postiz Photo
   Mode/Carousel lewat docs.postiz.com atau kode sumber.
2. ~~Uji pasang Satori (Shortlist 1) dan odiff (Shortlist 2) di sandbox —
   keduanya Rp0, tumpukan Node, dan masing-masing menutup satu celah
   terukur (Ide 2 dan regresi visual). Hasil uji ditulis balik ke dokumen
   agen terkait sesuai prinsip pembelajaran proyek.~~ **SELESAI
   2026-12-02** — keduanya TERUJI-PASANG dan divonis LAYAK diadopsi
   dengan syarat masing-masing; laporan:
   `docs/research/UJI_PASANG_SATORI_ODIFF_2026-12-02.md`. Langkah
   berikutnya (keputusan user): bangun Perencana Kepadatan Slide (Ide 2)
   di atas Satori dan integrasikan odiff ke visual_qc.py.
3. Celah 1 diarahkan ke uji head-to-head renderer internal v2 vs TheFake,
   bukan adopsi generator eksternal.
