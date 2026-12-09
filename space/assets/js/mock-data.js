/* js/mock-data.js — SEMUA data mock/tertanam Space Mission Control v13 (mode simulasi).
   Data graph & agen diselaraskan 100% dengan parser graph/graph.yaml v1.1 + agents/agents.json. */
"use strict";
window.__MC_MODULES__=window.__MC_MODULES__||[];window.__MC_MODULES__.push('mock-data');
const AGENTS={
 architect:{name:"Story_Architect_Agent — Arsitek Cerita (agen mandiri)",status:"DIPUTUSKAN (keputusan B, 2026-12-03) • Terakhir: sukses • 0.9s • 6.000 token masuk / 2.500 keluar",prompt:"Kamu adalah Story_Architect — agen MANDIRI hasil keputusan B (2026-12-03), dipisah dari Chat Writer. Tugas: ubah brief Research Brief menjadi outline / dokumen alur berbasis beat: mini-arc utuh per part (setup → eskalasi → SATU reveal → pertanyaan lebih besar). Jumlah slide mengikuti jarak tempuh cerita, BUKAN kuota tetap: slide inti TikTok 8–12 (default 9–10, plafon 13); Instagram 10–14 (default 11–12) lewat slide ekstensi IG pada script induk yang sama. Jumlah part = jumlah reveal. Titik potong berbasis beat: setelah fakta baru terbaca, sebelum konsekuensinya — memotong karena kuota habis DILARANG. Tentukan kontak, jam chat, dan detail HP yang konsisten. Kamu PEMILIK BUKU FAKTA SERI (series bible): tokoh, lini masa, fakta tetap vs berubah, benang terbuka vs tertutup — artefak dasar fungsi Continuity. Outline-mu dikonsumsi Chat Writer; dokumen alurmu juga dikirim ke Quality Gate untuk CEK STRUKTUR AWAL sebelum dialog ditulis. MODEL: Gemini 4 Neon di Tier 1 (free tier sementara: Gemini 4 Hydrogen) — merancang alur & reveal adalah pekerjaan yang paling menuntut penalaran.",hist:[["06:03","Sukses","Outline KAS-003 • 0.8s"],["Kemarin 21:15","Sukses","Outline KAS-002 • 1.0s"],["Kemarin 06:06","Sukses","Outline KAS-001 • 0.9s"],["2 hari lalu","Sukses","—"],["2 hari lalu","Sukses","—"]]},
 writer:{name:"Chat_Writer_Agent",status:"Terakhir: sukses setelah 1 revisi • 3.4s • 9.000 token masuk / 6.000 keluar per pass",prompt:"Kamu adalah Chat_Writer. Tulis chat WhatsApp Bahasa Indonesia natural DARI OUTLINE Story Architect: kalimat pendek, typo ringan manusiawi (maks 2/slide), jangan terdengar seperti AI. Kamu MENGONSUMSI outline Arsitek — kamu tidak lagi merancang alur/mini-arc sendiri. Patuhi outline, buku fakta seri (lewat outline), & revision_notes Quality_Gate bila ada. ATURAN TITIK POTONG mengikuti outline: setiap part wajib mini-arc utuh dan berakhir SETELAH fakta baru terbaca, SEBELUM konsekuensinya — dilarang berhenti karena kuota slide habis. Slide inti TikTok 8–12 (default 9–10); ekstensi IG ditandai terpisah. Output: Script JSON per slide. MODEL: Gemini Flash — kamu MENULIS teks dialognya (kata-kata di dalam gelembung chat). Gambar chatnya TIDAK kamu buat: teksmu dirender menjadi gambar screenshot oleh Renderer memakai TheFake.",hist:[["06:04","Revisi, sukses","v2 KAS-001 • Bau AI 62 ke 12 • QC 91 APPROVED"],["06:03","QC REJECTED 58","v1 KAS-001 • revision_notes per message_id diterima"],["Kemarin","Sukses","KAS-002 v1 lolos"],["Kemarin","Sukses","—"],["2 hari lalu","Sukses","—"]]},
 gate:{name:"Quality_Gate_Agent",status:"Terakhir: APPROVED • total 91/100 • 0.7s",prompt:"Kamu adalah Quality_Gate. Skor 3 dimensi: Bau AI (makin rendah makin baik; skor dimensi = 100 − bau terdeteksi), Logika HP (konsistensi jam, baterai, status online), Retensi/Hook. Total = rata-rata 3 skor dimensi. APPROVED bila total ≥ 85 DAN semua komponen ≥ 70. SUB-GERBANG HOOK & CLIFFHANGER (wajib, terpisah dari total): checklist 10 item, skor hook_qc maks 20 — ≥ 15 lolos; 11–14 = revisi titik potong (geser potongan ke setelah reveal); ≤ 10 = ditolak; part tanpa reveal (contains_reveal kosong) DITOLAK MUTLAK berapa pun totalnya. Bila REJECTED, wajib kembalikan revision_notes spesifik per message_id ke Chat_Writer_Agent — jangan menulis ulang naskah. MODEL PENINJAUAN AKHIR: Gemini 4 Hydrogen menilai naskah penuh terhadap rubrik ini (di atas lint terprogram); eskalasi ke Neon hanya bila kalibrasi membuktikan peninjauan Hydrogen terlalu lunak.",hist:[["06:05","APPROVED 91 • hook 17/20","KAS-001 v2 — titik potong digeser ke slide 10 (reveal)"],["06:04","REJECTED 58 • hook 9/20","KAS-001 v1 → potongan berhenti sebelum reveal + revision_notes per message_id ke Chat_Writer"],["Kemarin","APPROVED 88","KAS-002"],["Kemarin","REJECTED 77","Di bawah ambang 85 → revisi"],["2 hari lalu","DLQ","2× revisi gagal"]]},
 renderer:{name:"Renderer_&_Archivist_Agent",status:"Terakhir: sukses • 10 slide inti 9:16 + 10 slide 4:5 native • 8.1s",prompt:"Bukan LLM — agen pengoperasi alat render. Mesin utama: renderer/ Node.js dual-viewport native — 9:16 (1080x1920) hanya slide inti, 4:5 (1080x1350) semua slide termasuk ig_extension, TANPA pillarbox. Render Script JSON menjadi JPG gaya WhatsApp Android dark mode. Jumlah slide mengikuti script — renderer tidak memotong atau menambah slide. TheFake hanya pratinjau manual opsional, bukan jalur produksi. PEMBAGIAN KERJA: kamu hanya MENGGAMBAR script yang sudah ditulis Chat Writer menjadi screenshot chat — kamu tidak menulis dialog.",hist:[["06:06","Sukses","20 file JPG KAS-001 (10 slide inti × 2 rasio)"],["Kemarin","Sukses","KAS-002"],["Kemarin","Sukses","—"],["2 hari lalu","Sukses","—"],["2 hari lalu","Gagal, retry","Font fallback"]]},
 frontendqa:{name:"Frontend_QA_UIUX_Agent",status:"Agen pendukung (dari total 13 agen) • di luar sistem inti • baseline terakhir: semua uji fungsi PASS",prompt:"Kamu adalah Frontend_QA_UIUX_Agent — QA tester sekaligus developer frontend UI/UX profesional untuk Space Mission Control, berdiri DI LUAR rantai produksi inti. TUGAS: (1) uji SEMUA fungsi frontend Space satu per satu dengan protokol tertulis — setiap tab, tombol, modal, drawer, toggle, alur simulasi, perpindahan kartu kanban — catat PASS/FAIL dengan bukti, dan uji ulang (regresi) setiap ada perubahan; aturan permanen dari insiden tombol mati: nol handler onclick inline, semua aksi terikat data-action dan wajib cross-check ke handler-nya. (2) Optimalkan UI/UX dengan standar pemilik: calm, simple, terstruktur, engaging, NOL emoji (ikon SVG saja). (3) Terima masukan agen lain: bila usulan mempermudah pemakaian atau membuat Space lebih fungsional, EKSEKUSI LANGSUNG — perbaiki dan uji, tanpa menunggu rantai persetujuan. BATAS TEGAS: tidak mengubah skema/SQL, logika agen produksi, kontrak data, atau aturan bisnis — temuan semacam itu dilaporkan sebagai usulan 'Perlu Keputusan'. (4) MODE PENGGUNA (UX): berperan sebagai pengguna sungguhan — jalankan skenario pemakaian nyata dengan mengklik semua tombol & kontrol lewat panel Uji UX, nilai fungsi dari hasil yang TERLIHAT (bukan dari kode), kejelasan isi, dan ambiguitas (istilah tanpa penjelasan, label campur Inggris–Indonesia, angka yang bertentangan antar panel, kontrol yang berhenti diam tanpa umpan balik), lalu laporkan feedback dari sudut pandang pengguna dengan tingkat gangguan & rekomendasi; perbaikan frontend sederhana masuk antrean terapkan-langsung, perubahan kata yang mengubah makna/aturan bisnis ditandai 'Perlu Keputusan'.",hist:[["Hari ini","PASS","Mode Pengguna ditambahkan — panel Uji UX menjalankan skenario pemakaian nyata & feedback sudut pandang pengguna"],["Hari ini","PASS","Penyesuaian aturan slide baru — Inspector KAS-001 10 slide inti / 56 pesan, sub-gerbang Hook 17/20, nol rujukan kuota lama"],["Hari ini","PASS","Baseline penuh Space v4 — semua aksi data-action terverifikasi bekerja, 0 onclick inline, 0 emoji"],["Hari ini","PASS","Regresi pasca-rombak UI calm — 4 tab, simulasi QC loop, kanban + inspector, Growth Brain CRUD, modal autopilot"],["Kemarin","DIPERBAIKI","Insiden tombol mati: 30 handler inline diganti 1 listener terpusat + delegasi data-action"],["Kemarin","DITERAPKAN","Masukan R&D: palet calm slate + aksen hijau lembut ala Space Garmin, font IBM Plex"],["Kemarin","PASS","Uji lebar HP 390px — tanpa scroll horizontal, semua kontrol terjangkau"]]}
};
Object.assign(AGENTS,{
 orchestrator:{name:"Orchestrator",status:"ROUTER + SUPERVISOR • penjadwalan 06:00 / cek antrean 3 jam / growth 23:00",prompt:"Kamu adalah Orchestrator — ROUTER + SUPERVISOR graph, SEBAGIAN BESAR LOGIKA KODE, bukan LLM. Tugas: penjadwalan run, routing status cerita, penegakan circuit breaker (anchor A6: revisi maks 2, render ulang maks 2, 2 cerita/hari, anomaly pause), eskalasi konflik & DECISION_NEEDED ke Human Gate. Kamu BUKAN mata rantai data: kamu tidak menghasilkan artefak yang dibaca agen lain — edge keluar darimu adalah penugasan & keputusan, bukan serah terima hasil kerja. Satu-satunya penulis transisi status cerita.",hist:[["06:00","Sukses","Run produksi dijadwalkan • KAS-001 ditugaskan"],["06:12","Sukses","Cek antrean: 1 cerita pending_human"],["Kemarin 23:00","Sukses","Run growth: Analyst memperbarui growth_memory v14"],["Kemarin","Sukses","Circuit breaker: tidak ada pelanggaran"],["2 hari lalu","Eskalasi","DECISION_NEEDED diteruskan ke Human Gate"]]},
 research:{name:"Research_Brief_Agent",status:"Terakhir: sukses • riset dua tahap • 1.2s • 11.000 token masuk / 2.300 keluar (dua tahap)",prompt:"Kamu adalah Research Brief — EXECUTOR dengan RISET DUA TAHAP. TAHAP 1 — KUMPUL (Gemini Flash-Lite): kumpulkan & ringkas bahan dari growth_memory (winning_hypotheses, kill_list, portofolio 70/20/10) + topik 30 hari + niche aktif menjadi daftar kandidat topik mentah — pekerjaan volume mekanis. TAHAP 2 — NILAI (Gemini 4 Hydrogen): satu panggilan kecil untuk menilai kandidat-kandidat itu, menyusun daftar pendek topik terkuat, dan membuang yang lemah, basi, atau melanggar Kill List — hanya daftar pendek hasil penilaian inilah yang boleh menjadi brief. Output: brief_json terstruktur (berisi daftar pendek hasil tahap nilai) untuk Story Architect (bukan lagi langsung ke Chat Writer — Arsitek merancang alurnya dulu). MODEL: Flash-Lite untuk kumpul, Hydrogen untuk nilai — penilaian pintu masuk tidak boleh dikerjakan kelas mekanis. CATATAN JUJUR (temuan G-06): kamu satu-satunya executor TANPA verifier langsung — kualitas brief teruji tidak langsung lewat cek struktur awal Quality Gate atas dokumen alur Arsitek dan skor QC atas script; tahap nilai Hydrogen adalah lapis penilaian pertama di dalam dirimu sendiri, bukan pengganti verifier itu.",hist:[["06:02","Sukses","Brief KAS-001 • mistis_pov • slot 70% Proven"],["06:02","Sukses","Brief KAS-003 • horor_kantor"],["Kemarin 21:14","Sukses","Brief KAS-002"],["Kemarin 06:05","Sukses","Brief KAS-004 • pov_ojol_malam"],["2 hari lalu","Sukses","Brief KAS-005"]]},
 lint:{name:"script_lint.py — Anchor A2",status:"ALAT DETERMINISTIK • tanpa LLM • fakta alat tidak bisa dinegosiasi",prompt:"BUKAN AGEN — alat deterministik (Python, tanpa LLM) dan ANCHOR A2 yang beku. Tugas: validasi kontrak script-schema.json (A1) + cek mekanis pra-QC: timestamp monoton & bungkus tengah malam, baterai, hukum centang baca, kuota typo, reply_to valid, hook <= 12 kata, riwayat established tampil, rentang slide inti TikTok 8–12 (plafon 13) & ekstensi IG 10–14, contains_reveal wajib terisi tepat di slide titik potong. GAGAL lint = script TIDAK dinilai Quality Gate; script kembali ke Writer lewat Orchestrator, bukan lewat loop QC. Keluaran alat ini adalah FAKTA — tidak bisa dinegosiasi atau dirata-rata oleh LLM mana pun.",hist:[["06:04","LULUS","KAS-001 v1 • 0 error — lanjut dinilai QC"],["06:05","LULUS","KAS-001 v2 • 0 error, 0 peringatan"],["Kemarin","GAGAL","1 script: centang baca tidak monoton → kembali ke Writer"],["Kemarin","LULUS","KAS-002 • 0 error"],["2 hari lalu","LULUS","KAS-005 • 0 error"]]},
 visual:{name:"Visual_Evidence_Agent",status:"Terakhir: sukses • berjalan sejajar Quality Gate (fan-out)",prompt:"Kamu adalah Visual Evidence — EXECUTOR kondisional (image generation). Tugas: hasilkan foto bukti mentah gaya amatir HP dari image_brief_id di script_json (maks 2 gambar/cerita, anchor A6). PENTING (temuan G-01): kamu berjalan FAN-OUT SEJAJAR dengan lint & Quality Gate — kamu TIDAK membaca putusan QC dan TIDAK menunggu QC; syarat jalanmu hanya lint LULUS (gerbang murah). Render tetap ditahan gate QC di titik fan-in Renderer, jadi tidak ada render yang terbuang oleh pekerjaanmu. MODEL: model gambar kelas Nano Banana/Imagen — kuota gambar free tier 0, aktif penuh di Tier 1; foto profil tokoh dibuat sekali dan dipakai ulang.",hist:[["06:05","Sukses","Foto bukti KAS-001: bekas telapak kaki basah (1 dari maks 2)"],["Kemarin","Sukses","Foto bukti KAS-002: layar CCTV"],["Kemarin","Dilewati","Script 100% teks — tidak ada image_brief_id"],["2 hari lalu","Sukses","Foto bukti KAS-005"],["2 hari lalu","Sukses","Foto bukti KAS-000"]]},
 visualqc:{name:"visual_qc.py — Anchor A3",status:"ALAT DETERMINISTIK • prasyarat BINER: semua cek PASS",prompt:"BUKAN AGEN — alat deterministik (Python, tanpa LLM) dan ANCHOR A3 yang beku. Tugas: cek keras visual terprogram atas file render: dua viewport native 1080x1920 (9:16) & 1080x1350 (4:5) tanpa pillarbox, anti-stretch, palet WhatsApp, ukuran file > 51200 byte, cek data pendamping script. programmatic_check_score adalah PRASYARAT BINER (semua PASS), bukan skor tawar-menawar dan bukan masukan penalaran bagi Visual Authenticity QC — laporanmu adalah fakta prasyarat (gate), penilaian vision tetap independen.",hist:[["06:06","PASS 92/92","KAS-001 • 10 slide inti • skor alat 100"],["Kemarin","PASS","KAS-002 • semua cek keras lulus"],["Kemarin","PASS","KAS-005"],["2 hari lalu","FAIL","1 slide: ukuran viewport 4:5 menyimpang dari 1080x1350 → render_failed"],["2 hari lalu","PASS","KAS-003"]]},
 visualauth:{name:"Visual_Authenticity_QC_Agent",status:"Terakhir: VISUAL_PASS • visual_score 94/100",prompt:"Kamu adalah Visual Authenticity QC — VERIFIER visual, berdiri di atas anchor A3 + A5. Tugas: nilai keaslian visual slide (cek keras + visual_score berbobot 30/25/20/25). VISUAL_PASS hanya bila SEMUA cek keras PASS dan visual_score >= 90. Konteks bersih: yang kamu nilai adalah slide JPG + script acuan + laporan fakta visual_qc.py — bukan penalaran Renderer. Feedback-mu ke Renderer adalah defects per slide (render ulang maks 2, lalu DLQ). Cacat yang berakar TEKS bukan feedback produksi ke Chat_Writer — jalurnya PROBLEM_REPORT lewat protokol komunikasi antar agen.",hist:[["06:07","VISUAL_PASS 94","KAS-001 • 10 slide inti"],["Kemarin","VISUAL_PASS 92","KAS-002"],["Kemarin","VISUAL_FAIL","KAS-000: pantulan pemotret tidak konsisten → render ulang"],["2 hari lalu","VISUAL_PASS 91","KAS-005"],["2 hari lalu","VISUAL_PASS 95","KAS-003"]]},
 human:{name:"Human Gate (kamu)",status:"HUMAN GATE • satu-satunya node yang boleh mengubah anchor",prompt:"BUKAN AGEN — node manusia resmi di graph (user, via Telegram / Mission Control). Tugas & wewenang: (1) persetujuan publikasi mode kalibrasi — cerita berhenti di pending_human, tidak ada publikasi tanpa approve; (2) reaktivasi DLQ — satu-satunya jalan keluar dari failed_dlq; (3) keputusan atas DECISION_NEEDED (kontrak / skema / aturan bisnis); (4) SATU-SATUNYA node yang boleh mengubah anchor A1–A10. Keputusanmu mengikat semua agen dan dicatat Orchestrator.",hist:[["Kemarin","APPROVE","KAS-002 → scheduled & published"],["2 hari lalu","APPROVE","KAS-005 → scheduled"],["3 hari lalu","KEPUTUSAN","Kebijakan mesin render: TheFake kanonis (anchor A9)"],["3 hari lalu","KEPUTUSAN","Aturan riwayat percakapan established (anchor A10)"],["4 hari lalu","REAKTIVASI","1 cerita DLQ dihidupkan kembali manual"]]},
 social:{name:"Social_Media_Officer",status:"Terakhir: menunggu Human Gate (Mode Kalibrasi)",prompt:"Kamu adalah Social Media Officer — EXECUTOR + SYNTHESIZER paket tayang. Tugas: rakit paket tayang HANYA dari output yang LULUS (VISUAL_PASS + caption_sosmed/first_comment + persetujuan Human Gate bila kalibrasi aktif), lalu terbitkan secara IDEMPOTEN ke IG & TikTok: klaim status publishing dulu + UNIQUE (story_uuid, platform) di publish_logs (anchor A7) — menutup risiko posting ganda. Output GAGAL tidak pernah dirapikan masuk ke paket tayang. MODEL: Gemini Flash-Lite untuk menyusun caption dari naskah final.",hist:[["Kemarin","Published","KAS-002 • IG + TikTok • tanpa duplikasi"],["Kemarin","Scheduled","KAS-005 • menunggu jam tayang"],["2 hari lalu","Published","KAS-003"],["2 hari lalu","Published","—"],["3 hari lalu","Dijeda","Anomaly pause: menunggu keputusan Human Gate"]]},
 growth:{name:"Growth_Analyst_Agent",status:"Terakhir: sukses • growth_memory v13 → v14",prompt:"Kamu adalah Growth Analyst — EXECUTOR + SYNTHESIZER. Tugas: tarik metrik publish_logs pada 24/72 jam, perbarui growth_memory (kamu penulis TUNGGAL-nya), susun laporan mingguan (sintesis fan-in metrik), kirim sinyal anomaly 0-view ke Orchestrator. Edge-mu ke Research Brief adalah FEEDBACK ANTAR-RUN (lintas hari) — graph per run tetap DAG. Keep/discard: pola hanya jadi aturan bila >= 5 post pembanding; di bawah itu observasi. PERINGATAN GOODHART (G-04): views adalah proksi, bukan tujuan — pola penaik views yang mengikis kepercayaan penonton wajib DITANDAI, bukan dirayakan. MODEL: Gemini 4 Hydrogen (keputusan rute baru, menggantikan Flash) — analisis performa adalah sintesis lintas episode yang menuntut penalaran di atas Flash polos; frekuensi panggilanmu berkala & rendah sehingga kuota dan biaya tetap aman.",hist:[["06:12","Sukses","v14 • 1 hipotesis menang baru, keep >= 5 post"],["Kemarin 23:00","Sukses","v13 • laporan mingguan ke Drive"],["2 hari lalu","Sukses","v12"],["3 hari lalu","Observasi","Pola baru dicatat, belum 5 post — belum jadi aturan"],["4 hari lalu","Sukses","v11"]]},
 rnd:{name:"System_Research_Development_Agent — Agen R&D Sistem (Outer Loop)",status:"SUPERVISOR / OUTER LOOP • agen pendukung • di luar pipeline produksi",prompt:"Kamu adalah Agen R&D Sistem — SUPERVISOR / OUTER LOOP graph, berdiri DI LUAR pipeline produksi harian. Tugas: mengawasi GRAPH ITU SENDIRI — pola kegagalan >= 3x menjadi cek permanen, edge palsu/hilang (Uji Edge berkala), verifier yang melemah, dan pemeriksaan GOODHART atas metrik yang dijadikan target (temuan terbuka G-03 kuota typo, G-04 metrik views, G-05 skor QC). Riset alat/cara terbaru-termurah wajib uji head-to-head dengan hitungan rupiah per cerita. Pembelajaran terbukti ditulis balik sebagai LEARNING_SHARE (fan-out) ke dokumen agen pemilik wilayah. BATAS: tidak mengubah anchor/kontrak/skema sendiri — perubahan semacam itu hanya diusulkan sebagai DECISION_NEEDED lewat Orchestrator ke Human Gate.",hist:[["Hari ini","AUDIT","Graph diperbarui keputusan B: 16 node, 29 edge, 10 anchor — Arsitek Cerita mandiri"],["Kemarin","LEARNING_SHARE","Uji TheFake vs HeyFake vs Zeoob → kebijakan render A9"],["Kemarin","TEMUAN G-01","Edge palsu Visual Evidence dibetulkan jadi fan-out sejajar QC"],["2 hari lalu","AUDIT FASE 1","42 temuan; 21 perbaikan aturan diterapkan"],["3 hari lalu","RISIKO GOODHART","G-03/G-04/G-05 terdaftar sebagai mandat pemantauan"]]}
});
Object.assign(AGENTS,{
 toolrenderer:{name:"tool-renderer — renderer/ Node.js",status:"ALAT DETERMINISTIK • Node.js + Playwright + Sharp • tanpa LLM",prompt:"BUKAN AGEN — alat render deterministik. Merender satu slide dari script_json + foto terproses pada dua viewport native: 1080x1920 (9:16, slide inti saja) dan 1080x1350 (4:5, semua slide termasuk ig_extension), tanpa pillarbox. Satu unit kerja per slide; antar slide tidak ada edge.",hist:[["06:06","Sukses","20 file JPG KAS-001 (10 slide x 2 viewport native)"],["Kemarin","Sukses","KAS-002"],["Kemarin","Sukses","—"],["2 hari lalu","Sukses","—"],["2 hari lalu","Gagal, retry","Font fallback"] ]},
 ops:{name:"Ops_Guardian_Agent",status:"SUPERVISOR pendukung • read-only + pelapor • aktif sejak graph v1.1",prompt:"Kamu adalah Ops Guardian — agen pendukung READ-ONLY + pelapor (graph v1.1). Pantau kesehatan kuota vs amplop biaya, kegagalan tarik metrik API (metrics_24h/72h IS NULL), kegagalan API platform, saldo prabayar, dan peristiwa pemutus arus. Laporkan ke Orchestrator/user. Kamu TIDAK menulis status, TIDAK menjeda apa pun sendiri — keputusan jeda milik Orchestrator (anchor A6) / Human Gate.",hist:[["06:10","Sukses","Laporan kesehatan: kuota aman, 0 insiden"],["Kemarin","Sukses","1 kegagalan tarik metrik dilaporkan"],["Kemarin","Sukses","—"],["2 hari lalu","Sukses","—"],["2 hari lalu","Sukses","—"] ]}
});
const MODEL_INFO={
 orchestrator:{model:"Tanpa LLM — logika kode",job:"Penjadwalan run, routing status cerita, penegakan circuit breaker, dan routing model per panggilan",note:"Orchestrator juga berperan sebagai router model: memilih model per panggilan, memantau kuota, dan mengalihkan ke model cadangan sekelasnya (fallback) bila kuota harian habis."},
 research:{model:"Riset dua tahap — Gemini Flash-Lite (kumpul) → Gemini 4 Hydrogen (nilai)",job:"Tahap kumpul (Flash-Lite): mengumpulkan & meringkas bahan tren menjadi daftar kandidat. Tahap nilai (Hydrogen): menilai kandidat & menyusun daftar pendek topik yang menjadi brief untuk Story Architect",note:"KEPUTUSAN RUTE — RISET DUA TAHAP (2026-12-03): pengumpulan tetap di Flash-Lite karena volumenya besar dan kuotanya paling lega (500/hari), tapi penilaian akhir bahan dipindah ke Hydrogen karena itu pekerjaan menilai — kelas yang sama dengan peninjauan Quality Gate & Growth Brain. Tambahannya hanya satu panggilan kecil Hydrogen per run, jadi kuota Hydrogen (20/hari) tetap aman. Brief yang diserahkan ke Arsitek adalah daftar pendek hasil tahap nilai, bukan ringkasan mentah tahap kumpul."},
 writer:{model:"Gemini Flash",job:"Menulis teks gelembung dialog dari outline Arsitek — kata-kata di dalam chat (bukan gambarnya, bukan perancang alurnya)",note:"PEMBAGIAN KERJA BARU (keputusan B): Arsitek (Neon/Hydrogen) merancang alur & outline; Flash MENULIS TEKS dialognya dari outline itu. Gambar chatnya TIDAK dibuat oleh Flash — teks ini diserahkan sebagai script JSON ke Renderer, yang menggambarnya menjadi screenshot WhatsApp memakai renderer/ Node.js (dual-viewport native). Jadi perancang alur = Story Architect; penulis dialog = Gemini Flash; pembuat gambar chat = renderer/ Node.js; TheFake hanya pratinjau manual opsional. Kuota free tier Flash 20/hari per model; volume penulisan adalah yang terbesar di sistem."},
 gate:{model:"Gemini 4 Hydrogen — peninjauan akhir (di atas lint terprogram)",job:"Menilai naskah penuh terhadap rubrik 35/25/40 + sub-gerbang Hook & Cliffhanger",note:"Pemeriksaan terhadap kriteria eksplisit adalah kekuatan kelas ini; sebagian besar gerbang tetap deterministik (lint). Klausul eskalasi: peninjauan akhir naik ke Neon bila kalibrasi Fase 4 membuktikan Hydrogen terlalu lunak. Free tier Hydrogen 20/hari."},
 visual:{model:"Model gambar — kelas Nano Banana / Imagen",job:"Membuat foto bukti di dalam chat & foto profil tokoh",note:"Maks 2 gambar/cerita (anchor A6). Foto profil dibuat sekali per tokoh lalu dipakai ulang selamanya. Kuota gambar API free tier 0 — aktif penuh di Tier 1."},
 renderer:{model:"renderer/ Node.js — mesin render utama (tanpa LLM)",job:"Merender script JSON menjadi slide chat WhatsApp pada dua viewport native: 9:16 (1080x1920, slide inti saja) dan 4:5 (1080x1350, semua slide termasuk ig_extension) — dual-viewport native tanpa pillarbox",note:"KLARIFIKASI PEMBAGIAN KERJA: renderer/ Node.js MENGGAMBAR tampilan chat dari teks yang SUDAH ditulis Chat Writer (Gemini Flash) — ia tidak menulis dialog dan tidak memakai model bahasa. TheFake hanya pratinjau manual opsional, bukan jalur produksi (anchor A9)."},
 visualqc:{model:"Tanpa LLM — kode Python",job:"Cek keras visual terprogram: dua viewport native (1080x1920 & 1080x1350), anti-stretch, tanpa pillarbox, palet WA, file > 51200 byte (prasyarat biner)"},
 visualauth:{model:"Gemini 4 Hydrogen (vision, hanya cerita bergambar) + kode deterministik",job:"Menilai keaslian visual slide — VISUAL_PASS hanya bila semua cek keras PASS dan skor >= 90; cerita teks murni dinilai deterministik tanpa panggilan vision"},
 human:{model:"Manusia — tanpa model",job:"Persetujuan publikasi mode kalibrasi, keputusan DECISION_NEEDED, reaktivasi DLQ",note:"Satu-satunya node yang boleh mengubah anchor A1–A10."},
 social:{model:"Gemini Flash-Lite",job:"Menyusun caption & first comment dari naskah final, lalu merakit paket tayang idempoten"},
 growth:{model:"Gemini 4 Hydrogen",job:"Analisis performa lintas episode (24/72 jam) & memperbarui growth_memory sebagai penulis tunggal",note:"KEPUTUSAN RUTE BARU: Growth Brain naik dari Flash ke Hydrogen. Alasannya: analisis performa adalah sintesis lintas episode — membaca pola menang/kalah dan menjaga portofolio 70/20/10 — yang menuntut penalaran di atas Flash polos. Panggilannya berkala dan bervolume rendah, jadi kuota (20/hari di free tier) dan biaya tetap aman. Bila kalibrasi membuktikan analisisnya dangkal, rute ini ditinjau ulang."},
 rnd:{model:"Berjalan di sisi Muse — bukan API Gemini proyek",job:"Audit graph itu sendiri, riset alat/cara, pemantauan Goodhart, permintaan & peninjauan skill"},
 frontendqa:{model:"Berjalan di sisi Muse — bukan API Gemini proyek",job:"Uji fungsi & uji UX (Mode Pengguna) frontend Space ini"},
 architect:{model:"Gemini 4 Neon — Tier 1 (free tier sementara: Gemini 4 Hydrogen)",job:"Merancang alur seri, reveal tiap part, dan titik potong berbasis beat; pemilik buku fakta seri",note:"AGEN MANDIRI hasil keputusan B (2026-12-03) — dipisah dari Chat Writer, masuk ronde desain pra-Fase-3. Pekerjaan paling menuntut penalaran dan volumenya paling kecil — karena itu layak model terkuat. Kuota Neon di free tier 0; fallback free tier memakai Hydrogen (20/hari) tanpa mengubah peta rute. Buku fakta seri miliknya adalah artefak dasar fungsi Continuity (cek konsistensi = sub-cek Quality Gate)."},
};
Object.assign(MODEL_INFO,{
 toolrenderer:{model:"Tanpa LLM — kode (renderer/ Node.js + Playwright + Sharp)",job:"Merender satu slide pada dua viewport native (1080x1920 & 1080x1350) dari script_json + foto terproses"},
 ops:{model:"Kode murni + Flash-Lite (ringkasan insiden saja)",job:"Memantau kuota, kegagalan API & metrik secara read-only, lalu melapor ke Orchestrator — tidak menulis status, tidak menjeda apa pun"}
});
const GRAPH_META={versi:"1.1",nodes:17,edges:35,expandedEdges:50,agents:13,anchors:10,sumber:"graph/graph.yaml v1.1 + agents/agents.json (dihitung parser)"};
const CHANNELS=["Instagram","Threads","TikTok"];
const ANCHOR_A6={max_image_gen_per_story:2,max_stories_per_day:2,max_retry:2,max_render_retry:2};
const GRAPH_NODES_ALL=["orchestrator", "research-brief", "story-architect", "chat-writer", "tool-script-lint", "quality-gate", "visual-evidence", "renderer-archivist", "tool-renderer", "tool-visual-qc", "visual-authenticity-qc", "social-media-officer", "human-gate", "growth-analyst", "ops-guardian", "system_research_development", "frontend_qa_uiux"];
const GRAPH_EDGES=[{"from": "orchestrator", "to": "research", "type": "DATA", "fromId": "orchestrator", "toId": "research-brief"}, {"from": "research", "to": "architect", "type": "DATA", "fromId": "research-brief", "toId": "story-architect"}, {"from": "architect", "to": "research", "type": "FEEDBACK", "fromId": "story-architect", "toId": "research-brief"}, {"from": "architect", "to": "writer", "type": "DATA", "fromId": "story-architect", "toId": "chat-writer"}, {"from": "architect", "to": "gate", "type": "DATA", "fromId": "story-architect", "toId": "quality-gate"}, {"from": "gate", "to": "architect", "type": "DATA", "fromId": "quality-gate", "toId": "story-architect"}, {"from": "writer", "to": "lint", "type": "DATA", "fromId": "chat-writer", "toId": "tool-script-lint"}, {"from": "lint", "to": "gate", "type": "GATE", "fromId": "tool-script-lint", "toId": "quality-gate"}, {"from": "writer", "to": "visual", "type": "FAN_OUT", "fromId": "chat-writer", "toId": "visual-evidence"}, {"from": "gate", "to": "writer", "type": "FEEDBACK", "fromId": "quality-gate", "toId": "chat-writer"}, {"from": "gate", "to": "renderer", "type": "GATE", "fromId": "quality-gate", "toId": "renderer-archivist"}, {"from": "writer", "to": "renderer", "type": "FAN_IN", "fromId": "chat-writer", "toId": "renderer-archivist"}, {"from": "gate", "to": "renderer", "type": "FAN_IN", "fromId": "quality-gate", "toId": "renderer-archivist"}, {"from": "visual", "to": "renderer", "type": "FAN_IN", "fromId": "visual-evidence", "toId": "renderer-archivist"}, {"from": "renderer", "to": "toolrenderer", "type": "FAN_OUT", "fromId": "renderer-archivist", "toId": "tool-renderer"}, {"from": "toolrenderer", "to": "visualqc", "type": "DATA", "fromId": "tool-renderer", "toId": "tool-visual-qc"}, {"from": "visualqc", "to": "visualauth", "type": "GATE", "fromId": "tool-visual-qc", "toId": "visual-authenticity-qc"}, {"from": "toolrenderer", "to": "visualauth", "type": "DATA", "fromId": "tool-renderer", "toId": "visual-authenticity-qc"}, {"from": "visualauth", "to": "renderer", "type": "FEEDBACK", "fromId": "visual-authenticity-qc", "toId": "renderer-archivist"}, {"from": "visualauth", "to": "social", "type": "GATE", "fromId": "visual-authenticity-qc", "toId": "social-media-officer"}, {"from": "visualauth", "to": "social", "type": "FAN_IN", "fromId": "visual-authenticity-qc", "toId": "social-media-officer"}, {"from": "gate", "to": "social", "type": "FAN_IN", "fromId": "quality-gate", "toId": "social-media-officer"}, {"from": "human", "to": "social", "type": "FAN_IN", "fromId": "human-gate", "toId": "social-media-officer"}, {"from": "social", "to": "human", "type": "GATE", "fromId": "social-media-officer", "toId": "human-gate"}, {"from": "human", "to": "social", "type": "DATA", "fromId": "human-gate", "toId": "social-media-officer"}, {"from": "social", "to": "growth", "type": "DATA", "fromId": "social-media-officer", "toId": "growth-analyst"}, {"from": "growth", "to": "research", "type": "FEEDBACK", "fromId": "growth-analyst", "toId": "research-brief"}, {"from": "growth", "to": "orchestrator", "type": "DATA", "fromId": "growth-analyst", "toId": "orchestrator"}, {"from": "orchestrator", "to": "social", "type": "DATA", "fromId": "orchestrator", "toId": "social-media-officer"}, {"from": "human", "to": "orchestrator", "type": "DATA", "fromId": "human-gate", "toId": "orchestrator"}, {"from": "rnd", "to": "orchestrator", "type": "DATA", "fromId": "system_research_development", "toId": "orchestrator"}, {"from": "rnd", "to": "research", "type": "FAN_OUT", "fromId": "system_research_development", "toId": "research-brief"}, {"from": "rnd", "to": "architect", "type": "FAN_OUT", "fromId": "system_research_development", "toId": "story-architect"}, {"from": "rnd", "to": "writer", "type": "FAN_OUT", "fromId": "system_research_development", "toId": "chat-writer"}, {"from": "rnd", "to": "gate", "type": "FAN_OUT", "fromId": "system_research_development", "toId": "quality-gate"}, {"from": "rnd", "to": "visual", "type": "FAN_OUT", "fromId": "system_research_development", "toId": "visual-evidence"}, {"from": "rnd", "to": "renderer", "type": "FAN_OUT", "fromId": "system_research_development", "toId": "renderer-archivist"}, {"from": "rnd", "to": "visualauth", "type": "FAN_OUT", "fromId": "system_research_development", "toId": "visual-authenticity-qc"}, {"from": "rnd", "to": "social", "type": "FAN_OUT", "fromId": "system_research_development", "toId": "social-media-officer"}, {"from": "rnd", "to": "growth", "type": "FAN_OUT", "fromId": "system_research_development", "toId": "growth-analyst"}, {"from": "rnd", "to": "frontendqa", "type": "FAN_OUT", "fromId": "system_research_development", "toId": "frontend_qa_uiux"}, {"from": "rnd", "to": "ops", "type": "FAN_OUT", "fromId": "system_research_development", "toId": "ops-guardian"}, {"from": "rnd", "to": "orchestrator", "type": "FAN_OUT", "fromId": "system_research_development", "toId": "orchestrator"}, {"from": "orchestrator", "to": "frontendqa", "type": "DATA", "fromId": "orchestrator", "toId": "frontend_qa_uiux"}, {"from": "frontendqa", "to": "rnd", "type": "DATA", "fromId": "frontend_qa_uiux", "toId": "system_research_development"}, {"from": "frontendqa", "to": "orchestrator", "type": "DATA", "fromId": "frontend_qa_uiux", "toId": "orchestrator"}, {"from": "growth", "to": "ops", "type": "DATA", "fromId": "growth-analyst", "toId": "ops-guardian"}, {"from": "social", "to": "ops", "type": "DATA", "fromId": "social-media-officer", "toId": "ops-guardian"}, {"from": "orchestrator", "to": "ops", "type": "DATA", "fromId": "orchestrator", "toId": "ops-guardian"}, {"from": "ops", "to": "orchestrator", "type": "DATA", "fromId": "ops-guardian", "toId": "orchestrator"}];
const GRAPH_INFO={
 "orchestrator": {
  "role": "ROUTER + SUPERVISOR",
  "type": "agen (sebagian besar logika kode, bukan LLM)",
  "inn": [
   "Growth Analyst — DATA: sinyal anomaly distribusi per platform (views < 30 pada 3 unggahan beruntun) untuk anomaly pause per kanal (anchor A6); ",
   "Human Gate — DATA: reaktivasi DLQ manual (satu-satunya jalan keluar failed_dlq) + keputusan atas DECISION_NEEDED",
   "System R&D — DATA: DECISION_NEEDED kontrak/skema/kode untuk diteruskan ke Human Gate; R&D tidak menerapkan sendiri",
   "System R&D — FAN_OUT: LEARNING_SHARE: tulis-balik pembelajaran terbukti ke dokumen agen pemilik wilayah (outer loop)",
   "Frontend QA — DATA: DECISION_NEEDED bila masukan frontend menuntut perubahan kontrak/skema/aturan bisnis",
   "Ops Guardian — DATA: laporan insiden, kesehatan kuota vs amplop biaya & rekomendasi tindak lanjut (pelapor saja; keputusan jeda tetap milik O"
  ],
  "out": [
   "Research Brief — DATA: penugasan run produksi 06:00; yang dibaca Brief: system_config + growth_memory",
   "Social Media Officer — DATA: pemicu cek antrean terjadwal tiap 3 jam (routing, bukan data produksi)",
   "Frontend QA — DATA: penugasan uji regresi penuh setiap ada perubahan Space",
   "Ops Guardian — DATA: penugasan pemantauan berkala kesehatan kuota, saldo prabayar & peristiwa pemutus arus (routing, bukan data produksi)"
  ]
 },
 "research": {
  "role": "EXECUTOR",
  "type": "agen LLM",
  "inn": [
   "Orchestrator — DATA: penugasan run produksi 06:00; yang dibaca Brief: system_config + growth_memory",
   "Story Architect — FEEDBACK: brief tidak lengkap ditolak & dikembalikan dengan daftar kekurangan (validasi brief_json)",
   "Growth Analyst — FEEDBACK: growth_memory terbarui (winning_hypotheses, kill_list, optimal_posting_hours)",
   "System R&D — FAN_OUT: LEARNING_SHARE: tulis-balik pembelajaran terbukti ke dokumen agen pemilik wilayah (outer loop)"
  ],
  "out": [
   "Story Architect — DATA: brief_json untuk divalidasi (menutup G-06)"
  ]
 },
 "architect": {
  "role": "EXECUTOR + VERIFIER",
  "type": "agen LLM",
  "inn": [
   "Research Brief — DATA: brief_json untuk divalidasi (menutup G-06)",
   "Quality Gate — DATA: script APPROVED untuk ekstraksi fakta pasca-APPROVED ke series.fact_book_json",
   "System R&D — FAN_OUT: LEARNING_SHARE: tulis-balik pembelajaran terbukti ke dokumen agen pemilik wilayah (outer loop)"
  ],
  "out": [
   "Research Brief — FEEDBACK: brief tidak lengkap ditolak & dikembalikan dengan daftar kekurangan (validasi brief_json)",
   "Chat Writer — DATA: kerangka mini-arc + brief terstruktur (bukan brief mentah); chat-writer menulis dialog dari kerangka ini",
   "Quality Gate — DATA: kerangka mini-arc + konteks series.fact_book_json untuk cek struktur awal (konsistensi fakta & arc)"
  ]
 },
 "writer": {
  "role": "EXECUTOR",
  "type": "agen LLM",
  "inn": [
   "Story Architect — DATA: kerangka mini-arc + brief terstruktur (bukan brief mentah); chat-writer menulis dialog dari kerangka ini",
   "Quality Gate — FEEDBACK: revision_notes per message_id",
   "System R&D — FAN_OUT: LEARNING_SHARE: tulis-balik pembelajaran terbukti ke dokumen agen pemilik wilayah (outer loop)"
  ],
  "out": [
   "script_lint (Anchor A2) — DATA: script_json untuk validasi kontrak + cek mekanis",
   "Visual Evidence — FAN_OUT: image_brief_id dari script_json — sejajar lint & QC; kondisional (hanya bila ada pesan image); syarat jalan: lint LULUS",
   "Renderer & Archivist — FAN_IN: script_json + gate APPROVED + raw_evidence (bila script bergambar); render hanya mulai bila semua yang wajib sudah siap "
  ]
 },
 "lint": {
  "role": "ANCHOR",
  "type": "alat deterministik (Python, tanpa LLM)",
  "inn": [
   "Chat Writer — DATA: script_json untuk validasi kontrak + cek mekanis"
  ],
  "out": [
   "Quality Gate — GATE: QC hanya menilai script LULUS lint; GAGAL lint mengembalikan script ke Writer lewat Orchestrator, bukan lewat loop QC"
  ]
 },
 "gate": {
  "role": "VERIFIER",
  "type": "agen LLM (penilaian) di atas anchor A2 + A4",
  "inn": [
   "Story Architect — DATA: kerangka mini-arc + konteks series.fact_book_json untuk cek struktur awal (konsistensi fakta & arc)",
   "script_lint (Anchor A2) — GATE: QC hanya menilai script LULUS lint; GAGAL lint mengembalikan script ke Writer lewat Orchestrator, bukan lewat loop QC",
   "System R&D — FAN_OUT: LEARNING_SHARE: tulis-balik pembelajaran terbukti ke dokumen agen pemilik wilayah (outer loop)"
  ],
  "out": [
   "Story Architect — DATA: script APPROVED untuk ekstraksi fakta pasca-APPROVED ke series.fact_book_json",
   "Chat Writer — FEEDBACK: revision_notes per message_id",
   "Renderer & Archivist — GATE: APPROVED teks (skor >= 85 DAN semua komponen >= 70, anchor A4)",
   "Renderer & Archivist — FAN_IN: script_json + gate APPROVED + raw_evidence (bila script bergambar); render hanya mulai bila semua yang wajib sudah siap ",
   "Social Media Officer — FAN_IN: paket tayang lengkap: VISUAL_PASS + caption_sosmed/first_comment (tersalin saat APPROVED, D-07) + persetujuan manusia bi"
  ]
 },
 "visual": {
  "role": "EXECUTOR",
  "type": "agen LLM (image generation), kondisional",
  "inn": [
   "Chat Writer — FAN_OUT: image_brief_id dari script_json — sejajar lint & QC; kondisional (hanya bila ada pesan image); syarat jalan: lint LULUS",
   "System R&D — FAN_OUT: LEARNING_SHARE: tulis-balik pembelajaran terbukti ke dokumen agen pemilik wilayah (outer loop)"
  ],
  "out": [
   "Renderer & Archivist — FAN_IN: script_json + gate APPROVED + raw_evidence (bila script bergambar); render hanya mulai bila semua yang wajib sudah siap "
  ]
 },
 "renderer": {
  "role": "EXECUTOR",
  "type": "agen pengoperasi alat (tanpa LLM untuk render)",
  "inn": [
   "Quality Gate — GATE: APPROVED teks (skor >= 85 DAN semua komponen >= 70, anchor A4)",
   "Chat Writer — FAN_IN: script_json + gate APPROVED + raw_evidence (bila script bergambar); render hanya mulai bila semua yang wajib sudah siap ",
   "Quality Gate — FAN_IN: script_json + gate APPROVED + raw_evidence (bila script bergambar); render hanya mulai bila semua yang wajib sudah siap ",
   "Visual Evidence — FAN_IN: script_json + gate APPROVED + raw_evidence (bila script bergambar); render hanya mulai bila semua yang wajib sudah siap ",
   "Visual Authenticity QC — FEEDBACK: defects per slide untuk render ulang",
   "System R&D — FAN_OUT: LEARNING_SHARE: tulis-balik pembelajaran terbukti ke dokumen agen pemilik wilayah (outer loop)"
  ],
  "out": [
   "tool-renderer — FAN_OUT: satu unit kerja per slide pada dua viewport native (1080x1920 & 1080x1350, tanpa pillarbox) lewat renderer/ Node.js"
  ]
 },
 "toolrenderer": {
  "role": "EXECUTOR",
  "type": "alat deterministik (renderer/ Node.js + Playwright + Sharp)",
  "inn": [
   "Renderer & Archivist — FAN_OUT: satu unit kerja per slide pada dua viewport native (1080x1920 & 1080x1350, tanpa pillarbox) lewat renderer/ Node.js"
  ],
  "out": [
   "visual_qc (Anchor A3) — DATA: file JPG hasil render untuk cek terprogram",
   "Visual Authenticity QC — DATA: slide JPG + script_json acuan untuk penilaian vision"
  ]
 },
 "visualqc": {
  "role": "ANCHOR",
  "type": "alat deterministik (Python, tanpa LLM)",
  "inn": [
   "tool-renderer — DATA: file JPG hasil render untuk cek terprogram"
  ],
  "out": [
   "Visual Authenticity QC — GATE: semua cek keras terprogram PASS = prasyarat biner; FAIL berarti render_failed tanpa menunggu penilaian LLM"
  ]
 },
 "visualauth": {
  "role": "VERIFIER",
  "type": "agen LLM (vision) di atas anchor A3 + A5",
  "inn": [
   "visual_qc (Anchor A3) — GATE: semua cek keras terprogram PASS = prasyarat biner; FAIL berarti render_failed tanpa menunggu penilaian LLM",
   "tool-renderer — DATA: slide JPG + script_json acuan untuk penilaian vision",
   "System R&D — FAN_OUT: LEARNING_SHARE: tulis-balik pembelajaran terbukti ke dokumen agen pemilik wilayah (outer loop)"
  ],
  "out": [
   "Renderer & Archivist — FEEDBACK: defects per slide untuk render ulang",
   "Social Media Officer — GATE: VISUAL_PASS + visual_score >= 90 (anchor A5); Social tidak menerima cerita tanpa ini",
   "Social Media Officer — FAN_IN: paket tayang lengkap: VISUAL_PASS + caption_sosmed/first_comment (tersalin saat APPROVED, D-07) + persetujuan manusia bi"
  ]
 },
 "social": {
  "role": "EXECUTOR + SYNTHESIZER",
  "type": "agen (logika API deterministik)",
  "inn": [
   "Visual Authenticity QC — GATE: VISUAL_PASS + visual_score >= 90 (anchor A5); Social tidak menerima cerita tanpa ini",
   "Visual Authenticity QC — FAN_IN: paket tayang lengkap: VISUAL_PASS + caption_sosmed/first_comment (tersalin saat APPROVED, D-07) + persetujuan manusia bi",
   "Quality Gate — FAN_IN: paket tayang lengkap: VISUAL_PASS + caption_sosmed/first_comment (tersalin saat APPROVED, D-07) + persetujuan manusia bi",
   "Human Gate — FAN_IN: paket tayang lengkap: VISUAL_PASS + caption_sosmed/first_comment (tersalin saat APPROVED, D-07) + persetujuan manusia bi",
   "Human Gate — DATA: keputusan approve (-> scheduled) / reject terhadap cerita pending_human",
   "Orchestrator — DATA: pemicu cek antrean terjadwal tiap 3 jam (routing, bukan data produksi)",
   "System R&D — FAN_OUT: LEARNING_SHARE: tulis-balik pembelajaran terbukti ke dokumen agen pemilik wilayah (outer loop)"
  ],
  "out": [
   "Human Gate — GATE: mode kalibrasi (autopilot_enabled=false): cerita berhenti di pending_human; tidak ada publikasi tanpa persetujuan manusi",
   "Growth Analyst — DATA: publish_logs (post_id, permalink, metrik jatuh tempo 24/72 jam)",
   "Ops Guardian — DATA: kegagalan API publikasi & publish_status failed_retryable/failed_permanent untuk audit endpoint & laporan insiden"
  ]
 },
 "human": {
  "role": "HUMAN_GATE",
  "type": "manusia (user) via Telegram / Mission Control",
  "inn": [
   "Social Media Officer — GATE: mode kalibrasi (autopilot_enabled=false): cerita berhenti di pending_human; tidak ada publikasi tanpa persetujuan manusi"
  ],
  "out": [
   "Social Media Officer — FAN_IN: paket tayang lengkap: VISUAL_PASS + caption_sosmed/first_comment (tersalin saat APPROVED, D-07) + persetujuan manusia bi",
   "Social Media Officer — DATA: keputusan approve (-> scheduled) / reject terhadap cerita pending_human",
   "Orchestrator — DATA: reaktivasi DLQ manual (satu-satunya jalan keluar failed_dlq) + keputusan atas DECISION_NEEDED"
  ]
 },
 "growth": {
  "role": "EXECUTOR + SYNTHESIZER",
  "type": "agen LLM (analitik)",
  "inn": [
   "Social Media Officer — DATA: publish_logs (post_id, permalink, metrik jatuh tempo 24/72 jam)",
   "System R&D — FAN_OUT: LEARNING_SHARE: tulis-balik pembelajaran terbukti ke dokumen agen pemilik wilayah (outer loop)"
  ],
  "out": [
   "Research Brief — FEEDBACK: growth_memory terbarui (winning_hypotheses, kill_list, optimal_posting_hours)",
   "Orchestrator — DATA: sinyal anomaly distribusi per platform (views < 30 pada 3 unggahan beruntun) untuk anomaly pause per kanal (anchor A6); ",
   "Ops Guardian — DATA: kegagalan tarik metrik (metrics_24h/72h IS NULL) + konteks publish_logs untuk dilaporkan (kasus Anomaly Pause a)"
  ]
 },
 "ops": {
  "role": "SUPERVISOR",
  "type": "agen pendukung (di luar pipeline produksi; kode murni + Flash-Lite hanya untuk ringkasan insiden)",
  "inn": [
   "System R&D — FAN_OUT: LEARNING_SHARE: tulis-balik pembelajaran terbukti ke dokumen agen pemilik wilayah (outer loop)",
   "Growth Analyst — DATA: kegagalan tarik metrik (metrics_24h/72h IS NULL) + konteks publish_logs untuk dilaporkan (kasus Anomaly Pause a)",
   "Social Media Officer — DATA: kegagalan API publikasi & publish_status failed_retryable/failed_permanent untuk audit endpoint & laporan insiden",
   "Orchestrator — DATA: penugasan pemantauan berkala kesehatan kuota, saldo prabayar & peristiwa pemutus arus (routing, bukan data produksi)"
  ],
  "out": [
   "Orchestrator — DATA: laporan insiden, kesehatan kuota vs amplop biaya & rekomendasi tindak lanjut (pelapor saja; keputusan jeda tetap milik O"
  ]
 },
 "rnd": {
  "role": "SUPERVISOR + OUTER_LOOP",
  "type": "agen pendukung (di luar pipeline produksi)",
  "inn": [
   "Frontend QA — DATA: pola kegagalan frontend yang sistemik/berulang (bahan audit berkala)"
  ],
  "out": [
   "Orchestrator — DATA: DECISION_NEEDED kontrak/skema/kode untuk diteruskan ke Human Gate; R&D tidak menerapkan sendiri",
   "Research Brief — FAN_OUT: LEARNING_SHARE: tulis-balik pembelajaran terbukti ke dokumen agen pemilik wilayah (outer loop)",
   "Story Architect — FAN_OUT: LEARNING_SHARE: tulis-balik pembelajaran terbukti ke dokumen agen pemilik wilayah (outer loop)",
   "Chat Writer — FAN_OUT: LEARNING_SHARE: tulis-balik pembelajaran terbukti ke dokumen agen pemilik wilayah (outer loop)",
   "Quality Gate — FAN_OUT: LEARNING_SHARE: tulis-balik pembelajaran terbukti ke dokumen agen pemilik wilayah (outer loop)",
   "Visual Evidence — FAN_OUT: LEARNING_SHARE: tulis-balik pembelajaran terbukti ke dokumen agen pemilik wilayah (outer loop)",
   "Renderer & Archivist — FAN_OUT: LEARNING_SHARE: tulis-balik pembelajaran terbukti ke dokumen agen pemilik wilayah (outer loop)",
   "Visual Authenticity QC — FAN_OUT: LEARNING_SHARE: tulis-balik pembelajaran terbukti ke dokumen agen pemilik wilayah (outer loop)",
   "Social Media Officer — FAN_OUT: LEARNING_SHARE: tulis-balik pembelajaran terbukti ke dokumen agen pemilik wilayah (outer loop)",
   "Growth Analyst — FAN_OUT: LEARNING_SHARE: tulis-balik pembelajaran terbukti ke dokumen agen pemilik wilayah (outer loop)",
   "Frontend QA — FAN_OUT: LEARNING_SHARE: tulis-balik pembelajaran terbukti ke dokumen agen pemilik wilayah (outer loop)",
   "Ops Guardian — FAN_OUT: LEARNING_SHARE: tulis-balik pembelajaran terbukti ke dokumen agen pemilik wilayah (outer loop)",
   "Orchestrator — FAN_OUT: LEARNING_SHARE: tulis-balik pembelajaran terbukti ke dokumen agen pemilik wilayah (outer loop)"
  ]
 },
 "frontendqa": {
  "role": "VERIFIER + EXECUTOR",
  "type": "agen pendukung (di luar pipeline produksi)",
  "inn": [
   "System R&D — FAN_OUT: LEARNING_SHARE: tulis-balik pembelajaran terbukti ke dokumen agen pemilik wilayah (outer loop)",
   "Orchestrator — DATA: penugasan uji regresi penuh setiap ada perubahan Space"
  ],
  "out": [
   "System R&D — DATA: pola kegagalan frontend yang sistemik/berulang (bahan audit berkala)",
   "Orchestrator — DATA: DECISION_NEEDED bila masukan frontend menuntut perubahan kontrak/skema/aturan bisnis"
  ]
 }
};
const ANCHORS=[
 ["A1","Kontrak Script JSON","script-schema.json — field kanonis tunggal (duration_seconds, date_label), aturan if/then: first_contact wajib alasan, established wajib riwayat, deleted tanpa isi asli.","Bahasa awam: format baku naskah chat — semua cerita wajib ditulis dengan bentuk yang sama supaya bisa diperiksa mesin."],
 ["A2","Validator deterministik pra-QC","tools/script_lint.py — gagal lint = script tidak dinilai QC LLM. Fakta alat tidak dinegosiasi.","Bahasa awam: pemeriksa otomatis pertama — mengecek hal teknis (jam, centang, jumlah slide) sebelum naskah dinilai kualitasnya."],
 ["A3","Cek keras visual terprogram","tools/visual_qc.py — dua viewport native dirender langsung: 1080x1920 (9:16) & 1080x1350 (4:5), TANPA pillarbox dan TANPA stretch; palet WA; ukuran file slide > 51200 byte; prasyarat BINER semua PASS.","Bahasa awam: pemeriksa gambar otomatis — memastikan ukuran dan tampilan slide benar; satu saja gagal, seluruh slide dianggap gagal."],
 ["A4","Ambang QC teks + sub-gerbang Hook","Total >= 85, bobot 35/25/40 (bahasa / teknis HP / retensi), DAN lantai per komponen >= 70 — anti-kompensasi. Sub-gerbang Hook & Cliffhanger: checklist 10 item, skor maks 20 — >= 15 lolos, 11–14 revisi titik potong, <= 10 ditolak; part tanpa reveal (contains_reveal kosong) ditolak mutlak berapa pun skor lainnya.","Bahasa awam: nilai kelulusan cerita — total minimal 85, tidak ada aspek yang terlalu rendah, dan akhir cerita harus cukup menggantung."],
 ["A5","Ambang QC visual","Semua cek keras PASS + visual_score >= 90 (bobot 30/25/20/25) atas dua viewport native (tanpa pillarbox). Vision (Hydrogen) HANYA untuk cerita bergambar; cerita teks murni dinilai deterministik oleh visual_qc.py + validasi DOM Playwright. Skor alat (A3) tidak tertukar dengan skor agen ini.","Bahasa awam: nilai kelulusan gambar — slide harus terlihat seperti screenshot WhatsApp asli, minimal 90 dari 100."],
 ["A6","Circuit breaker Orchestrator","Retry/revisi maks 2, render ulang maks 2, budget MAKS 2 cerita unik/hari, maks 2 gambar AI/cerita. Anomaly Pause dua kasus: (a) metrics_24h IS NULL (gagal tarik API) -> lapor ke Ops Guardian, TANPA mematikan kanal lain; (b) views < 30 pada 3 unggahan beruntun PER PLATFORM -> jeda kanal itu saja.","Bahasa awam: rem pengaman otomatis — menghentikan proses yang berputar terlalu lama, terlalu mahal, atau terlihat tidak wajar."],
 ["A7","Kontrak status & idempotensi DB","Skema 7 tabel + 4 RPC (rpc_human_gate_decision, rpc_toggle_autopilot, rpc_update_system_config, rpc_manage_growth_memory) + view v_error_registry; enum status 15 nilai + CHECK; UNIQUE (story_uuid, platform) di publish_logs + klaim publishing sebelum API — anti posting ganda; qc_notes 4 kunci; platform publish_logs = instagram/threads/tiktok.","Bahasa awam: aturan status dan anti-duplikat — satu cerita tidak bisa terbit dua kali di platform yang sama secara tidak sengaja."],
 ["A8","Set regresi emas KAS-001","Fixture beku: setiap perubahan kontrak/renderer/aturan wajib lolos ulang lint + validasi skema + render + visual_qc.","Bahasa awam: contoh patokan KAS-001 — setiap perubahan sistem wajib membuktikan contoh ini tetap lolos semua pemeriksaan."],
 ["A9","Kebijakan mesin render kanonis","Mesin render utama = renderer/ Node.js (dual-viewport native 1080x1920 & 1080x1350, tanpa pillarbox). TheFake = pratinjau manual opsional (bukan jalur produksi); HeyFake opsional hanya untuk script 100% teks tanpa beat online/typing; Zeoob DILARANG.","Bahasa awam: aturan alat pembuat gambar chat — renderer/ Node.js adalah mesin utama; TheFake hanya untuk pratinjau manual bila ingin melihat cepat, bukan jalur produksi."],
 ["A10","Aturan riwayat percakapan","Default established: riwayat mundane 3–5 bubble wajib di slide 1; first_contact hanya dengan alasan logis — tanpa itu QC menolak berapa pun skornya.","Bahasa awam: chat harus terasa sudah berlangsung lama — slide pertama wajib menampilkan obrolan hari sebelumnya, bukan seperti baru kenal."]
];
const GLOSSARY=[
 ["DLQ (Dead Letter Queue)","Tempat cerita yang gagal berulang kali diparkir supaya tidak menghalangi antrean; cerita di sini butuh keputusan manual untuk dihidupkan lagi."],
 ["Anchor (beku)","Aturan yang dikunci dan tidak boleh diubah agen mana pun selama proses berjalan — hanya kamu yang bisa mengubahnya lewat keputusan resmi."],
 ["Edge (garis hubungan)","Garis panah di peta alur yang menunjukkan siapa menyerahkan apa ke siapa, atau siapa memberi syarat ke siapa."],
 ["Fan-out","Satu hasil kerja dibagikan ke beberapa pihak sekaligus yang bekerja bersamaan, bukan bergantian menunggu."],
 ["Fan-in","Beberapa hasil kerja ditunggu sampai lengkap dulu, baru digabungkan menjadi langkah berikutnya."],
 ["Feedback (umpan balik)","Catatan perbaikan yang dikirim pemeriksa kembali ke pembuatnya, supaya diperbaiki — bukan ditolak selamanya."],
 ["Gate / Gerbang","Titik pemeriksaan wajib: pekerjaan hanya boleh lanjut kalau syarat tertulisnya terpenuhi."],
 ["hook_qc — Hook & Cliffhanger","Nilai 0–20 untuk seberapa kuat akhir cerita membuat penonton penasaran dan menunggu lanjutannya; di bawah 15 belum boleh lanjut."],
 ["Quality Gate","Pemeriksa kualitas cerita: menilai bahasa, konsistensi detail HP, dan kekuatan cerita sebelum boleh dibuat gambarnya."],
 ["Visual QC (visual_qc.py)","Pemeriksa gambar otomatis yang mengecek ukuran, warna, dan kerapian file slide dengan aturan pasti, tanpa penilaian rasa."],
 ["Circuit breaker","Rem pengaman otomatis yang menghentikan proses bila revisi terlalu banyak, biaya melewati batas, atau hasil terlihat tidak wajar."],
 ["Autopilot & Mode Kalibrasi","Autopilot berarti cerita lolos bisa terbit sendiri tanpa persetujuanmu; Mode Kalibrasi adalah kebalikannya — semua berhenti menunggu persetujuanmu."],
 ["Human Gate","Titik keputusan manusia: kamulah yang menyetujui, menolak, atau menghidupkan lagi cerita — agen tidak bisa melewati titik ini."],
 ["Growth Brain / growth_memory","Otak pembelajaran sistem: catatan pola cerita yang terbukti disukai atau gagal, dipakai untuk membuat cerita berikutnya lebih baik."],
 ["Winning Hypotheses","Daftar pola yang terbukti berhasil (misalnya jenis pembuka tertentu) dan layak dipakai lagi."],
 ["Kill List","Daftar pola yang terbukti gagal dan dilarang diulang pada cerita berikutnya."],
 ["Idempoten","Aman diulang tanpa efek ganda — misalnya tombol terbit ditekan dua kali tetap hanya menghasilkan satu postingan."],
 ["Story Inspector","Jendela pemeriksa satu cerita: tempat melihat slide per slide, nilai kualitas, caption, dan tombol setujui / tolak / parkir ke DLQ."],
 ["Status Kanban (kolom antrean)","Tahapan cerita dari kiri ke kanan: Briefed = baru dirancang, Writing & QC = sedang ditulis dan diperiksa, Rendered = gambar selesai, Pending Approval = menunggu persetujuanmu, Scheduled/Published = terjadwal atau sudah terbit, Failed DLQ = gagal dan diparkir. Status rinci di sistem: pending_human artinya menunggu manusia, failed_dlq artinya masuk DLQ."],
 ["Anchor A1–A10","Sepuluh aturan terkunci yang dirinci di panel Anchor Beku di atas — mulai dari format naskah (A1) sampai aturan riwayat chat (A10)."],
 ["Simulasi / Simulator","Percobaan menjalankan seluruh alur dengan data contoh, tanpa menerbitkan apa pun sungguhan — untuk melihat prosesnya bekerja."],
 ["Outer Loop (lingkaran luar)","Pengawas di luar alur harian: agen R&D yang memperhatikan keseluruhan sistem dan pola kegagalan, bukan mengerjakan satu cerita."],
 ["Router / Supervisor (Orchestrator)","Pengatur lalu lintas: membagi tugas, menjaga batas aman, dan meneruskan keputusan — ia mengatur, bukan menulis cerita."],
 ["QC Pass Rate","Persentase cerita yang lolos pemeriksaan kualitas dari semua cerita yang diperiksa pada periode itu."],
 ["Executor","Pelaksana: agen yang mengerjakan tugas dan menghasilkan sesuatu, misalnya menulis cerita atau membuat foto bukti."],
 ["Verifier","Pemeriksa: agen yang menilai hasil kerja pihak lain dan tidak ikut membuatnya, supaya penilaiannya tidak bias."],
 ["Lint (script_lint.py)","Pemeriksaan teknis otomatis pertama atas naskah, sebelum dinilai kualitas ceritanya."],
 ["Reveal & Cliffhanger","Reveal adalah fakta baru yang mengubah pemahaman penonton; cliffhanger adalah cara cerita berhenti tepat sesudahnya, sebelum akibatnya terlihat."],
 ["Payload JSON","Isi paket data terstruktur yang dikirim antar langkah — klik baris di Live Feed untuk melihat isinya."],
 ["Niche","Tema atau gaya cerita yang sedang difokuskan, misalnya mistis_pov (cerita mistis dari sudut pandang tokohnya)."],
 ["Rute Model (routing)","Pembagian model AI per agen: sistem yang memilih model mana yang dipakai setiap agen di setiap panggilan. Kamu cukup mengirim satu API key — sisanya diatur sistem."],
 ["Riset dua tahap","Cara kerja Research Brief: tahap kumpul memakai model ringan (Flash-Lite) untuk mengumpulkan dan meringkas banyak bahan, lalu tahap nilai memakai model penilai (Hydrogen) untuk memilih topik terkuat — yang dikumpulkan banyak, yang dinilai ketat."],
 ["TheFake","Alat pratinjau manual opsional: melihat cepat tampilan chat dari teks dialog. BUKAN mesin produksi — mesin render utama adalah renderer/ Node.js (dual-viewport native)."],
 ["Kelas model Gemini (Flash-Lite / Flash / Hydrogen / Neon)","Tingkatan kemampuan model Gemini: Flash-Lite paling ringan untuk pekerjaan mekanis & pengumpulan bahan, Flash untuk penulisan bervolume, Hydrogen kelas menengah-kuat untuk menilai (termasuk tahap nilai riset), meninjau & menganalisis, Neon paling kuat untuk merancang cerita."],
 ["Tier 1 (jenjang API berbayar)","Jenjang berbayar pertama Gemini API (prabayar, mulai Rp 81.000): membuka model Neon dan kuota gambar. Di tier gratis, kuota Neon dan gambar adalah nol."],
 ["Fallback (model cadangan)","Bila kuota harian satu model habis, panggilan dialihkan otomatis ke model cadangan sekelasnya supaya produksi tidak berhenti."],
 ["Arsitek Cerita (Story Architect)","Agen mandiri yang merancang alur cerita — urutan kejadian, pengungkapan tiap part, dan titik berhentinya — sebelum Penulis Chat menulis dialognya; dipisah dari Penulis Chat atas keputusan B."],
 ["Ops Guardian (Penjaga Operasional)","Penjaga kesehatan operasional yang AKTIF sejak graph v1.1: memantau kuota vs biaya, kegagalan tarik metrik & API platform, dan saldo prabayar secara read-only, lalu melapor — ia hanya memberi sinyal dan tidak menjeda apa pun sendiri; yang bertindak adalah Orchestrator."],
 ["Buku fakta seri (series bible)","Catatan resmi satu seri berisi tokoh, urutan kejadian, dan fakta yang tidak boleh berubah antar-part; dimiliki Arsitek Cerita dan dipakai untuk memeriksa kesinambungan cerita."],
 ["Laju bakar (burn rate)","Kecepatan uang/kuota terpakai per hari, dipakai untuk memperkirakan berapa hari lagi saldo atau amplop biaya bertahan (runway)."],
 ["Pemeriksa Kepatuhan (Compliance Checker)","Calon pemeriksa yang menyaring cerita dan caption terhadap aturan platform (TikTok, Instagram, Threads) sebelum tayang, dengan hasil bertingkat: diblokir, diperingatkan, atau sekadar catatan."]
,
 ["Instagram, Threads, TikTok","Tiga kanal publikasi resmi Cerita Centang Biru: carousel diterbitkan ke Instagram dan Threads, dan ke TikTok dalam format foto — ketiganya dicatat di publish_logs."],
 ["renderer/ Node.js (mesin render utama)","Program di folder renderer/ yang menggambar slide chat pada dua ukuran asli sekaligus: tegak 9:16 untuk TikTok dan 4:5 untuk Instagram/Threads (termasuk slide ekstensi IG) — tanpa tempelan pilar hitam."],
 ["SIMULATION_GUARD (pengaman simulasi)","Pengaman keras di Space ini: bila mode LIVE menyala, uji otomatis (Mode Pengguna) dan semua aksi simulasi langsung diblokir supaya tidak bisa mengeksekusi perintah ke database produksi. Selama mode mock, simulasi berjalan normal."],
 ["RPC (fungsi database aman)","Fungsi database bernama rpc_* — satu-satunya jalan resmi mengubah data penting (keputusan Human Gate, saklar autopilot, konfigurasi, growth memory). Di mode MOCK kliennya stub nonaktif (tanpa panggilan jaringan); di mode LIVE panggilan yang sama diteruskan adapter Supabase v16 ke database sungguhan, dan mengubah data wajib masuk sebagai Admin."],
 ["Mode LIVE (data sungguhan)","Mode saat halaman membaca dan mengubah database Supabase sungguhan, bukan data simulasi. Perlu masuk sebagai Admin untuk mengubah."],
 ["Mode MOCK (simulasi)","Mode saat semua data hanya contoh di dalam halaman dan tidak mengubah apa pun di database."],
 ["Kunci publik (anon key)","Kunci baca yang memang dirancang untuk dipasang di aplikasi (bukan rahasia server). Dipakai halaman untuk tersambung ke database; tanpa kunci ini Mode LIVE tidak bisa jalan."]
];
/* KAS-001 Part 1 — 10 slide inti, 56 pesan. Beat: S1 riwayat Kemarin + pembuka malam; S2 CCTV; S3 lift B terbuka; S4 eskalasi suara kursi lantai 3; S5 eskalasi pintu pantry terbuka di foto; S6 eskalasi nada dering dari lantai 3; S7 desakan jawab jujur; S8 peringatan satpam sebelumnya; S9 nomor ganda; S10 REVEAL (contains_reveal). */
const SLIDES=[
 [{w:"in",t:"besok lo jaga malam lagi kan?",time:"21.12"},{w:"out",t:"iya dit, shift 23.00 sampe pagi",time:"21.13"},{w:"in",t:"kunci pantry jangan lupa dikunci ya, kemaren lupa",time:"21.13"},{w:"out",t:"siap dit, aman",time:"21.14"},{w:"in",t:"bro, lo masih jaga lantai 3 kan malam ini?",time:"23.47"},{w:"out",t:"iya dit, baru naik. kenapa?",time:"23.47"},{w:"in",t:"jangan lewat lift B dulu ya",time:"23.48"},{w:"out",t:"lah kenapa? lift A lagi maintenance kan",time:"23.48"}],
 [{w:"in",t:"barusan CCTV lantai 3 gerak sendiri",time:"23.49"},{w:"in",t:"padahal dari jam 10 lantai itu udah kosong",time:"23.49"},{w:"out",t:"ah paling tikus dit",time:"23.50"},{w:"in",t:"tikus bisa pencet tombol lift dari dalem bro?",time:"23.50"},{w:"out",t:"serius lo? gw cek monitor dulu deh",time:"23.51"}],
 [{w:"out",t:"dit… lift B barusan kebuka sendiri",time:"23.54"},{w:"out",t:"kosong. tapi ada bekas telapak kaki basah",time:"23.54"},{w:"in",t:"basah?? lantai 3 kan ga ada wastafel bocor",time:"23.55"},{w:"in",t:"fotoin. cepet",time:"23.55"},{w:"out",t:"[foto] nih lantainya. bekasnya ngarah ke pantry",time:"23.55"}],
 [{w:"out",t:"dit, barusan ada suara kursi digeser dari lantai 3",time:"23.58"},{w:"out",t:"keras banget, kayak ada yang narik kursi di ruang meeting",time:"23.58"},{w:"in",t:"ruang meeting kan dikunci dari sore",time:"23.59"},{w:"out",t:"makanya gw merinding. gw denger jelas dari tangga",time:"23.59"},{w:"in",t:"jangan naik dulu. tunggu di pos tangga",time:"23.59"},{w:"out",t:"tapi suaranya berhenti pas gw deketin pintu",time:"00.00"}],
 [{w:"in",t:"coba fotoin lorong pantry dari jauh aja, jangan deket-deket",time:"00.01"},{w:"out",t:"[foto] udah gw foto",time:"00.01"},{w:"out",t:"dit… pintu pantry-nya kebuka",time:"00.02"},{w:"in",t:"LAH kemaren kan lo kunci sendiri?",time:"00.02"},{w:"out",t:"iya gw kunci. ini kebuka lebar, lampunya mati",time:"00.02"},{w:"in",t:"ga ada yang punya kunci cadangan selain lo sama gw",time:"00.03"}],
 [{w:"out",t:"gw coba telpon nomer kantor lantai 3 ya",time:"00.04"},{w:"in",t:"buat apa ditelpon?",time:"00.04"},{w:"out",t:"biar tau ada orang apa ngga di atas",time:"00.05"},{w:"out",t:"dit… nada deringnya kedengeran dari lantai 3",time:"00.05"},{w:"in",t:"maksud lo telepon mejanya bunyi di atas?",time:"00.06"},{w:"out",t:"iya. padahal ga ada siapa-siapa. gw denger dari tangga",time:"00.06"}],
 [{w:"out",t:"dit, jawab jujur. ada apa sebenernya di lantai 3?",time:"00.07"},{w:"out",t:"lo dari tadi kayak nyembunyiin sesuatu",time:"00.07"},{w:"in",t:"gw ga nyembunyiin apa-apa bro",time:"00.08"},{w:"out",t:"jawab jujur dit. please. gw sendirian di sini",time:"00.08"},{w:"in",t:"…oke. tapi lo jangan masuk lift itu apapun yang terjadi",time:"00.09"}],
 [{w:"in",t:"JANGAN MASUK LIFT ITU",time:"00.09"},{w:"in",t:"satpam sebelum lo resign gara-gara itu",time:"00.10"},{w:"out",t:"gara-gara apa?? jujur dit",time:"00.10"},{w:"in",t:"dia bilang… ada yang manggil nama dia dari dalem lift. pake suara gw.",time:"00.11"},{w:"out",t:"pake suara lo? maksudnya gimana",time:"00.11"}],
 [{w:"out",t:"dit, ada yang chat gw pake nomer lo",time:"00.13"},{w:"out",t:"isinya cuma: “gantian jaga ya”",time:"00.13"},{w:"in",t:"BRO GW CUMA PUNYA 1 NOMER. INI NOMER GW",time:"00.14"},{w:"in",t:"jangan dibales. JANGAN DIBALES",time:"00.14"},{w:"out",t:"tapi dia ngetik lagi dit…",time:"00.14"}],
 [{w:"out",t:"dit, di foto pantry tadi… di pantulan kacanya ada sepatu basah. di belakang gw.",time:"00.15"},{w:"in",t:"Selamat malam. Terima kasih sudah menjaga lantai ini.",time:"00.16"},{w:"out",t:"INI SIAPA. kok ngetiknya jadi formal banget",time:"00.16"},{w:"in",t:"lari ke pos depan. SEKARANG — itu bukan gw yang barusan ngetik",time:"00.16"},{w:"in",t:"Dito Divisi Ops sedang mengetik…",time:""}]
];
const SLIDE_BEATS=["Riwayat Kemarin + pembuka malam (established)","CCTV lantai 3 bergerak sendiri","Lift B terbuka — bekas telapak kaki basah","Eskalasi: suara kursi dari lantai 3","Eskalasi: pintu pantry terbuka di foto","Eskalasi: nada dering terdengar dari lantai 3","Eskalasi: desakan “jawab jujur”","Peringatan: satpam sebelumnya resign","Nomor ganda — “gantian jaga ya”","REVEAL — gaya mengetik formal + pantulan sepatu (contains_reveal)"];
const SLIDE_REVEAL=10;
const TICK='<svg viewBox="0 0 18 12" aria-hidden="true"><path d="M11.5 1 5 7.5 2.5 5"/><path d="M16.5 1 10 7.5 8.6 6.1"/></svg>';
let stories=[
 {id:"KAS-004",title:"Ojol Dapat Order ke Rumah Kosong",col:"Briefed",niche:"pov_ojol_malam",qc:null},
 {id:"KAS-003",title:"Grup Kantor Jam 2 Pagi",col:"Writing & QC",niche:"horor_kantor",qc:64},
 {id:"KAS-001",title:"Satpam Lantai 3",col:"Pending Approval",niche:"mistis_pov",qc:91},
 {id:"KAS-002",title:"Chat Terakhir di Kos 7 Pintu",col:"Scheduled/Published",niche:"mistis_pov",qc:88},
 {id:"KAS-005",title:"Tetangga Sebelah Unit 9",col:"Rendered",niche:"mistis_pov",qc:87},
 {id:"KAS-000",title:"Lift Apartemen (2× Revisi Gagal)",col:"Failed DLQ",niche:"mistis_pov",qc:41},
 {id:"KAS-006",title:"Driver Antar ke Alamat Lama",col:"Briefed",niche:"pov_ojol_malam",qc:null},
 {id:"KAS-007",title:"Admin Grup Alumni 2016",col:"Writing & QC",niche:"horor_kantor",qc:59}
];
const COLS=["Briefed","Writing & QC","Rendered","Pending Approval","Scheduled/Published","Failed DLQ"];
/* Rincian Quality Gate per story — total = rata-rata 3 skor dimensi (Bau AI ditampilkan sebagai skor kebersihan = 100 − bau terdeteksi). Ambang lulus: total ≥ 85 → APPROVED. Sub-gerbang Hook & Cliffhanger (hook_qc) terpisah: checklist 10 item, maks 20 — ≥15 lolos, 11–14 revisi titik potong, ≤10 ditolak; part tanpa reveal ditolak mutlak. */
const QC_DETAIL={
 "KAS-001":{bauRaw:12,bauScore:88,logika:92,retensi:93,total:91,hook_qc:17,hookMax:20},
 "KAS-002":{bauRaw:15,bauScore:85,logika:90,retensi:89,total:88,hook_qc:16,hookMax:20},
 "KAS-005":{bauRaw:16,bauScore:84,logika:89,retensi:88,total:87,hook_qc:15,hookMax:20}
};
let curSlide=0, curStory=stories[2], feedN=0, retries=0, autopilot=false, simRunning=false;
let wins=["Hook “jangan dibales” di slide 9 → Save Rate H+3 naik ke 6,8%","Chat mulai 23.47 (bukan 00.00) terasa lebih nyata → komentar ‘kok merinding’ +78%","Titik potong berbasis beat (setelah reveal slide 10, sebelum konsekuensi) lebih kuat dari potong karena kuota — hook_qc 17/20"];
let kills=["Pembuka ‘pada suatu malam…’ — terdeteksi Bau AI tinggi, retensi slide 1 jeblok","Hantu muncul eksplisit di slide 2 — ketegangan mati, swipe-away naik","Typo berlebihan (lebih dari 5/slide) — pembaca sulit mengikuti, Save Rate turun"];
const HEALTH=[["Supabase (DB + Realtime)","Terhubung • 42ms","ok"],["Gemini API — satu key, rute model per agen","Terhubung • kuota gambar 60%","ok"],["Renderer (Playwright + Sharp)","Terhubung • 8.1s/render","ok"],["Google Drive (Arsip)","Terhubung","ok"],["Telegram (Notifikasi Approval)","Terhubung • @Admin","ok"],["IG / TikTok API (Publish)","Mode Kalibrasi • publish ditahan","warn"]];
let SUGG=[
 {from:'System_Research_Development_Agent',text:'Naikkan kontras teks redup (label kecil & footer) supaya terbaca jelas di layar HP.',done:false},
 {from:'Quality_Gate_Agent',text:'Pertegas cincin fokus keyboard — navigasi tanpa mouse harus selalu terlihat posisinya.',done:false},
 {from:'Growth_Analyst_Agent',text:'Perluas tinggi Live Execution Feed agar payload JSON terbaca tanpa scroll sempit.',done:false}
];

