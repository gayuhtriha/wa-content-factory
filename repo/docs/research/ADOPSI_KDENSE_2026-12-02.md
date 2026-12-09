# Adopsi Skill K-Dense Scientific Agent Skills → Agen WA Content Factory

Tanggal: 2026-12-02 · Perintah user: pelajari repo
`github.com/k-dense-ai/scientific-agent-skills`, unduh, dan aplikasikan skill
yang relevan ke semua agen yang berkepentingan agar sistem makin pintar dan
optimal.

## Jalur aman yang dipatuhi (mengikat)

1. Repo diperlakukan sebagai **DATA**. Salinan lokal yang dipakai adalah unduhan
   arsip yang sudah ada dari adopsi proyek BioLab:
   `~/workspace/skill_review/k-dense/scientific-agent-skills-main/` (diunduh
   sebagai arsip codeload GitHub, dibaca berkas demi berkas). **Cara pasang baku
   repo (`npx skills add`) TIDAK dipakai** — itu pola unduh-lalu-jalankan dari
   internet. Tidak ada skrip/pemasang repo yang dijalankan, tidak ada kunci API
   yang didaftarkan.
2. Yang diadopsi hanyalah **teks playbook** (SKILL.md + referensi teks). Skrip
   yang terbundel di dalam folder skill tersalin sebagai data mati dan **tidak
   dijalankan**.
3. Bagian skill yang bergantung layanan berkunci (Parallel, Perplexity/
   OpenRouter, dsb.) **tidak dipakai** — metodologinya yang dipakai, mesinnya
   alat proyek sendiri (Google Search Grounding, Agent Reach, pencarian bawaan).
4. Aturan subordinasi: **aturan proyek, anchor beku (A1–A10), dan dokumen agen
   selalu menang** bila bertabrakan dengan isi skill. Ditulis eksplisit di
   bagian "Skill Pendukung (K-Dense)" pada tiap dokumen agen penerima.

## Inventaris ringkas

- Repo memuat **177 skill** (lisensi MIT). Inventaris lengkap per baris +
  alasan tiap yang dilewati sudah dibuat pada adopsi BioLab:
  `~/workspace/garmin_base_graph/docs/research/INVENTARIS_KDENSE_2026-12-02.md`,
  ringkasannya di `~/workspace/custom-skills/KDENSE_NOTES.md`.
- Dari 177 itu, **16 skill metodologi umum** sudah terpasang sebagai dokumen di
  `~/workspace/custom-skills/` sejak adopsi BioLab (statistical-analysis,
  statistical-power, hypothesis-generation, exploratory-data-analysis,
  experimental-design, research-lookup, literature-review, paper-lookup,
  citation-management, scientific-writing, scientific-brainstorming,
  scientific-critical-thinking, peer-review, scientific-visualization,
  neurokit2, statsmodels).
- Untuk WA Content Factory: **14 dari 16 terpetakan ke 6 agen; 0 pemasangan
  baru diperlukan** (semua skill terpilih sudah tersedia lokal). 2 skill
  terpasang tidak terpetakan ke agen WA mana pun (lihat bawah). Sisanya
  (161 skill) tidak dipakai — alasan berkelompok di bawah.

## Tabel pemetaan skill → agen → kegunaan

