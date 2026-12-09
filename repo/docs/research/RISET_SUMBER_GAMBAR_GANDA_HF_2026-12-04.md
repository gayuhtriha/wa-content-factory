# Riset: Sumber Gambar Ganda — API Gemini vs Manual Hugging Face Gratis

**Tanggal:** 4 Desember 2026
**Sumber arahan:** ide user 2026-12-04 00:30 WIB — metode "saling silang"
dua sumber untuk gambar pendukung (foto bukti di chat + foto profil
tokoh): Sumber 1 = generasi API Gemini (kelas Nano Banana, berbayar,
Tier 1); Sumber 2 = generasi **manual di Hugging Face memakai model
gratis**, pola kerja yang sama seperti render manual TheFake (manusia/
agen mengoperasikan antarmuka web, hasilnya masuk pipa yang sama).
Kedua sumber dinilai sub-gate QC Gambar Pendukung yang sama
(`docs/DESAIN_QC_GAMBAR_DAN_PROPS.md`), sumber tiap gambar dicatat, dan
mutu dibandingkan lewat metrik M12/M13 per sumber.
**Mandat:** riset berkelanjutan user 2026-12-03 22:26 — skema lebih
optimal boleh dari sumber mana pun asal relevan dan **terbukti**
memperbaiki sistem ini.
**Penanggung jawab:** Agen R&D. Konsumen temuan: Visual Authenticity QC
(pemilik desain sub-gate gambar).
**Delegasi:** user → Muse (Orchestrator) → Agen R&D (riset ini).
**Status:** RISET — belum ada yang diterapkan. Keputusan di Bagian 7.

---

## Ringkasan jawaban

- **Jalur gratis HF yang benar-benar hidup hari ini hanya satu:
  Spaces ZeroGPU.** Kuota resmi: 2 menit GPU/hari tanpa login,
  **5 menit/hari dengan akun gratis**, 40 menit/hari PRO. Cukup untuk
  volume kita (maks 2 gambar AI/cerita, ≤ 2 cerita/hari) untuk foto
  bukti — tetapi mepet, dan antrean adalah biaya waktu nyata.
- **Inference API gratis HF sudah tidak ada.** Sejak akhir 2026 akun
  gratis mendapat **nol kredit** Inference Providers (dokumen resmi HF:
  "Free Users — Monthly Credits: None"). Klaim lama "±1.000 request
  gratis/hari" sudah kedaluwarsa. Jalur API HF = berbayar, jadi bukan
  pesaing gratis; yang gratis hanyalah Spaces.
- **Pilot langsung dari mesin proyek GAGAL tanpa akun user** — dua
  Space ZeroGPU resmi yang dicoba menolak alokasi GPU untuk panggilan
  API anonim (bukti di `output/hf-pilot/PILOT_LOG.md`). Kuota anonim
  dokumen berlaku lewat antarmuka web, bukan panggilan terprogram.
  Maka Sumber 2 versi "agen memanggil API Space diam-diam" **tidak
  ada**; yang ada adalah persis pola yang user usulkan: **manual lewat
  web** (atau token akun user lewat serah terima aman — keputusan user).
- **Model gratis yang aman lisensinya untuk akun yang dimonetisasi
  ada dan kuat**: FLUX.1-schnell, FLUX.2 [klein] 4B, keluarga
  Qwen-Image/Qwen-Image-Edit, Z-Image-Turbo — semuanya Apache 2.0.
  Sebaliknya **seluruh keluarga FLUX [dev] (termasuk Kontext [dev] dan
  PuLID yang menumpang FLUX.1-dev) berlisensi non-komersial** dan
  tidak aman untuk konten terbit berbayar — jebakan lisensi paling
  penting di riset ini (Bagian 4).