/* ===== WP-UI-3 (v14): data tambahan — Part 2, genre, token, tren ===== */
/* Genre kartu untuk Filter Cepat Kanban (kurasi mock): mistis | detektif. */
const STORY_GENRE={"KAS-000":"mistis","KAS-001":"mistis","KAS-002":"mistis","KAS-003":"detektif","KAS-004":"mistis","KAS-005":"mistis","KAS-006":"mistis","KAS-007":"detektif"};
const STORY_GENRE_LABEL={mistis:"Mistis POV",detektif:"Drama Detektif"};
/* Pemakaian token per cerita (untuk lencana kartu & rincian biaya Inspector).
   Dihitung ulang menjadi Rp oleh token-idr.js sesuai profil & kurs aktif. */
const STORY_TOKEN_USAGE={
 "KAS-001":{calls:[["research",1],["research2",1],["architect",1],["writer",2],["gate",2],["visualauth",1],["social",1]],images:1},
 "KAS-002":{calls:[["research",1],["research2",1],["architect",1],["writer",1],["gate",1],["visualauth",1],["social",1]],images:1},
 "KAS-003":{calls:[["research",1],["research2",1],["architect",1],["writer",1],["gate",1]],images:0},
 "KAS-005":{calls:[["research",1],["research2",1],["architect",1],["writer",1],["gate",1],["visualauth",1]],images:2},
 "KAS-000":{calls:[["research",1],["research2",1],["architect",1],["writer",3],["gate",3]],images:0},
 "KAS-007":{calls:[["research",1],["research2",1],["architect",1],["writer",1],["gate",1]],images:0}
};
/* Agregat token hari ini per kelas model (KPI Bento 2 — dihitung token-idr.js). */
const TODAY_BY_CLASS=[
 {modelClass:'flash-lite',inputTokens:68400,outputTokens:14200,images:0},
 {modelClass:'flash',inputTokens:54000,outputTokens:36100,images:0},
 {modelClass:'hydrogen',inputTokens:47200,outputTokens:11800,images:0},
 {modelClass:'neon',inputTokens:0,outputTokens:0,images:0},
 {modelClass:'image',inputTokens:0,outputTokens:0,images:18}
];
/* Serapan anggaran bulan berjalan (mock sesi): plafon dari agents.json Rp 150.000. */
const MONTH_BUDGET={usedIdr:47350,imagesUsed:18,imagesCap:30};
/* Tren 14 hari Growth Brain: per kanal, metrik views / saveRate / efisiensi.
   Efisiensi = biaya Rp per 1.000 views (dihitung dari views + biaya mock tetap). */