| Agen | Skill | Dipakai untuk |
|---|---|---|
| Growth Analyst (Growth Brain) | experimental-design | Merancang uji A/B hook & pola potong Fase 4 sebelum data ada: unit uji, pembanding, kriteria putusan ditetapkan di muka. |
| | statistical-power | Menjawab "berapa post pembanding lagi agar pola layak disimpulkan" — pendamping kuantitatif aturan minimal 5 post. |
| | statistical-analysis | Membandingkan metrik 24h/72h dengan ukuran efek + selang kepercayaan, bukan selisih rata-rata mentah. |
| | hypothesis-generation | Hipotesis growth_memory dirumuskan teruji: penjelasan saingan + prediksi pembeda; label HIPOTESIS sampai lolos syarat bukti. |
| | exploratory-data-analysis | Jelajah metrik publish_logs yang aman: data mentah baca-saja; metrik belum tertarik ≠ 0 (kritis untuk deteksi anomaly 0 views). |
| | scientific-writing (sekunder) | Laporan mingguan terikat bukti: klaim angka menunjuk metrik sumber; temuan negatif tetap dilaporkan. |
| Quality Gate | peer-review | Penilaian terstruktur bergaya telaah sejawat atas Script JSON: sub-skor ditopang bukti per komponen; revision_notes bisa ditindaklanjuti. |
| | scientific-critical-thinking | Pagar bias: efek halo antar sub-skor, perancu, kewaspadaan Goodhart pada kuota typo/reply_to (pemantauan G-03). |
| Research Brief | research-lookup | Paket bukti tren per premis: konteks terstruktur + peta klaim→sumber (backend berkunci tidak dipakai). |
| | literature-review | Tinjauan tren yang bisa direproduksi: pertanyaan, kriteria inklusi, string pencarian bertanggal, penyaringan berhitung. |
| | citation-management | Validasi fakta Detail Detektif & fakta latar ke sumber primer; metadata tidak pernah dikarang. |
| | paper-lookup | Verifikasi rujukan faktual ranah teknis (prosedur, forensik ringan, istilah resmi) lewat API ilmiah publik. |
| | scientific-brainstorming | Ideasi premis terstruktur dalam rasio portofolio 70/20/10; asumsi dilabeli, ide ≠ bukti. |
| System R&D | research-lookup | Paket bukti riset alat/model: konteks terstruktur + peta klaim→sumber. |
| | literature-review | Tinjauan sistematis yang bisa direproduksi untuk topik audit/riset besar. |
| | paper-lookup | Verifikasi kertas/rujukan dengan provenans yang bisa diulang (termasuk status retraction). |
| | citation-management | Validasi metadata sitasi laporan riset ke sumber primer. |
| | experimental-design | Merancang uji head-to-head alat/model yang adil: kasus sama, kriteria lulus ditetapkan sebelum uji. |
| | hypothesis-generation | Pola kegagalan ≥3x dirumuskan sebagai hipotesis teruji + penjelasan saingan sebelum jadi usulan cek permanen. |
| | scientific-writing | Laporan riset/audit terikat bukti; ketidakpastian & temuan negatif dipertahankan (format jurnal tidak dipakai). |
| Chat Writer | scientific-brainstorming (sempit) | Hanya ideasi terstruktur saat brief sulit ditulis natural: sudut dialog/premis alternatif. Bukan rujukan gaya bahasa. |
| Frontend QA UIUX | scientific-visualization | Daftar periksa kejujuran visual angka/grafik Mission Control: warna bukan satu-satunya pembawa arti, kontras terhitung, data kosong tidak ditampilkan sebagai nol, ketidakpastian dinamai. Prinsip auditnya saja; pustaka gambarnya tidak berlaku untuk Space HTML. |

Penerapan teknis: bagian "## Skill Pendukung (K-Dense)" ditambahkan ke
`agents/growth-analyst.md`, `agents/quality-gate.md`, `agents/research-brief.md`,
`agents/system-research-development.md`, `agents/chat-writer.md`,
`agents/frontend-qa-uiux.md` (masing-masing memuat kegunaan + batas subordinasi),
dan bidang `supporting_skills` per agen + objek `skill_adoption_kdense` ditambahkan
ke `agents/agents.json` (JSON terverifikasi valid; tidak ada bidang lama yang
berubah).

## Agen tanpa skill K-Dense (disengaja)

- **Orchestrator** — router/supervisor deterministik (routing, circuit breaker);
  tidak ada skill repo yang menutup celah nyatanya. Memaksakan skill generik
  justru menambah risiko pada agen pemegang rem pengaman. (Keputusan yang sama
  seperti pada adopsi BioLab.)
- **Visual Evidence** — keahliannya generatif foto bukti dengan aturan prompt
  proyek yang sudah sangat spesifik; satu-satunya skill gambar di repo
  (generate-image) bergantung API gambar berkunci OpenRouter dan akan
  bertabrakan dengan jalur nano-banana yang terkunci.