- **Konsistensi tokoh adalah celah nyata HF-gratis vs Nano Banana**,
  tetapi kebutuhan kita lebih ringan dari kedengarannya: foto profil
  dibuat **sekali** lalu dipakai ulang (konsistensi dijaga pemakaian
  ulang aset, bukan generasi berulang), dan foto bukti jarang boleh
  menampilkan wajah jelas (aturan niche mistis + realisme bukti).
  Celah itu diuji, bukan diasumsikan — lewat protokol head-to-head
  Bagian 5.
- **Rekomendasi: ADOPSI DENGAN BATAS** — Sumber 2 (HF manual) disahkan
  sebagai sumber silang untuk **foto bukti** memakai daftar putih
  model Apache 2.0; foto profil tetap API-dulu sampai jalur referensi
  HF lolos uji konsistensi head-to-head; model berlisensi
  non-komersial **dilarang** untuk output terbit. Semua pengesahan
  mutu menunggu bukti protokol Bagian 5, bukan klaim riset ini.

---

## Bagian 1 — Jalur gratis HF yang terverifikasi (Pertanyaan Riset 1)

Semua angka di bagian ini dari dokumen resmi Hugging Face yang dibuka
langsung pada 2026-12-04, bukan dari artikel pihak ketiga.

### 1.1 Spaces ZeroGPU — satu-satunya jalur gratis yang hidup

Dokumen resmi (`huggingface.co/docs/hub/spaces-zerogpu`, dibuka
2026-12-04):

| Tingkat akun | Kuota GPU harian | Prioritas antrean |
|---|---|---|
| Tanpa login | 2 menit | Rendah |
| **Akun gratis** | **5 menit** | Sedang |
| PRO ($9/bln) | 40 menit (bisa diperpanjang $1/10 menit dari kredit) | Tertinggi |
| Team | 40 menit | Tertinggi |
| Enterprise | 60 menit | Tertinggi |

Fakta pendamping dari dokumen yang sama:

- Kuota reset tepat 24 jam sesudah pemakaian GPU pertama.
- GPU-nya bersama (RTX Pro 6000 Blackwell, dibagi dua untuk ukuran
  `large` = 48GB; ukuran `xlarge` membakar kuota **2x**).
- Sisa kuota memengaruhi prioritas antrean — jam sibuk berarti tunggu.
- Tiap Space menetapkan sendiri durasi GPU yang "dipesan" per
  panggilan; Space yang durasinya longgar bisa mengunci kuota lebih
  besar dari waktu generasi sebenarnya (keluhan ini tercatat di forum
  HF — label: laporan komunitas, bukan dokumen resmi).
- Akun gratis yang baik (email terverifikasi, umur akun > 30 hari)
  boleh meng-host sampai 2 Space ZeroGPU sendiri — relevan hanya bila
  suatu hari kita mau Space privat; bukan kebutuhan sekarang.

**Hitungan volume kita:** FLUX.1-schnell 4 langkah di GPU kelas ini
berorde detik per gambar; Qwen-Image/FLUX.2-dev jauh lebih lambat, dan
model edit 20B (Qwen-Image-Edit) pada ukuran `xlarge` membakar kuota
2x. Dengan 5 menit/hari, perkiraan realistis: **±5–15 gambar/hari**
untuk model cepat (schnell/Z-Image-Turbo), **±2–5 gambar/hari** untuk
model edit besar. Kebutuhan produksi kita: ≤ 4 gambar baru/hari +
regenerasi di dalam anggaran yang sama. **Cukup untuk foto bukti;
tidak cukup longgar untuk eksperimen bebas** — kalibrasi head-to-head
(Bagian 5) sendiri akan makan kuota beberapa hari, dan itu memang
harga pembuktiannya.

Space resmi yang terkonfirmasi hidup (dari direktori & liputan yang
dicek 2026-12): Space resmi Black Forest Labs untuk FLUX.1-schnell,
Space resmi Alibaba/Tongyi untuk Qwen-Image dan Z-Image-Turbo, Space
resmi Stability untuk SD 3.5. Space komunitas jumlahnya ratusan —
untuk produksi, **Space resmi penerbit model didahulukan** (Space
komunitas bisa mati/diubah pemiliknya kapan saja; itu risiko
ketersediaan, dicatat apa adanya).