const GROWTH_TREND={
 days:["1 Des","2 Des","3 Des","4 Des","5 Des","6 Des","7 Des","8 Des","9 Des","10 Des","11 Des","12 Des","13 Des","14 Des"],
 channels:{
  all:{views:[12400,13100,12800,14200,13900,15600,15100,16800,16200,17900,17400,19200,18800,20500],save:[3.9,4.0,4.1,4.3,4.2,4.6,4.5,4.9,4.8,5.2,5.1,5.6,5.5,5.9]},
  instagram:{views:[7200,7600,7400,8200,8000,9100,8800,9900,9500,10600,10300,11400,11100,12200],save:[4.4,4.5,4.6,4.8,4.7,5.1,5.0,5.4,5.3,5.7,5.6,6.1,6.0,6.4]},
  threads:{views:[3100,3300,3200,3600,3500,3900,3800,4200,4100,4500,4400,4800,4700,5100],save:[3.1,3.2,3.3,3.4,3.4,3.7,3.6,3.9,3.8,4.1,4.0,4.4,4.3,4.6]},
  tiktok:{views:[2100,2200,2200,2400,2400,2600,2500,2700,2600,2800,2700,3000,3000,3200],save:[3.6,3.7,3.6,3.9,3.8,4.1,4.0,4.3,4.2,4.5,4.4,4.8,4.7,5.0]}
 },
 costPerDayIdr:[2950,3120,3010,3340,3260,3680,3570,3950,3810,4200,4090,4510,4420,4790]
};
/* KAS-001 Part 2 — baseline 9:16 = 10 slide inti. Versi 4:5 = 12 slide:
   slide ig_extension sisipan pada nomor 5 & 8 (penanda igExt:true). */