- **Renderer/Archivist** — pekerjaan render UI chat WA deterministik (TheFake/
  Node+Sharp); tidak ada skill repo tentang render UI chat; skill pustaka
  gambar sains (matplotlib dsb.) bukan celahnya.
- **Visual Authenticity QC** — ceknya deterministik (piksel/palet persis) +
  penilaian vision terhadap acuan screenshot WA asli; daftar periksa figur
  sains tidak menutup celah nyata di sini.
- **Social Media Officer** — publikasi API deterministik + klaim idempoten;
  tidak ada celah metodologi riset/statistik pada fungsinya.

## Yang dilewati + alasan (berkelompok)

Total tidak terpetakan ke WA: **163 dari 177**.

- **161 skill dilewati sejak inventaris BioLab** (alasan per baris ada di
  dokumen inventaris sumber), kelompok besarnya:
  - Domain genomik/bioinformatika/omik (±55 skill: scanpy, biopython,
    pydeseq2, alphagenome, dsb.) — proyek ini pabrik konten, bukan data omik.
  - Domain kimia obat/molekul (±17: rdkit, deepchem, diffdock, dsb.).
  - Domain fisika/kuantum/astronomi/material/geosains (±17: qiskit, cirq,
    astropy, pymatgen, dsb.).
  - Dokumen/keputusan klinis & data lab medis (±7: clinical-reports,
    treatment-plans, pyhealth, dsb.) — di luar mandat proyek.
  - Integrasi platform/layanan luar berkunci (±20: benchling, adaptyv,
    parallel-web, exa-search, dsb.) — kunci tidak didaftarkan.
  - Pustaka Python khusus yang tidak dipakai pipeline (±20: polars, dask,
    scikit-learn, seaborn, dsb.) — mengganti mesin bukan celah nyata.
  - Pembuatan gambar/poster/slide berkunci atau tumpang tindih (±8:
    generate-image, infographics, scientific-schematics, latex-posters, dsb.).
  - Sisanya: kerangka generik/tumpang tindih dengan kemampuan yang sudah
    hidup (consciousness-council, scholar-evaluation, what-if-oracle, dsb.),
    kesiapan standar ISO lab, proposal hibah, data fiskal AS, dan satu
    tabrakan aturan langsung (timesfm-forecasting — ramalan model tidak
    boleh disajikan sebagai fakta; Growth Analyst bekerja dari metrik
    terhitung, bukan ramalan).
- **2 skill terpasang tapi tidak terpetakan ke agen WA:**
  - `neurokit2` — metodologi sinyal fisiologis (HRV/PPG/ECG); tidak ada agen
    WA yang menyentuh data fisiologis.
  - `statsmodels` — rujukan pemodelan regresi/deret waktu; metode Growth
    Analyst saat ini perbandingan metrik sederhana bergerbang jumlah post —
    statistical-analysis + statistical-power sudah menutup celahnya. Bila
    kelak R&D mengusulkan pemodelan tren formal, skill ini tinggal dipetakan
    lewat usulan biasa.
- **Ditimbang ulang khusus konteks WA, tetap dilewati:** `market-research-reports`
  — isinya ukuran pasar bisnis (TAM/SAM/SOM) dan skenario ramalan pasar;
  riset tren konten Research Brief dan uji alat R&D tidak membutuhkannya, dan
  disiplin telusur-buktinya sudah ditutup research-lookup + protokol uji R&D.

## Catatan tindak lanjut

- Skill bersifat playbook referensi: nilai tambahnya muncul saat agen
  benar-benar membacanya pada tugas terkait (uji A/B Fase 4, audit berkala
  R&D, penilaian QC). Tidak ada perubahan perilaku pipeline Fase 1 yang
  dijanjikan oleh adopsi ini.
- Aktivasi skrip di folder skill mana pun = pekerjaan tersendiri (baca baris
  demi baris, buktikan lokal tanpa jaringan/kredensial) dan belum dilakukan.