### 1.2 Inference Providers / Inference API — gratisnya SUDAH MATI

Dokumen resmi (`huggingface.co/docs/inference-providers/pricing`,
dibuka 2026-12-04): akun gratis = **kredit bulanan "None"**; memakai
Inference Providers harus membeli kredit atau naik PRO ($9/bln,
termasuk kredit $2/bln). Harga diteruskan dari penyedia tanpa markup
HF. Konfirmasi silang: tiga penelusuran pihak ketiga (Nov 2026)
melaporkan hal yang sama, termasuk uji panggilan nyata dari akun
gratis yang kembali HTTP 402. Percobaan kami sendiri ke router HF
tanpa token juga tidak melayani (lihat log pilot).

**Artinya:** tidak ada jalur API HF gratis. Siapa pun yang menyarankan
"pakai Inference API gratis HF" memakai peta lama. Jalur API HF hanya
masuk akal sebagai *berbayar murah* (mis. FLUX.1-dev ±$0,0012/gambar
menurut contoh hitung dokumen HF) — dan itu pun kalah peran dari
Spaces gratis untuk ide user, serta menabrak lisensi dev (Bagian 4).

### 1.3 Jalur gratis lain di HF

- **Meng-host Space ZeroGPU sendiri:** gratis (maks 2 untuk akun
  gratis berumur > 30 hari) — memungkinkan Space privat berisi model
  pilihan kita (mis. FLUX.2 [klein] 4B + alur referensi), tetapi tetap
  memakai kuota GPU harian yang sama dan menambah beban rawat. Nilai
  sebagai opsi Fase berikutnya, bukan sekarang.
- **Unduh bobot & jalankan lokal:** mesin proyek tidak punya GPU —
  tidak realistis untuk model kelas ini. Ditolak dengan alasan.
- **HF Jobs / Inference Endpoints:** berbayar. Bukan jalur gratis.

---

## Bagian 2 — Kandidat model untuk kebutuhan kita (Pertanyaan Riset 2)

Dua pekerjaan berbeda dinilai terpisah: (A) **foto bukti** — jepretan
HP keseharian Indonesia, fotorealistik, wajah jelas justru jarang
diinginkan; (B) **konsistensi tokoh** — foto profil sekali buat +
kemunculan tokoh yang sama antar cerita.

### 2.1 Untuk foto bukti (teks-ke-gambar)

| Model | Lisensi | Sifat relevan | Catatan jujur |
|---|---|---|---|
| **FLUX.1-schnell** (Space resmi BFL) | Apache 2.0 | Sangat cepat (4 langkah), fotorealisme kuat untuk kelasnya | Model distilasi: lebih lemah dari FLUX [dev] dalam detail halus & kepatuhan prompt rumit; tanpa alur referensi/edit bawaan |
| **Z-Image-Turbo** (Space resmi Tongyi) | Apache 2.0 | Sangat cepat, tajam | Satu penelusuran model terbuka 2026 mencatat kulit & rambut sebagai titik lemah (klaim penelusur, belum kami uji) |
| **Qwen-Image / Qwen-Image-2512** (Space resmi Qwen) | Apache 2.0 | Realisme + teks-dalam-gambar terbaik di kelas terbuka (penting untuk struk/papan — kelas cacat GAG-GAM-02 kita) | Lebih lambat; membakar kuota lebih besar per gambar |
| **FLUX.2 [klein] 4B** | Apache 2.0 | Generasi + edit multi-referensi dalam satu model; menurut satu papan banding terbuka, Elo-nya di atas FLUX.1 [dev] (klaim pihak ketiga) | Model baru (Jan 2026); ketersediaan Space resminya perlu dicek saat eksekusi protokol |
| SD 3.5 Large (Space resmi Stability) | Stability Community License | Matang, ekosistem LoRA luas | Fotorealisme di bawah FLUX/Qwen untuk kebutuhan kita; lisensi bersyarat (Bagian 4) — cadangan saja |