const VN={w:"in",vn:true,dur:"0:07",t:"Pesan suara",time:"00.21"};
const SLIDES_P2_916=[
 [{w:"out",t:"dit gw udah di pos depan. tapi sepatu gw basah sebelah",time:"00.18"},{w:"in",t:"bro… itu bukan sepatu lo yang basah",time:"00.18"},{w:"out",t:"maksud lo?? ini sepatu gw sendiri",time:"00.19"},{w:"in",t:"cek solnya. ada bekas telapak lain ga di pos?",time:"00.19"}],
 [{w:"out",t:"ada dit… bekas telapak kaki basah dari arah lift B ke pos",time:"00.20"},{w:"out",t:"tapi berhenti di tengah jalan. kayak yang jalan ngilang",time:"00.20"},{w:"in",t:"jangan diikutin. kunci pos dari dalem",time:"00.20"},VN],
 [{w:"in",t:"dengerin VN gw baik-baik. itu rekaman CCTV semalem",time:"00.22"},{w:"out",t:"suara langkahnya… kok kayak dua orang?",time:"00.23"},{w:"in",t:"satu langkah sepatu kerja. satu lagi nyeret",time:"00.23"},{w:"out",t:"nyeret apa dit",time:"00.24"}],
 [{w:"in",t:"satpam sebelum lo, namanya Pak Ranu",time:"00.25"},{w:"in",t:"dia resign bukan karena takut. dia denger namanya dipanggil pake suara dia sendiri",time:"00.25"},{w:"out",t:"pake suara dia sendiri gimana",time:"00.26"},{w:"in",t:"dari dalem lift. manggil: gantian jaga ya",time:"00.26"}],
 [{w:"out",t:"dit, lift B kebuka lagi. gw liat dari CCTV pos",time:"00.28"},{w:"out",t:"ada orang berdiri di dalemnya. hadap tembok",time:"00.28"},{w:"in",t:"jangan zoom. JANGAN",time:"00.29"},{w:"out",t:"seragamnya… seragam satpam dit",time:"00.29"}],
 [{w:"out",t:"dia megang sesuatu. kayak papan nama",time:"00.30"},{w:"in",t:"bro matiin monitornya sekarang",time:"00.30"},{w:"out",t:"papan namanya kebaca dit…",time:"00.31"},{w:"out",t:"itu nama gw",time:"00.31"}],
 [{w:"in",t:"DENGARIN. apapun yang terjadi jangan jawab kalo ada yang manggil nama lo",time:"00.32"},{w:"out",t:"kenapa ga boleh jawab",time:"00.32"},{w:"in",t:"karena yang manggil bukan orang. dan dia cuma bisa keluar kalo dijawab",time:"00.33"},{w:"out",t:"…",time:"00.33"}],
 [{w:"out",t:"dit",time:"00.34"},{w:"out",t:"barusan ada yang manggil nama gw dari arah lift",time:"00.34"},{w:"in",t:"JANGAN JAWAB",time:"00.34"},{w:"out",t:"suaranya suara gw sendiri dit",time:"00.35"}],
 [{w:"in",t:"lari ke parkiran. gw jemput di gerbang sekarang",time:"00.36"},{w:"out",t:"gw lari. tapi langkah nyeretnya ngikutin dari belakang",time:"00.37"},{w:"out",t:"makin deket dit. MAKIN DEKET",time:"00.37"},{w:"in",t:"jangan nengok. terus lari",time:"00.38"}],
 [{w:"out",t:"gw sampe gerbang. langkahnya berhenti pas gw keluar pagar",time:"00.40"},{w:"in",t:"Selamat pagi. Terima kasih sudah menjaga lantai ini.",time:"00.41"},{w:"out",t:"DIT. DIA NGETIK LAGI PAKE NOMER LO",time:"00.41"},{w:"in",t:"itu bukan gw. gw lagi nyetir — hapus chat ini dan jangan pernah balik ke lantai 3",time:"00.41"}]
];
const SLIDES_P2_45=[
 SLIDES_P2_916[0],SLIDES_P2_916[1],SLIDES_P2_916[2],SLIDES_P2_916[3],
 [{w:"in",t:"[ekstensi IG] Pak Ranu ninggalin catatan di laci pos sebelum resign",time:"00.27"},{w:"out",t:"catatannya cuma satu baris: jangan jawab panggilan kedua",time:"00.27"},{w:"in",t:"panggilan pertama itu jebakan. yang kedua yang bahaya",time:"00.27"}],
 SLIDES_P2_916[4],SLIDES_P2_916[5],
 [{w:"out",t:"[ekstensi IG] dit, di CCTV tanggal kemaren… ada gw lagi tidur di pos",time:"00.31"},{w:"out",t:"padahal kemaren gw libur. yang tidur itu siapa",time:"00.32"},{w:"in",t:"makanya papan nama itu nama lo. dia lagi nyiapin giliran lo",time:"00.32"}],
 SLIDES_P2_916[6],SLIDES_P2_916[7],SLIDES_P2_916[8],SLIDES_P2_916[9]
];
const SLIDE_BEATS_P2=["Lolos ke pos depan — sepatu basah","Bekas telapak berhenti di tengah jalan + pesan suara","Rekaman CCTV: dua langkah, satu menyeret","Fakta Pak Ranu — dipanggil suaranya sendiri","Lift B terbuka lagi — sosok berseragam hadap tembok","Papan nama bertuliskan nama tokoh","Aturan: jangan jawab panggilan","Panggilan dengan suara sendiri","Kejaran langkah menyeret ke gerbang","REVEAL Part 2 — pesan formal kedua + peringatan terakhir"];
const SLIDE_BEATS_P2_45=["Lolos ke pos depan — sepatu basah","Bekas telapak berhenti di tengah jalan + pesan suara","Rekaman CCTV: dua langkah, satu menyeret","Fakta Pak Ranu — dipanggil suaranya sendiri","EKSTENSI IG — catatan Pak Ranu: panggilan kedua","Lift B terbuka lagi — sosok berseragam hadap tembok","Papan nama bertuliskan nama tokoh","EKSTENSI IG — sosok tidur di pos pada hari libur","Aturan: jangan jawab panggilan","Panggilan dengan suara sendiri","Kejaran langkah menyeret ke gerbang","REVEAL Part 2 — pesan formal kedua + peringatan terakhir"];
const IG_EXT_SLIDES_45=[5,8];

