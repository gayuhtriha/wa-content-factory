# Adopsi Tiga Skill — unslop, Elephant-Goldfish Model, Claude Plugins Official (2026-12-02)

**Pemicu:** tiga perintah user berurutan, 2026-12-02 22:44 WIB:
(A) `github.com/heydamir/unslop` — "pasang skill ini dan terapkan";
(B) `github.com/google/elephant-goldfish-model` — "pelajari skill
ini dan implementasikan ke dalam system juga";
(C) `github.com/anthropics/claude-plugins-official` — "skill ini
juga tentang rekomendasi skill dll juga berguna bagi system ini".

**Jalur aman (dipatuhi untuk ketiganya):** semua repo dibaca sebagai
DATA (Agent Reach `github read` + arsip zip yang diunduh). Tidak ada
pemasang/plugin/skrip/npm/npx dari repo mana pun yang dijalankan.
Adopsi hanya berbentuk TEKS (SKILL.md/panduan) ke
`~/workspace/custom-skills/` dan rujukan tertulis ke dokumen agen.
Skrip terbundel = data mati. Aturan proyek & anchor selalu menang
atas isi skill — aturan subordinasi itu tertulis di setiap dokumen
agen penerima.

---

## (A) unslop — heydamir/unslop

**Ini apa (dari isi yang terbaca):** skill desain untuk Claude
Code/Codex/Antigravity karya Damir Sokolovsky (25.102★ saat dibaca).
Ia mengaudit tampilan yang terasa "buatan AI generik" — gradien
ungu, glow berwarna, label emoji, copy berteriak, spacing tak rata —
lalu menetapkan arah karakter desain dari produknya sendiri dan
memperbaikinya berurutan (spacing → warna → ikon → copy → type →
layout → detail → visual → motion). Aset intinya: katalog tanda
`references/signs.md` (78 tanda, 11 kelompok). **Lisensi: CC BY 4.0**
(kredit penulis wajib dipertahankan).

**Status pasang:** teks skill **sudah ada** di
`~/workspace/custom-skills/unslop/` (terpasang lebih dulu hari yang
sama untuk proyek BioLab lewat perintah user yang sama, commit
sumber 620163e, lengkap dengan `LOCAL_NOTES.md`). Pada tugas ini
salinan itu **diverifikasi identik** dengan arsip repo yang diunduh
segar (SKILL.md + references sama persis) — jadi tidak ada
pemasangan dobel; yang baru di sini adalah *penerapannya* ke WA
Content Factory.

**Penerapan ke sistem ini:**

1. `agents/frontend-qa-uiux.md` — bagian Skill Pendukung baru:
   **unslop = lensa review desain resmi** agen QA, melengkapi
   standar UI proyek dan Mode Pengguna. Yang dipakai: katalog tanda
   sebagai daftar periksa tambahan + disiplin "tetapkan arah dulu"
   (arah Mission Control sudah terkunci standar user — unslop
   memeriksa penyimpangan darinya, tidak menetapkan arah baru).
   Batas tertulis: temuan yang mengubah janji tampilan = Perlu
   Keputusan; skrip skill tidak dijalankan; story video & generasi
   gambar berbayar tidak dipakai.
2. **Audit awal Mission Control dijalankan** atas sumber Space
   (`index.html`, 158 KB, audit tingkat sumber):
   `docs/research/AUDIT_UNSLOP_AWAL_2026-12-02.md`. Vonis: bersih
   dari tanda berat (0 emoji, 0 gradien ungu, 0 copy berteriak);
   3 temuan ringan masuk antrean kerja QA (label seksi uppercase
   berjarak lebar; glow+ pulse node live — beralasan fungsi, cukup
   polish radius; spacing belum satu skala bernama) + 2 pengamatan
   bukan temuan. Tidak ada item Perlu Keputusan.

**Batas/jujur:** audit awal ini tingkat sumber, bukan tangkapan
layar — penilaian visual final tetap lintasan Mode Pengguna QA.
Space tidak dibangun ulang dalam tugas ini; antrean U-01…U-03
dikerjakan QA pada siklusnya dengan uji regresi penuh.

## (B) Elephant-Goldfish Model — google/elephant-goldfish-model

**Ini apa (dari isi yang terbaca):** plugin alur kerja
**perancangan & peninjauan dokumen/spesifikasi** dari Google
(**lisensi Apache-2.0**) — BUKAN model ML dan BUKAN sistem
memori/konteks agen. Polanya: **Elephant** (memegang konteks proyek
penuh) menyusun draf spesifikasi; **Goldfish** (peninjau bermata
segar yang sengaja TIDAK mewarisi percakapan sebelumnya) meninjau
draf + sumber rujukannya untuk mengungkap asumsi tak terucap dan
titik buta; manusia memutuskan trade-off dan menyetujui spesifikasi.
Isi paketnya 8 skill: `egm-brainstorm`, `egm-draft`, `egm-review`,
`egm-review-loop`, `egm-resolve`, `egm-drift-report`,
`egm-bootstrap`, `egm-lite` (+ persona peninjau) — seluruhnya sudah
terpasang sebagai teks di `~/workspace/custom-skills/egm-*/` dari
adopsi proyek sebelah; terverifikasi folder skill repo sama dengan
yang terpasang.

**Penerapan ke sistem ini (sebatas yang benar-benar nyambung):**