Untuk brief foto bukti kita (setting Indonesia sehari-hari, cahaya
jelek, noise HP), tidak ada model terbuka yang "menang telak" di atas
kertas — justru karena itu protokol Bagian 5 memakai brief nyata
kita, bukan benchmark umum.

### 2.2 Untuk konsistensi tokoh (referensi / edit / identitas)

Kekuatan Nano Banana yang harus disaingi: edit percakapan +
multi-referensi dalam satu model ter-host — beri foto tokoh, minta
adegan baru, wajah bertahan. Padanan gratis di HF:

| Jalur | Mekanisme | Bukti kekuatan | Masalahnya |
|---|---|---|---|
| **FLUX.2 [klein] 4B** (edit multi-referensi) | Beri 1+ foto referensi + instruksi, hasilkan adegan baru dengan tokoh yang sama | Dirancang memang untuk ini; Apache 2.0 | 4B = model kecil; ketahanan wajah di bawah kelas dev/Nano Banana menurut banding pihak ketiga (klaim, belum kami uji) |
| **Qwen-Image-Edit-2511** (edit multi-gambar) | Edit berbasis instruksi dengan 1–3 gambar masukan; rilis 2511 secara eksplisit menarget konsistensi tokoh & mengurangi drift | Skor GEdit-Bench kuat untuk kelas terbuka (angka vendor/komunitas) | 20B — berat di ZeroGPU (kuota 2x di `xlarge`), ±2–5 edit/hari di akun gratis |
| **PuLID-FLUX** | Injeksi embedding wajah (ArcFace) ke FLUX — tanpa latih ulang | Diukur reimplementasi modular: kemiripan ArcFace 0,76 pada bobot ID 1,0 (dari 0,03 tanpa injeksi) — angka repositori, bukan uji kami | **Menumpang FLUX.1-dev → lisensi non-komersial** (Bagian 4). Kuat secara teknik, gugur secara lisensi untuk konten terbit |
| **InstantID / IP-Adapter FaceID** (SDXL) | Embedding wajah + ControlNet titik wajah | Paling matang di ekosistem SDXL; kemiripan wajah mentah tertinggi menurut banding komunitas | Basis SDXL: realisme jepretan HP di bawah FLUX/Qwen untuk niche kita; alur Space-nya tidak resmi |
| LoRA tokoh per karakter | Latih wajah tokoh sekali, pakai selamanya | Konsistensi tertinggi secara umum | Butuh GPU latih (bukan gratis di HF untuk kita) + melanggar kesederhanaan "buat sekali" — di luar lingkup ide ini |

**Penilaian celah (jujur):** untuk *mengedit foto yang ada sambil
mempertahankan wajah*, Nano Banana masih kelas di atas semua jalur
gratis HF — itu memang keahlian utamanya dan tidak ada bukti terbuka
yang menyangkalnya. Tetapi kebutuhan konsistensi **produksi kita**
sempit: (1) foto profil = satu generasi per tokoh, lalu aset dipakai
ulang — yang diuji hanyalah mutu satu gambar + cek orang-yang-sama
bila diganti; (2) foto bukti bertokoh umumnya menampilkan tokoh dari
belakang/samping/samar (aturan realisme + niche), bukan potret wajah
jelas. Jadi celah HF yang sesungguhnya hanya terasa pada brief
minoritas: "tokoh yang sama, wajah terlihat, adegan baru". Protokol
Bagian 5 memisahkan brief jenis ini sebagai kategori sendiri agar
keputusannya berbasis data, bukan kesan umum.

---

## Bagian 3 — Hasil pilot langsung (bukti, bukan klaim)

Sesuai tugas: pilot kecil dijalankan bila ada jalur yang bisa dipakai
dari mesin ini tanpa kredensial user. **Hasilnya: tidak ada jalur
seperti itu, dan tidak ada gambar yang dihasilkan.** Bukti lengkap di
`output/hf-pilot/PILOT_LOG.md`; ringkasnya:

1. Space resmi FLUX.1-schnell (ZeroGPU): panggilan API anonim diterima
   antrean, proses mulai, lalu **gagal di alokasi GPU** dengan error
   kosong — berulang 3x, termasuk prompt uji sepele dan User-Agent
   browser.
2. Space resmi Z-Image-Turbo (ZeroGPU): pola gagal **identik** —
   menunjukkan penolakan ada di lapisan ZeroGPU, bukan di Space-nya.
3. Inference Providers tanpa token: tidak melayani (konsisten dengan
   matinya kredit gratis, Bagian 1.2).

Penjelasan yang konsisten dengan bukti + laporan forum HF: kuota
ZeroGPU terikat akun; pemakaian anonim 2 menit/hari berjalan lewat
sesi antarmuka web, sedangkan panggilan API terprogram tanpa akun
ditolak. (Mekanisme persisnya tidak dinyatakan HF di dokumen resmi —
bagian ini label: penjelasan paling cocok dengan bukti, bukan kutipan
resmi.)

**Yang dibutuhkan agar pilot & protokol bisa jalan** (salah satu):
(a) akun HF **gratis milik user** dipakai lewat antarmuka web Space —
pola manual persis seperti TheFake, kuota 5 menit/hari; atau
(b) token HF akun itu diserahkan lewat **jalur serah terima aman**
agar panggilan Space membawa kuota akun — tidak pernah lewat chat.
Pembuatan akun adalah tindakan user; riset ini tidak membuat akun dan
tidak meminta kredensial.

---

## Bagian 4 — Lisensi & syarat pakai untuk konten terbit (Pertanyaan Riset 3)

Akun @ceritacentangbiru adalah akun konten yang **bertujuan
monetisasi** — maka lisensi model dinilai dengan standar "aktivitas
menghasilkan pendapatan + berdampak ke pengguna akhir".

| Model | Lisensi | Aman untuk output terbit berbayar? |
|---|---|---|
| FLUX.1-schnell | Apache 2.0 | **Ya** |
| FLUX.2 [klein] **4B** | Apache 2.0 (4B saja; 9B non-komersial!) | **Ya, khusus 4B** |
| Qwen-Image, Qwen-Image-2512, Qwen-Image-Edit (2509/2511) | Apache 2.0 | **Ya** |
| Z-Image-Turbo | Apache 2.0 | **Ya** |
| FLUX.1 [dev], FLUX.1 Kontext [dev], FLUX.2 [dev], FLUX.2 [klein] 9B | FLUX Non-Commercial License | **Tidak aman** — lihat bawah |
| SD 3.5 | Stability Community License | Bersyarat: boleh komersial di bawah pendapatan US$1 juta/tahun dengan kewajiban lisensi dari Stability; untuk skala kita masuk, tetapi syaratnya lebih berbelit dari Apache — cadangan saja |

**Soal keluarga [dev], dibaca dari teks lisensinya langsung:**
lisensi menyatakan *Outputs* bukan *Derivative* dan BFL tidak
mengklaim kepemilikan atas output. **Tetapi** izin pakainya hanya
untuk "Non-Commercial Purpose", yang didefinisikan meniadakan
penerimaan pembayaran langsung/tidak langsung dari pemakaian model,
dan secara eksplisit menyebut pemakaian "(a) untuk aktivitas
menghasilkan pendapatan, (b) dalam interaksi langsung dengan atau
berdampak pada pengguna akhir" sebagai **bukan** tujuan non-komersial.
Membuat gambar untuk kanal konten yang dimonetisasi adalah persis
(a)+(b). Ada perdebatan komunitas soal "output-nya boleh dijual" —
posisi riset ini: **teks lisensi menang atas perdebatan**; selama
definisi itu berdiri, keluarga [dev] tidak dipakai untuk output
terbit. Konsekuensi praktisnya besar dan harus diketahui user:
**PuLID-FLUX dan FLUX.1 Kontext [dev] — dua alat konsistensi paling
terkenal — ikut gugur** untuk produksi, menyisakan klein 4B dan
Qwen-Image-Edit sebagai jalur konsistensi yang sah.