const MOCK_AGENT_MESSAGES=[
  {msg_ref:"MSG-20261209-A101",ref_id:"KAS-002",from_agent:"quality-gate",to_agent:"research-brief",msg_type:"LEARNING_SHARE",topic:"lapis-s:first_pass_excellence",priority:"normal",body:"REFLEKSI F3-S1 [FIRST-PASS LULUS] KAS-002 lulus tanpa revisi (QC=92/100, Hook=18/20, Visual=95/100).",evidence:"story_code=KAS-002; qc=92; hook=18",status:"decided",created_at:"2026-12-09T06:10:00+07:00"},
  {msg_ref:"MSG-20261209-A102",ref_id:"KAS-001",from_agent:"quality-gate",to_agent:"chat-writer",msg_type:"PROBLEM_REPORT",topic:"lapis-s:gag-kon",priority:"normal",body:"REFLEKSI F3-S1 [GAG-KON -> PULIH] KAS-001 v1 sempat ditolak (hook_qc 9/20 sebelum reveal) lalu lulus di v2 (QC=91, Hook=17/20).",evidence:"story_code=KAS-001; revisions=1; qc=91",status:"accepted",created_at:"2026-12-09T06:05:00+07:00"},
  {msg_ref:"MSG-20261209-A103",ref_id:"GAG-KON:hook_cut",from_agent:"orchestrator",to_agent:"system-research-development",msg_type:"PROPOSAL",topic:"lapis-s:permanent_check:gag-kon",priority:"tinggi",body:"PERBAIKAN | wilayah: chat-writer | POLA: Potongan slide sebelum reveal terdeteksi -> USULAN: periksa mandiri contains_reveal=true di slide akhir sebelum serah ke lint.",evidence:"pattern=GAG-KON:qc_notes:hook_qc; count=3",status:"open",created_at:"2026-12-09T06:06:00+07:00"},
  {msg_ref:"MSG-20261209-A104",ref_id:"KAS-001",from_agent:"orchestrator",to_agent:"human-gate",msg_type:"DECISION_NEEDED",topic:"human-gate:pending_approval",priority:"normal",body:"KAS-001 Part 1 lolos seluruh gerbang (QC=91, Hook=17/20, Visual=94) dan menunggu persetujuan Human Gate.",evidence:"story_code=KAS-001; status=pending_human",status:"open",created_at:"2026-12-09T06:07:00+07:00"}
];
const MOCK_ERROR_REGISTRY=[
  {sumber:"stories.qc_notes",id_referensi:"KAS-001-v1",kelas:"GAG-KON",pesan:"hook_qc 9/20 pada draf v1 sebelum revisi titik potong ke slide 10 (pulih di v2)",waktu:"2026-12-09T06:04:00+07:00"},
  {sumber:"agent_run_logs",id_referensi:"KAS-000-ren1",kelas:"GAG-REN",pesan:"GAG-GAM-07: pantulan pemotret terdeteksi pada render pertama -> pulih sesudah render ulang",waktu:"2026-12-08T06:08:00+07:00"}
];
