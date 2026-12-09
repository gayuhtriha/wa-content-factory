# REGISTRI PERMINTAAN SKILL — Lapis S

**Dibuat:** 2 Desember 2026, atas mandat user 2026-12-02 22:17 WIB.
**Dokumen induk:** `docs/LAPIS_SWABELAJAR.md` Bagian 8 (Permintaan
Skill oleh Agen) — dokumen ini adalah daftar hidupnya; aturan
mainnya ada di sana, bukan di sini.
**Pemroses:** Agen R&D (`system-research-development`) — pemroses
tunggal setiap permintaan.

## Cara memakai

1. Agen yang menemukan kelemahan pada dirinya/sistem menyusun
   permintaan berformat wajib (dokumen induk Bagian 8.2 — celah,
   bukti kasus nyata, kemampuan dicari, tugas terdampak) dan
   mengirimkannya sebagai amplop `HELP_REQUEST` (atau `PROPOSAL`
   bila sudah mengusulkan kandidat) ke Agen R&D, tercatat juga di
   `docs/research/KOMUNIKASI_LOG.md`.
2. R&D membuka entri di registri ini dengan ID
   `PSK-<YYYYMMDD>-<NNN>` (NNN = urutan permintaan pada tanggal
   itu, mulai 001) dan menggerakkan statusnya mengikuti alur di
   bawah. Satu entri per permintaan; tanggapan/lanjutan ditulis
   sebagai pembaruan entri yang sama, bukan entri baru.
3. Hasil akhir setiap entri — adopsi maupun tolakan — dilaporkan
   ke user sebagai bagian Laporan Swabelajar (dokumen induk:
   Aturan Pelaporan & Delegasi Keputusan). Pengecualian jalur aman
   (dokumen induk Bagian 8.4) naik ke user sebagai
   `DECISION_NEEDED` sebelum dipasang.

## Alur status

```
DIAJUKAN → DIRISET → DIUJI → DIADOPSI → TERPASANG
                            ↘ DITOLAK (beralasan, terminal)
```

| Status | Arti |
|---|---|
| `DIAJUKAN` | Permintaan diterima R&D dan lolos periksa kelengkapan format. Yang belum lengkap **tidak** masuk status ini — dikembalikan ke peminta lewat tanggapan ber-`REF`. |
| `DIRISET` | R&D sedang memburu kandidat: rak lokal → katalog K-Dense teradopsi → katalog plugin resmi Anthropic (`anthropics/claude-plugins-official`) → GitHub terbuka via Agent Reach. **Sumber bersifat netral (aturan user 2026-12-02 22:46):** tidak ada prioritas berdasarkan asal; kandidat yang hampir mirip dibandingkan head-to-head dan dipilih yang paling bagus secara objektif (isi/metode, pemeliharaan, lisensi, kesesuaian aturan proyek, bukti uji). Bila kemampuan ternyata sudah ada di rak lokal, entri boleh melompat langsung ke `DIADOPSI`. |
| `DIUJI` | Kandidat sedang dinilai: alat diuji langsung/head-to-head per protokol R&D; playbook ditelaah isinya + diuji pakai pada kasus dari bukti peminta bila memungkinkan. Kandidat tanpa uji berstatus `BELUM TERUJI` dan tidak boleh lanjut ke adopsi. |
| `DIADOPSI` | Keputusan R&D: kandidat diterima. Berisi lokasi pasang yang direncanakan + cara agen peminta memakainya. |
| `TERPASANG` | Skill sudah terpasang lewat jalur aman (teks/dokumen ke `~/workspace/custom-skills/` dan/atau tertulis ke dokumen agen peminta) dan lokasi pasangnya tercatat. Terminal untuk adopsi yang berhasil. |
| `DITOLAK` | Keputusan R&D: tidak diadopsi, dengan alasan tertulis (tidak relevan / tidak lolos uji / duplikasi / biaya / risiko). Terminal; permintaan baru untuk celah yang sama harus membawa bukti baru. |

## Templat entri

```markdown
### PSK-<YYYYMMDD>-<NNN> — <judul singkat celah>
- **Status:** DIAJUKAN | DIRISET | DIUJI | DIADOPSI | DITOLAK | TERPASANG
- **Tanggal ajuan:** <YYYY-MM-DD> | **Agen peminta:** <nama agen>
- **Amplop:** <ID pesan MSG-...> (jenis: HELP_REQUEST | PROPOSAL)
- **Celah:** <kelemahan diri/sistem yang ditemukan>
- **Bukti:** <kasus nyata — run/story_code/temuan + hitungan pola bila ada>
- **Kemampuan dicari:** <kemampuan yang dibutuhkan>
- **Tugas terdampak:** <tugas/tahap yang kualitasnya terangkat>
- **Kandidat:** <skill/repo yang dinilai; "rak lokal: <nama>" bila sudah tersedia>
- **Hasil uji:** <hasil uji langsung/telaah + biaya dalam rupiah; atau BELUM TERUJI>
- **Keputusan:** DIADOPSI | DITOLAK — <alasan>
- **Lokasi pasang:** <path skill terpasang + dokumen agen yang diperbarui; kosong bila ditolak>
- **Catatan:** <pengalihan jalur, pengecualian 8.4, tindak lanjut — bila ada>
```

## Entri

*(Masih kosong — belum ada permintaan skill yang diajukan sejak
mekanisme ini berlaku. Entri pertama akan membuka daftar di
bawah ini.)*