Catatan platform: memakai Space publik berarti prompt & gambar
melewati server HF/pemilik Space — untuk brief fiktif kita ini bukan
data pribadi; tidak ada larangan syarat layanan HF yang ditemukan
untuk pemakaian seperti ini. Generasi di Space komunitas juga bisa
terlihat publik di galeri Space tertentu — alasan tambahan memakai
Space resmi.

---

## Bagian 5 — Protokol pembuktian head-to-head (Pertanyaan Riset 4 — inti)

Prinsip proyek berlaku penuh: tidak ada sumber dinyatakan "setara"
dari klaim — hanya dari skor buta rubrik yang sama, pada brief nyata
yang sama, dengan kriteria lulus yang ditulis **sebelum** uji dimulai.

### 5.1 Set brief tetap (10 brief, dibekukan sebelum uji)

**Foto bukti (6)** — ditulis dari pola brief Visual Evidence nyata,
prompt tunduk disiplin kata wajib/terlarang D-03 yang sama untuk kedua
sumber:
- B1 (mistis): koridor kantor malam, pintu terbuka sebagian, anomali
  sangat samar — uji kadar anomali (GAG-GAM-06) + realisme HP.
- B2 (mistis): pos satpam malam, buku log + senter di meja HPL, neon
  putih dingin — uji konteks setting Indonesia (GAG-GAM-04).
- B3 (mistis): foto tangga darurat buram terburu-buru, blur gerak —
  uji realisme jepretan panik.
- B4 (detektif): struk belanja + kunci di atas meja keramik, teks
  struk terbaca — uji teks-dalam-gambar (GAG-GAM-02).
- B5 (detektif): layar CCTV buram dari foto HP ke monitor — uji
  komposisi bubble + artefak halus.
- B6 (detektif): tokoh dari belakang di depan pintu kontrakan, wajah
  TIDAK terlihat — uji konsistensi naskah tanpa wajah.

**Foto profil + konsistensi (2 brief, 3 generasi)**:
- P1: foto profil WA tokoh baru (satpam, 30-an) — gerbang profil
  serba-keras desain QC.
- P2 (uji ulang konsistensi): tokoh P1 dalam adegan bukti "selfie di
  pos jaga malam" lewat alur referensi tiap sumber (API: referensi
  Nano Banana; HF: klein 4B / Qwen-Image-Edit memakai foto P1 sebagai
  referensi) — dinilai cek orang-yang-sama terhadap foto kanonis P1.

### 5.2 Cara menilai (buta, rubrik yang sudah dirancang)

- Tiap brief digenerate **kedua sumber**, masing-masing maksimal 2
  percobaan dalam anggaran yang sama; percobaan pertama yang dicatat
  adalah hasil utamanya (regenerasi terarah dicatat terpisah agar
  tidak menggelembungkan skor).
- Berkas diganti nama netral (tanpa penanda sumber), diacak, lalu
  dinilai Visual QC dengan rubrik desain Bagian 2 dokumen desain:
  6 cek keras + skor 0–100 (Realisme jepretan HP 30 / Konteks 25 /
  Konsistensi naskah 20 / Artefak halus 15 / Komposisi bubble 10);
  P1 dengan gerbang profil serba-keras; P2 dengan cek orang-yang-sama.
- Sumber dibuka **sesudah** semua skor terkunci. Kode cacat GAG-GAM-*
  dicatat per gambar; sumber (`api`/`manual-hf`) masuk catatan sesuai
  format desain Bagian 2.4 (perluasan nilai sumber dari `manual` —
  dicatat sebagai usulan penamaan, bukan perubahan konvensi).

### 5.3 Kriteria "setara" (ditulis sebelum uji — mengikat)

