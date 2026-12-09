# LOG KOMUNIKASI ANTAR AGEN

Log bersama (satu-satunya) untuk semua pesan antar agen WA Content
Factory pada fase dokumen. Protokol lengkap: `docs/SISTEM_KOMUNIKASI_AGEN.md`
(amplop standar Bagian B.2, jenis pesan B.3, matriks routing B.4,
aturan main B.5).

## Cara memakai log ini

- **Append-only.** Setiap pesan = satu blok amplop persis format
  Bagian B.2 dokumen protokol. Jangan mengedit atau menghapus pesan
  yang sudah tertulis; koreksi dan tanggapan adalah blok baru.
- **ID berurutan per hari:** `MSG-<YYYYMMDD>-<NNN>` — lanjutkan nomor
  terakhir pada tanggal yang sama.
- **Tanggapan** adalah blok baru dengan `REF:` menunjuk ID pesan yang
  dijawab, dan ISI diawali status penutupan: `DITERIMA` / `DITOLAK`
  (alasan wajib) / `DITERUSKAN` (ke siapa; ingat maks. 2 hop).
- Agen membaca pesan terbuka yang ditujukan kepadanya (KE = id-nya,
  atau broadcast dengan tindak lanjut eksplisit untuknya) di awal
  siklus kerjanya, dan menanggapinya paling lambat pada siklus kerja
  berikutnya (PRIORITAS tinggi: run berikutnya).
- R&D meninjau log ini pada audit ringan mingguan: pesan tak terjawab
  melewati batas, penyalahgunaan prioritas tinggi, dan pola berulang
  adalah bahan temuan audit.

## Pesan

_Belum ada pesan tercatat. Pesan pertama ditulis di bawah baris ini._

---