1. `agents/quality-gate.md` — kewajiban **konteks bersih** verifier
   (temuan G-02) kini bernama eksplisit sebagai **protokol
   Goldfish**: yang menilai memeriksa artefak + anchor dengan mata
   segar, tanpa riwayat penalaran pembuatnya. Ini pembenaran metode
   untuk aturan yang sudah ada — bukan aturan baru.
2. `docs/LAPIS_SWABELAJAR.md` — subbagian baru **"Rujukan metode —
   Elephant-Goldfish Model (EGM)"**: prinsip Elephant/Goldfish
   dicatat sebagai prinsip penopang; pola **drift report**
   (membandingkan dokumen vs keadaan sumber terkini) dirujuk
   sebagai pola pikir audit berkala R&D.

**Yang TIDAK diterapkan, dengan alasan:** alur bootstrap/draft/
review EGM menargetkan spesifikasi perangkat lunak dan basis kode;
sistem ini berbasis dokumen dengan runtime Fase 3, jadi skill EGM
berstatus **rujukan metode** — bukan langkah wajib putaran belajar,
tidak menambah node/edge/anchor, dan tidak mengubah keputusan
pemisahan model Fase 3 (G-02). Memaksakan seluruh alur EGM ke
pipeline cerita tidak menutup celah nyata apa pun.

## (C) Claude Plugins Official — anthropics/claude-plugins-official

**Ini apa (dari isi yang terbaca):** katalog/marketplace **resmi
Anthropic** berisi plugin-plugin Claude Code (folder `/plugins`
buatan Anthropic + `/external_plugins` pihak ketiga/channel;
lisensi repo Apache-2.0, lisensi tiap plugin mengikuti pluginnya).
README-nya sendiri memperingatkan: plugin dapat memuat MCP
server/berkas/perangkat lunak lain yang tidak dikendalikan
Anthropic — kepercayaan per plugin tetap perlu dinilai. Jadi
katalog ini sumber *penemuan* kandidat, bukan daftar pasang.

**Penerapan ke sistem ini (sesuai mandat: sumber rekomendasi di
mekanisme Permintaan Skill):**

1. `agents/system-research-development.md` (Tugas 6) — katalog ini
   ditambahkan sebagai **sumber riset kandidat yang setara** dalam
   alur permintaan skill, lengkap dengan catatan: tidak ada
   pemasangan borongan; satuan plugin hanya masuk lewat mekanisme
   permintaan skill dengan penilaian + jalur aman yang sama.
2. `docs/research/REGISTRI_PERMINTAAN_SKILL.md` (baris status
   `DIRISET`) + `docs/LAPIS_SWABELAJAR.md` Bagian 8.3 — sumber
   kandidat diperbarui memuat katalog ini.
3. **Netralitas sumber (aturan user 2026-12-02 22:46, tiba saat
   tugas berjalan dan langsung diterapkan):** katalog resmi dan
   GitHub open-source **setara** — tidak ada prioritas berdasarkan
   asal. Kandidat yang hampir mirip dibandingkan head-to-head;
   yang dipasang adalah yang paling bagus secara objektif
   (isi/metode, pemeliharaan, lisensi, kesesuaian aturan proyek,
   bukti uji). Aturan ini tertulis di ketiga dokumen di atas.

**Kandidat bernama (status: kandidat, BELUM dipasang)** — dari
daftar `/plugins` yang terbaca pada arsip: `skill-creator`
(panduan membuat skill — menunjang langsung mekanisme permintaan
skill), `plugin-dev` (panduan mengembangkan plugin/skill), dan
`frontend-design` (panduan desain frontend — calon lensa tambahan
Frontend QA; wajib dibandingkan head-to-head dengan unslop +
UI/UX Pro Max yang sudah terpasang sebelum diadopsi). Ketiganya
menunggu permintaan skill berbukti atau penilaian khusus R&D;
tidak satu pun dipasang dalam tugas ini.

---

## Rekap perubahan di disk

| Berkas | Perubahan |
|---|---|
| `agents/frontend-qa-uiux.md` | Bagian Skill Pendukung: unslop sebagai lensa review desain resmi + batas subordinasi |
| `docs/research/AUDIT_UNSLOP_AWAL_2026-12-02.md` | **Baru** — audit awal Mission Control per daftar periksa unslop, temuan berkelas |
| `agents/quality-gate.md` | Kewajiban konteks bersih dinamai protokol Goldfish (EGM) |
| `docs/LAPIS_SWABELAJAR.md` | Subbagian rujukan metode EGM; Bagian 8.3: katalog Anthropic + aturan netralitas sumber |
| `agents/system-research-development.md` | Tugas 6: katalog Anthropic sebagai sumber kandidat setara + 3 kandidat bernama |
| `docs/research/REGISTRI_PERMINTAAN_SKILL.md` | Baris `DIRISET`: sumber kandidat + aturan netralitas sumber |
| `docs/research/ADOPSI_TIGA_SKILL_2026-12-02.md` | **Baru** — laporan ini |

Tidak berubah: `graph/graph.yaml`, anchor, ambang gerbang,
`agents.json`, skema/kontrak, dan Space Mission Control (tidak
dibangun ulang). Tidak ada skrip dari ketiga repo yang dijalankan.

## Lisensi (dicatat)

- unslop — **CC BY 4.0** (Damir Sokolovsky; kredit wajib
  dipertahankan dalam salinan/adaptasi).
- Elephant-Goldfish Model — **Apache-2.0** (Google).
- claude-plugins-official — repo **Apache-2.0**; tiap plugin
  berlisensi masing-masing (periksa per plugin saat penilaian).