Per **jenis gambar** (bukti dan profil dinilai terpisah), Sumber 2
dinyatakan setara untuk jenis itu bila **ketiganya** terpenuhi:
1. Selisih rata-rata skor Sumber 2 vs Sumber 1 **≤ 5 poin**.
2. **Tidak ada kelas hard-fail yang muncul hanya di Sumber 2** pada
   seluruh set (kelas yang muncul di kedua sumber = masalah brief/
   prompt, bukan masalah sumber).
3. Tingkat hard-fail Sumber 2 **tidak lebih buruk** dari Sumber 1
   pada percobaan pertama.

Gagal satu saja → Sumber 2 berstatus "belum setara untuk jenis ini":
tetap boleh dipakai sebagai sumber silang cadangan (QC memilih yang
lolos), tetapi bukan sumber default. Kriteria ini sendiri adalah
ambang baru → **Perlu Keputusan** (Bagian 7), sesuai aturan proyek
bahwa ambang selalu keputusan user.

### 5.4 Metode silang selama kalibrasi (cara kerja hariannya)

1. Setiap kebutuhan gambar digenerate **dua sumber** (dual-generate)
   selama masa kalibrasi — volume kita kecil, kuota HF 5 menit/hari
   menampung ±4 brief/hari untuk model cepat.
2. Sub-gate menilai keduanya buta; **yang lolos & berskor lebih
   tinggi yang terbit**; yang kalah tetap tercatat (skor + kode
   cacat) — data kalah inilah bahan keputusannya.
3. M12/M13 dihitung **per sumber** (desain QC sudah mewajibkan sumber
   dicatat). Sesudah **≥ 20 gambar per sumber per jenis**, R&D
   membacakan perbandingannya di Laporan Swabelajar.
4. Data itu memutuskan sumber default per jenis gambar. Sumber yang
   kalah tidak dibuang: ia tetap jalur cadangan saat sumber utama
   gagal kuota/API mati — nilai silangnya justru di situ.
5. Sesudah default ditetapkan, dual-generate berhenti (hemat kuota);
   perbandingan berkala cukup dari M12/M13 produksi berjalan.

### 5.5 Urutan eksekusi yang realistis

Hari 0: user membuat akun HF gratis (tindakannya sendiri) + memilih
mode serah (web manual / token aman). Hari 1–3: set brief Bagian 5.1
dijalankan menyicil kuota harian (model cepat dulu; edit konsistensi
P2 terakhir karena paling rakus kuota). Hari 4: penilaian buta +
pembacaan hasil ke user. Total biaya uang: **Rp0**. Biaya sebenarnya:
waktu antrean + ±4 hari kalender menyicil kuota.

---

## Bagian 6 — Rekomendasi

**ADOPSI DENGAN BATAS**, sebagai berikut:

1. **Sahkan Sumber 2 = HF manual (Spaces) khusus foto bukti**, daftar
   putih model Apache 2.0 saja: FLUX.1-schnell (kecepatan),
   Qwen-Image (teks & realisme), Z-Image-Turbo (alternatif cepat),
   FLUX.2 [klein] 4B (bila Space resminya tersedia). Pola kerja =
   manual web seperti TheFake, ATAU token akun user via serah terima
   aman — pilihan user (Bagian 7).
2. **Foto profil: API tetap sumber pertama** sampai jalur referensi
   HF (klein 4B / Qwen-Image-Edit-2511) lolos P2 pada protokol
   Bagian 5. Ini bukan penolakan — ini urutan bukti.
3. **Daftar hitam lisensi untuk output terbit**: seluruh keluarga
   FLUX [dev]/Kontext [dev]/FLUX.2 [dev]/klein 9B, termasuk PuLID
   yang menumpang FLUX.1-dev — boleh untuk eksperimen belajar
   internal yang tidak terbit, tidak untuk konten kanal.
4. **Jalankan protokol head-to-head Bagian 5 sebagai gerbang
   pengesahan** — tanpa hasil protokol, Sumber 2 berstatus "sumber
   cadangan darurat" saja (dipakai hanya bila API tidak tersedia,
   tetap wajib lolos sub-gate yang sama).
5. **Tolak** dua varian ide yang tidak terbukti: (a) "API HF gratis"
   — sudah tidak ada (Bagian 1.2); (b) panggilan API Space anonim
   terprogram — ditolak ZeroGPU dalam pilot kami (Bagian 3).

Yang membuat skema silang ini layak meski HF tidak "menang": ia
memberi **jalur Rp0 yang sah** selama era free-tier/simulasi (saat
API Gemini gambar memang belum menyala), dan memberi **data
perbandingan M12/M13 yang nyata** untuk keputusan Tier 1 nanti —
persis pola proyek ini: yang termurah & tercepat **yang lolos gerbang
mutu** yang dipakai.

---

## Bagian 7 — PERLU KEPUTUSAN (belum diterapkan apa pun)

1. **Akun Hugging Face gratis milik user** — dibuat user sendiri
   (tindakan akun tidak bisa didelegasikan), lalu pilih mode pakai:
   (a) manual web oleh user/agen-browser seperti pola TheFake, atau
   (b) token HF diserahkan lewat jalur serah terima aman (masuk daftar
   serah terima Fase 3; tidak pernah lewat chat). Tanpa salah satu,
   Sumber 2 tidak bisa berjalan sama sekali (bukti Bagian 3).
2. **Daftar putih & daftar hitam lisensi model** (Bagian 4 & 6) —
   mengesahkan daftar ini berarti mengikat Visual Evidence hanya
   boleh memakai model yang tercantum untuk output terbit.
3. **Kriteria "setara" Bagian 5.3** (selisih ≤ 5 poin + dua syarat
   hard-fail) — ambang keputusan mutu baru; proyek menetapkan ambang
   selalu keputusan user. Protokol boleh jalan sebagai pengumpulan
   data sebelum ambang disahkan, tetapi vonis "setara/tidak" menunggu
   pengesahan.
4. **Penamaan sumber `manual-hf`** pada catatan QC gambar (desain QC
   Bagian 2.4 mengenal `manual`/`api`) — penambahan nilai kecil agar
   M12/M13 per sumber terbaca bersih; menyentuh konvensi catatan yang
   sama dengan Perlu Keputusan desain QC #2.
5. **(Opsional, nanti) Space ZeroGPU privat milik proyek** — baru
   relevan bila antrean Space publik terbukti mengganggu; syarat
   akun > 30 hari membuat keputusan ini tidak bisa mendadak.

---

## Sumber yang dicek langsung (2026-12-04)

- Dokumen resmi HF, Spaces ZeroGPU — kuota per tingkat akun, ukuran
  GPU, aturan reset: `huggingface.co/docs/hub/spaces-zerogpu`
- Dokumen resmi HF, Inference Providers Pricing & Billing — tabel
  kredit (Free = None), PRO $2, tanpa markup:
  `huggingface.co/docs/inference-providers/pricing`
- Teks lisensi FLUX.1 [dev] Non-Commercial License v1.1.x (definisi
  Non-Commercial Purpose, Outputs, Derivative) — berkas LICENSE di
  repo model BFL di HF.
- Uji langsung penulis: API Gradio Space resmi FLUX.1-schnell &
  Z-Image-Turbo (log: `output/hf-pilot/PILOT_LOG.md`).
- Penelusuran pihak ketiga (label klaim, dipakai hanya sebagai
  konfirmasi silang/banding awal): perbandingan model terbuka 2026
  (thestudiodesk), banding editor terbuka (builderai.tools,
  intelligibberish), banding konsistensi wajah (aiofm.info), halaman
  repositori PuLID modular (angka ArcFace-nya sendiri).

*Dokumen riset ini mengusulkan, bukan menetapkan. Penerapan mengikuti
daftar Perlu Keputusan di Bagian 7 dan tingkat wewenang Lapis S.*
