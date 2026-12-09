# SPESIFIKASI PERUBAHAN — Mission Control v16 Dual-Mode Live (MOCK + LIVE Supabase Realtime)

- **Pemilik / penanggung jawab:** Frontend QA (`agents/frontend-qa-uiux.md`) — WP-3A-4
- **Rantai delegasi:** user TRI (otorisasi penuh + `repair_authorized=true`, mandat 2026-12-05 14:38)
  → Muse (koordinator utama) → koordinator pelaksana v16 → Frontend QA (penanggung jawab + pelaksana teknis)
- **Tanggal spesifikasi:** 2026-12-05 (dibuat sesudah WP-3A-2 DONE PENUH 33/33 dan WP-3A-3 DONE PENUH Telegram + Drive)
- **Repo Space (sumber v15, JANGAN diedit langsung oleh subagen):**
  `~/workspace/ts-spaces/wa-content-factory-mission-control/`
- **Repo utama:** `~/workspace/wa-content-factory/`
- **Pelacak:** `docs/FASE3_GELOMBANG_3A_STATE.json` (WP-3A-4 `IN_PROGRESS`)
- **Status dokumen ini:** SPESIFIKASI — cukup rinci untuk diteruskan langsung ke `artifact.edit`
  oleh koordinator tanpa menebak-nebak. Bukan penerbitan. Space TIDAK diubah oleh dokumen ini.

---

## 0. Ringkasan satu paragraf (bahasa awam)

v16 membuat Mission Control punya dua mode. Mode MOCK tetap seperti sekarang: semua data
palsu di dalam halaman, semua tombol simulasi bisa diklik bebas. Mode LIVE menyambungkan
halaman ke database Supabase sungguhan: daftar cerita, pengaturan, dan biaya dibaca dari
database, berubah otomatis saat ada perubahan (Realtime), dan keputusan penting (setuju/
tolak cerita, simpan pengaturan, ubah hipotesis) dikirim lewat 4 fungsi RPC resmi. Masuk
mode LIVE harus login dulu sebagai Admin lewat modal login (email + password akun admin).
Selama mode LIVE aktif, semua simulasi dikunci keras supaya uji coba tidak pernah mengubah
data sungguhan. Bila kunci publik (anon key) belum dipasang, halaman tetap jalan normal
dalam mode MOCK dan berkata jujur bahwa mode LIVE belum siap — tidak ada yang dipalsukan.

---

## 1. Keadaan awal v15 yang diverifikasi (dasar spesifikasi ini)

### 1.1 Berkas sumber v15 (MD5 dihitung dari disk, 2026-12-05)

| Berkas | Baris | MD5 |
|---|---|---|
| `index.html` | 652 | `4d65f827356f3556bdd78184ffdd58b2` |
| `styles.css` | 615 | `3dd19772c67b377370e53dd5b8220343` |
| `js/token-idr.js` | 113 | `d075fa4919a0dbb1247b223f7e639f33` |
| `js/mock-data.js` | 454 | `e5ce58a8d7151ed9f76ab0ab356d69ad` |
| `js/rpc-client.js` | 44 | `06dc7a32856e49dcb38c12392c8ab994` |
| `js/app.js` | 315 | `cacdf1da18df4db6866d02e41f0d2808` |
| `js/qa-suite.js` | 358 | `bbd55ba9b9f3f45ab37b6d578ada2155` |
| `assets/icon.webp` | — | `d1f4e45eb68f26124285e87ab80a6785` (512×512) |
| `space.json` | 8 | runtime `static`, `platformVersion` 15, slug `wa-content-factory-mission-control` |

Catatan struktur: `js/` (akar Space) dan `assets/js/` berisi salinan berkas yang sama
(MD5 identik per pasangan yang diperiksa); sumber kanonis yang diedit adalah `js/` +
`assets/styles.css` + `index.html` akar, sesuai pola v15. `space.json` TIDAK punya field
`env` / konfigurasi / rahasia apa pun — hanya `runtime`, `platformVersion`, `entry`,
`name`, `slug`, `managedCronJobs`.

### 1.2 Yang sudah dipahami dari v15 (tidak perlu dibaca ulang)

- **51 cek `QA_CHECKS`** di `js/qa-suite.js` (baris 25 s.d. akhir array; dihitung:
  `grep -c "^\s*\['" js/qa-suite.js` = 51). Kelompok: 36 cek dasar (v13) + 7 cek v14
  (IDR/kalkulator/Part 2/filter/palette/tooltip/kanban) + 8 cek v15 (anti-bocor KPI #4,
  sakelar profil, geometri 0px node, badge-vs-node, teks node, 2 cek Full Screen,
  rebranding & ikon).
- **26 skenario `runUx`** (26 pemanggilan `uxRec(...)` di dalam `runUx`, tidak termasuk
  definisi fungsi dan pemanggilan darurat di `catch`). Meliputi: buka pertama, 4 tab,
  node/drawer, simulasi 2 cabang Human Gate, Inspector, aksi Approve/Reject/DLQ,
  Growth Brain, System Control, trigger, Drive (toast), palette, filter graph, Part 1/2,
  kalkulator, grafik, antrean perbaikan, Escape, sakelar Kartu #4, 4 skenario Full
  Screen, badge edge, lintasan HP 390px (`#app.sim-mobile`), lintasan lebar saat ini.
- **`js/rpc-client.js` (44 baris):** stub. `liveMode=false`, `mockMode=true`,
  `assertSimulationAllowed(action)` melempar `SIMULATION_GUARD` bila `liveMode=true`,
  `guardRpc(name, opts)` mengembalikan `{ok:true, mocked:true, executed:false}` dalam
  mode mock dan melempar bila `liveMode && opts.simulated`. Empat fungsi:
  `rpcHumanGateDecision`, `rpcToggleAutopilot`, `rpcUpdateSystemConfig`,
  `rpcManageGrowthMemory` — semuanya stub, nol `fetch`/`XHR`/`WebSocket`.
- **`js/token-idr.js`:** tarif + rumus baku, `DEFAULT_FX=16200`, `DEFAULT_CAP_IDR=150000`,
  `TIER1_BALANCE_IDR=81000`, profil `SIMULASI`/`PRODUKSI`, `setFxRate`/`setCapIdr`.
  TIDAK BERUBAH di v16 (kurs/plafon live hanya MENGISI nilai awal lewat setter yang
  sudah ada).
- **`js/mock-data.js`:** data mock lengkap — `AGENTS` (17 kunci), `MODEL_INFO`,
  `GRAPH_META` (17 node / 35 entri edge / 50 expanded), `CHANNELS`
  (Instagram, Threads, TikTok), `ANCHOR_A6` (maks 2 gambar), `ANCHORS` (A1–A10),
  `GLOSSARY` (≥25 istilah), `SLIDES` (10 slide / 56 pesan, reveal slide 10),
  `SLIDES_P2_916` (10) / `SLIDES_P2_45` (12, `IG_EXT_SLIDES_45=[5,8]`),
  `stories` (8 cerita, `let` — bisa diganti isinya), `COLS` (6 kolom kanban),
  `QC_DETAIL`, `wins`/`kills`, `HEALTH`, `SUGG`, `STORY_TOKEN_USAGE`,
  `TODAY_BY_CLASS`, `MONTH_BUDGET={usedIdr:47350, imagesUsed:18, imagesCap:30}`,
  `GROWTH_TREND`. **TIDAK DIUBAH di v16** — mock-data menjadi sumber data
  `MockAdapter` apa adanya.
- **`js/app.js`:** delegasi klik terpusat `data-action` (nol `onclick` inline),
  `renderKanban`, `openInspector`/`renderSlide`/`setRatio`/`storyAction`,
  `renderHyp`/`addHyp`/`editHyp`/`saveHyp`/`delHyp`, `saveConfig`,
  `askAutopilot`/`confirmAutopilot`/`setAuto`, `runSimulation` (12 langkah +
  Human Gate), `humanDecision`, `resetSim`, `renderCosts`/`renderCalc`,
  `fitGraph` (artboard 1780×980), Full Screen (`setFsActive`, `fsDock`,
  `fsFit`/`centerNode`, zoom/pan), `syncFsHud`.
- **`index.html`:** topbar (judul + pill `SIMULATION / MOCK` + `#autoPill` MODE
  KALIBRASI), command bar (sakelar profil `#pfSim`/`#pfProd`, palette, `#fsToggleBtn`),
  4 kartu KPI (Kartu #4 `#kpiBudgetVal`/`#kpiBudgetSub`/`#kpiRingVal`/`#kpiRingGhost`/
  `#kpiImgSource`), 4 tab, Live Workflow (graph 17 node, 50 path edge, 8 `.edgeBadge`,
  `#humanBar`, `#simBtn`), kanban `#kanban`, Growth Brain (`#winList`/`#killList`,
  donut, `#trendChart`), System Control (`#cfgPosts`/`#cfgImg`/`#cfgNiche`/`#cfgGap`/
  `#cfgFxRate`/`#cfgBudgetCap`, `#autoToggle`, `#cfgMsg`, trigger, `#healthList`,
  kalkulator `#calcFx`/`#calcOut`, panel kesiapan kredensial, `#modelSchema`),
  modal konfirmasi `#confirmModal`, palette `#palette`, HUD Full Screen
  (`#fsTopHud`/`#fsBottomHud`, chip `#hudTokens`/`#hudCost`/`#hudBudget`/`#hudProfile`),
  panel kontrak edge `#edgePanel`, `#toast`. Script dimuat berurutan di akhir body:
  `token-idr.js`, `mock-data.js`, `rpc-client.js`, `app.js`, `qa-suite.js`.
- **`styles.css`:** `:root` memuat penanda `--mc-modular-css: 1;` (baris 12),
  aturan `#app.sim-mobile` untuk lintasan HP, kelas `.overlay`/`.modal` dipakai
  `#confirmModal` dan `#palette`.
- **`supabase/schema.sql`** (898 baris, MD5 `f9f7a4ad5966d68dd98f4608586da27c`,
  100 statement): 7 tabel, 2 view, 4 RPC, Realtime sudah diaktifkan untuk
  `stories`, `system_config`, `agent_run_logs` (blok `DO $$ ... ALTER PUBLICATION
  supabase_realtime ADD TABLE ...`, baris 825–854). Rincian RPC di §3.
- **PRE_FASE3_STATE.json:** WP-5 (v13) menutup dengan QA live 36/36 + runUx 15/15;
  v14/v15 menaikkan ke 51 cek + 26 runUx (REVISI_V15_TERPADU_STATE.json).

### 1.3 Pagar anti-regresi v15 (TETAP BERLAKU — dilanggar = FAIL)

1. Identitas `Gayuh's Automated Multi-Agent Content Creator` (judul, `<title>`,
   topbar, HUD FS) — nol kemunculan frasa `WA Content Factory` di UI.
2. `assets/icon.webp` 512×512; favicon WAJIB `href="assets/icon.webp"` (bukan
   `icon.webp` root — build platform MENIMPA `icon.webp` root dengan ikon pool
   256×256 pada setiap build).
3. Kanvas Live Workflow 1780×980, 17 node, 50 edge, 0px tabrakan, celah ≥16px.
4. Full Screen 4-dock + `#drawer` (z-index ≥9000), HUD atas/bawah.
5. 51 cek QA_CHECKS v15 tetap ada dan lolos (nama boleh disesuaikan hanya bila
   perilakunya berubah karena dual-mode — lihat §7.2).
6. 26 runUx v15 tetap ada dan tuntas (dalam mode MOCK).
7. Nol `onclick` inline; satu delegasi klik terpusat + `data-action`.
8. Nol emoji di DOM UI; nol framework JS eksternal (TIDAK BOLEH memuat
   `supabase-js` dari CDN — lihat §2.4).
9. Nol scroll horizontal di 1280px, 390px, dan `#app.sim-mobile`.
10. `SIMULATION_GUARD` utuh saat LIVE aktif.
11. Set regresi emas (`output/golden/`) tidak disentuh; backend tidak disentuh.
12. `autopilot_enabled` WAJIB tetap `FALSE` (batas keras mandat).
13. `GEMINI_API_KEY` (3B) dan kredensial IG/Threads/TikTok (3C) DILARANG diminta.
14. Kredensial HANYA lewat secure vault / `.env` lokal; DILARANG mencetak nilai
    rahasia (kunci, password, JWT, token) di chat, log, kode, atau state.
15. Bangun/terbit HANYA lewat artifact tools oleh koordinator — subagen TIDAK
    memanggil artifact tools dan TIDAK mengedit `.space-build/`.

---

## 2. Arsitektur dual-mode v16

### 2.1 Tiga keadaan mode (satu variabel kebenaran)

```js
// js/supabase-live.js — sumber kebenaran mode
//   'mock'      — default. Data dari mock-data.js. Semua simulasi boleh.
//   'live-anon' — tersambung Supabase sebagai anon (baca publik saja).
//                 Simulasi TETAP DIBLOKIR (guard). Tulis DITOLAK (belum login).
//   'live-auth' — tersambung + sesi Supabase Auth (Admin masuk).
//                 Satu-satunya keadaan yang boleh memanggil 4 RPC.
```

- `RpcClient.isLiveMode()` = `true` bila mode `live-anon` ATAU `live-auth`
  (guard lama tidak berubah maknanya: "bukan mock").
- `RpcClient.isMockMode()` = `true` hanya bila mode `mock`.
- Baru: `RpcClient.isAuthenticated()` = `true` hanya bila mode `live-auth`
  dan sesi memiliki `access_token` yang belum kedaluwarsa.
- `?env=mock` di URL MEMAKSA mode `mock` walau config live ada dan walau
  `localStorage` menyimpan mode live (dipakai QA + pemulihan darurat).
- `?env=live` MENGUSULKAN mode live: adapter mencoba baca anon; bila config
  kosong → tetap `mock` + toast jujur (lihat §6.1).
- Mode terakhir yang berhasil dipakai disimpan di `localStorage` kunci
  `mc-mode` (`'mock'` / `'live-anon'` / `'live-auth'` — hanya namanya, bukan
  rahasia). Saat buka halaman: `?env=` menang atas simpanan; tanpa `?env=`,
  pulihkan simpanan; bila simpanan `live-*` tetapi config kosong → jatuh ke
  `mock` + toast.

### 2.2 Dua adapter, satu bentuk data

```js
// js/supabase-live.js
const MockAdapter = {
  name: 'mock',
  loadStories:      () => Promise.resolve(stories),          // mock-data.js
  loadSystemConfig: () => Promise.resolve({ id:1, autopilot_enabled:false,
    max_posts_per_day:3, max_image_gen_per_story:2, active_niche:'mistis_pov',
    min_part_gap_hours:4, usd_to_idr_rate:TokenIdr.getFxRate(),
    monthly_budget_cap_idr:TokenIdr.getCapIdr() }),
  loadGrowthMemory: () => Promise.resolve({ portfolio_ratio:{proven:70,adjacent:20,wild:10},
    winning_hypotheses:wins, kill_list:kills }),
  loadCostSummary:  () => Promise.resolve(null),             // null = pakai hitung mock
  loadAgentRunLogs: () => Promise.resolve([]),
};
const SupabaseLiveAdapter = { /* §2.3–2.5; bentuk kembalian SAMA PERSIS */ };
let DataSource = MockAdapter; // diganti enterLiveMode(); dikembalikan exitLiveMode()
```

- **Pemetaan status cerita (live → kolom kanban `COLS`):**

  | `stories.status` (DB) | Kolom kanban | Catatan |
  |---|---|---|
  | `briefed` | Briefed | |
  | `writing` / `qc` | Writing & QC | dua status DB dipetakan ke satu kolom mock |
  | `rendered` | Rendered | |
  | `pending_human` | Pending Approval | satu-satunya status yang bisa diputuskan Human Gate |
  | `scheduled` | Scheduled/Published | hasil `approved` |
  | `failed_dlq` | Failed DLQ | hasil `rejected` |
  | nilai lain | Pending Approval | fallback + `console.warn` + label `status:<nilai>` di kartu |

- **Pemetaan baris cerita DB → objek kartu mock:** `{id: story_code, uuid: id,
  title, niche, col: <peta di atas>, qc: <skor total dari qc_notes bila ada,
  else null>, status: <status DB asli>}`. `curStory.uuid` dipakai untuk RPC;
  `curStory.id` (kode, mis. `KAS-001`) tetap dipakai untuk Inspector/pratinjau
  slide mock (pratinjau slide KAS-001 tetap mock — render visual bukan bagian
  v16; kartu cerita non-KAS-001 tetap menampilkan pratinjau contoh KAS-001
  dengan label yang sudah ada).
- **Sistem config live → form:** isi `#cfgPosts`, `#cfgImg`, `#cfgNiche`,
  `#cfgGap`, `#cfgFxRate`, `#cfgBudgetCap` dari baris `system_config id=1`;
  lalu `TokenIdr.setFxRate(usd_to_idr_rate)` dan
  `TokenIdr.setCapIdr(monthly_budget_cap_idr)`; lalu `renderCosts()` +
  `renderCalc()`. Di mode mock, nilai form tetap seperti v15.
- **Growth memory live → Growth Brain:** `winning_hypotheses` → `wins`,
  `kill_list` → `kills`, `portfolio_ratio` → teks donut (70/20/10 diganti
  angka DB bila berbeda; label `growth_memory v14` di donut diganti
  `growth_memory live` + tanggal `last_analyzed_at` bila ada).
- **Biaya live → Kartu #2/#4:** `loadCostSummary()` membaca
  `v_token_cost_summary_idr` window `daily` (lihat §3.3); Kartu #2 menampilkan
  `SUM(total_cost_idr)` hari ini (WIB) + `SUM(total_tokens)`; Kartu #4
  menampilkan `SUM(total_cost_idr)` 30 hari terakhir (`window_label='last_30d'`)
  terhadap `monthly_budget_cap_idr` dari `system_config`. Bila view kosong
  (belum ada run) → tampilkan `Rp 0` + subteks jujur `Belum ada biaya tercatat
  di database (bukan Rp 0 dari simulasi)`. Nilai mock `MONTH_BUDGET`
  (Rp 47.350 / 18 gambar) TIDAK dipakai dalam mode live.
- **Health monitor live:** baris `HEALTH` mock diganti hasil live:
  `Supabase (DB + Realtime)` → `Terhubung • <latensi ms>` / `Gagal • <pesan>`,
  `Realtime` → `Tersambung` / `Putus — pembaruan berkala 30 dtk`,
  baris Gemini/Renderer/Drive/Telegram/IG tetap mock dan DIBERI label
  `(simulasi)` di ujung keterangannya supaya tidak dikira status live.

### 2.3 Transport HTTP (tanpa pustaka luar)

- **DILARANG** memuat `supabase-js` lewat CDN / `<script src>` luar / `import`
  (pagar "nol framework JS eksternal"). Semua panggilan memakai `fetch` bawaan
  + `WebSocket` bawaan.
- **Base URL:** `https://kjnjwgteeubcljjcjbiw.supabase.co` (hostname publik,
  sudah diketahui user — BOLEH ditulis literal di kode).
- **Header setiap panggilan:** `apikey: <ANON_KEY>` + `Accept: application/json`.
  Panggilan terautentikasi menambah `Authorization: Bearer <access_token>`.
  **TIDAK PERNAH** mengirim `service_role` key dari klien (tidak ada di bundel).
- **REST baca (PostgREST):** `GET /rest/v1/<tabel>?select=<kolom>&order=...`
  - `stories?select=id,story_code,title,niche,status,qc_notes,updated_at&order=updated_at.desc`
  - `system_config?select=*&id=eq.1`
  - `growth_memory?select=*&id=eq.1`
  - `agent_run_logs?select=agent_name,model_id,step_status,input_tokens,output_tokens,cost_estimate_idr,created_at&order=created_at.desc&limit=50`
  - `v_token_cost_summary_idr?select=window_label,period_date,agent_name,model_id,total_runs,total_tokens,total_cost_idr`
- **RPC:** `POST /rest/v1/rpc/<nama_fungsi>` dengan `Content-Type: application/json`
  dan body JSON berisi parameter `p_*` (lihat §3.2). Respons bukan 2xx →
  baca `message` dari body JSON dan tampilkan sebagai toast galat (bahasa awam,
  tanpa dump teknis).
- **Auth:** `POST /auth/v1/token?grant_type=password` body
  `{email, password}`; `POST /auth/v1/token?grant_type=refresh_token` body
  `{refresh_token}`. Respons sesi `{access_token, refresh_token, expires_in,
  user:{email}}` disimpan sebagai JSON di `localStorage` kunci
  `mc-supabase-session`. **Password TIDAK PERNAH disimpan.** Logout menghapus
  kunci itu + `POST /auth/v1/logout` (abaikan galat logout — sesi lokal tetap
  dihapus).
- **Token kedaluwarsa:** sebelum RPC, bila `expires_at - now < 60 dtk`,
  refresh dulu; bila refresh gagal → mode turun ke `live-anon` + toast
  `Sesi Admin habis — silakan masuk lagi` + buka modal login.

### 2.4 Realtime (WebSocket mentah, protokol Phoenix)

- **Endpoint:** `wss://kjnjwgteeubcljjcjbiw.supabase.co/realtime/v1/websocket?apikey=<ANON_KEY>&vsn=1.0.0`
  (setelah sesi ada, tambahkan `&access_token=<JWT>` pada koneksi baru; JANGAN
  menulis token ke log).
- **Pesan join (satu channel per tabel):** topik `realtime:public:<tabel>`,
  event `phx_join`, payload `{config:{broadcast:{self:false},
  postgres_changes:[{event:'*', schema:'public', table:'<tabel>'}]}}`.
  Tabel: `stories`, `system_config`, `agent_run_logs` (ketiganya sudah masuk
  publikasi `supabase_realtime` di skema — terverifikasi §1.2).
- **Heartbeat:** kirim `phx_heartbeat` tiap 30 dtk; bila 2 heartbeat tanpa
  jawaban → anggap putus → reconnect.
- **Debounce 150 ms (wajib):** setiap event `postgres_changes` TIDAK langsung
  me-render. Kumpulkan per tabel dalam `pendingTables: Set`; jalankan SATU
  `setTimeout(..., 150)` (trailing-edge): bila dalam 150 ms datang event
  lain (tabel sama/beda), timer di-reset dan semua tabel tertunda di-refresh
  sekaligus. Fungsi: `queueLiveRefresh(table)` + `flushLiveRefresh()`.
  `flushLiveRefresh()` memanggil ulang `loadStories` / `loadSystemConfig` /
  `loadAgentRunLogs` sesuai tabel tertunda, lalu render terkait
  (`renderKanban`, form config, feed). Jumlah refresh tercatat di
  `window.__MC_LIVE_STATS__ = {eventsReceived, flushes, lastFlushAt}` untuk
  dibaca cek QA Q55.
- **Reconnect:** backoff 1 dtk → 2 dtk → 5 dtk → 15 dtk → 30 dtk (maks),
  reset ke 1 dtk sesudah join sukses. Selama putus, tampilkan lencana
  `Realtime putus — pembaruan berkala` dan jalankan **polling darurat 30 dtk**
  (`setInterval` memanggil `refreshLiveData()`); polling berhenti saat WS
  tersambung lagi.
- **Pelajaran TEST-3A (diterapkan di sini):** UI merespons DULU, database
  KEMUDIAN. Untuk Human Gate live: klik Setujui/Tolak langsung menutup
  `#humanBar`, menampilkan toast `Keputusan dicatat — mengirim ke database…`,
  menonaktifkan kedua tombol; BARU sesudah itu RPC dikirim (§4.4).

### 2.5 Berkas baru `js/supabase-live.js` (fungsi-fungsi wajib)

Urutan muat: sesudah `rpc-client.js`, sebelum `app.js` (lihat §5.1).
Semua fungsi diekspos lewat `window.SupabaseLive` (dan `window.LiveMode`
sebagai alias baca status). Daftar fungsi (nama persis — dipakai cek QA):

| Fungsi | Tugas |
|---|---|
| `getConfig()` | Kembalikan `{url, anonKey}` dari `window.__MC_SUPABASE_CONFIG__` (atau `{url:'', anonKey:''}` bila belum dipasang). |
| `isConfigured()` | `true` bila `url` dan `anonKey` tidak kosong. |
| `getMode()` / `setMode(m)` | Baca/atur mode (`mock`/`live-anon`/`live-auth`); `setMode` memanggil `RpcClient.setLiveMode(m!=='mock')`, `renderModeBadge()`, simpan `mc-mode`. |
| `getSession()` / `saveSession(s)` / `clearSession()` | Sesi dari/ke `localStorage` `mc-supabase-session` (JSON; `expires_at` = `Date.now()+expires_in*1000`). |
| `signIn(email, password)` | `POST /auth/v1/token?grant_type=password`; sukses → `saveSession` + `setMode('live-auth')` + `connectRealtime()` + `refreshLiveData()`; gagal → lempar `Error` dengan pesan awam (`Email atau password salah` untuk 400, `Tidak bisa mencapai server` untuk galat jaringan). |
| `signOut()` | Hapus sesi, `disconnectRealtime()`, `setMode('mock')`, `DataSource=MockAdapter`, render ulang dari mock. |
| `ensureFreshToken()` | Refresh bila <60 dtk menuju kedaluwarsa (§2.3). |
| `restGet(path)` | `GET /rest/v1/<path>` (anon; + Bearer bila ada sesi). |
| `callRpc(fn, params)` | `POST /rest/v1/rpc/<fn>`; tolak bila `!isAuthenticated()` dengan pesan `Masuk dulu sebagai Admin untuk mengubah data live`. |
| `loadStoriesLive()` / `loadSystemConfigLive()` / `loadGrowthMemoryLive()` / `loadCostSummaryLive()` / `loadAgentRunLogsLive()` | Baca + normalisasi ke bentuk mock (§2.2). |
| `refreshLiveData()` | Muat ulang semua sumber live + render ulang (`renderKanban`, form, KPI, Growth). Dipakai sesudah login, sesudah RPC sukses, dan oleh polling darurat. |
| `connectRealtime()` / `disconnectRealtime()` | Siklus hidup WebSocket (§2.4). |
| `queueLiveRefresh(table)` / `flushLiveRefresh()` | Debounce 150 ms (§2.4). |
| `enterLiveMode()` | `isConfigured()`? → `setMode('live-anon')`, `DataSource=SupabaseLiveAdapter`, `connectRealtime()`, `refreshLiveData()` : toast `Mode LIVE belum siap — kunci publik belum dipasang` + tetap `mock`. |
| `exitLiveMode()` | `disconnectRealtime()` + `setMode('mock')` + `DataSource=MockAdapter` + render ulang mock. |
| `renderModeBadge()` | Perbarui `#modePill` + chip `#hudProfile` (§4.1). |

---

## 3. Kontrak Supabase yang dipakai (dari `supabase/schema.sql` — JANGAN diubah)

### 3.1 Proyek

- Host: `kjnjwgteeubcljjcjbiw.supabase.co`. Bucket `carousel-slides` (tidak
  dipakai v16). Seed `system_config id=1`: `autopilot_enabled=false`,
  `max_posts_per_day=2`, `max_image_gen_per_story=2`, `active_niche='auto'`,
  `min_part_gap_hours=10`, `usd_to_idr_rate=16200`, `monthly_budget_cap_idr=150000`.
  **Perhatian:** nilai seed `max_posts_per_day=2` dan `min_part_gap_hours=10`
  BERBEDA dari nilai form mock v15 (`3` dan `4`) — saat mode live, form WAJIB
  menampilkan nilai DB (2 dan 10), bukan nilai mock. Cek Q56 mengunci ini.

### 3.2 Keempat RPC (tanda tangan persis — JANGAN salah nama parameter)

Semua RPC `SECURITY DEFINER`, menolak bila `auth.role() <> 'authenticated'`
(pesan: `akses ditolak: hanya pengguna masuk (authenticated) yang boleh ...`),
dan HANYA bisa dieksekusi peran `authenticated` (`REVOKE ... FROM PUBLIC`).

| # | Fungsi | Parameter (body JSON) | Kembalian | Perilaku |
|---|---|---|---|---|
| 1 | `rpc_human_gate_decision` | `p_story_id` (UUID, wajib), `p_decision` (`'approved'`/`'rejected'`, wajib), `p_note` (teks, opsional) | baris `stories` | `approved` → status `scheduled`; `rejected` → `failed_dlq`. Mencatat `agent_messages` (`from_agent='human-gate'`, `status='decided'`). Melempar bila cerita tidak ditemukan. **TIDAK idempoten di server** — klien WAJIB menjaga klik ganda (§4.4). |
| 2 | `rpc_toggle_autopilot` | `p_enabled` (boolean, wajib) | boolean baru | Mengubah `system_config.autopilot_enabled` id=1. **v16 TIDAK PERNAH memanggil dengan `true`** (mandat: autopilot tetap FALSE). Hanya dipakai dengan `false` untuk memastikan/mengembalikan mati (§4.5). |
| 3 | `rpc_update_system_config` | `p_key` (teks, wajib), `p_value` (JSONB skalar, wajib) | baris `system_config` | Daftar putih 8 kunci: `autopilot_enabled`, `max_posts_per_day`, `max_image_gen_per_story`, `active_niche`, `min_part_gap_hours`, `pause_reason`, `usd_to_idr_rate`, `monthly_budget_cap_idr`. Kunci lain DITOLAK server. Nilai dikirim sebagai JSONB skalar (angka/boolean/teks). |
| 4 | `rpc_manage_growth_memory` | `p_action` (`'insert'`/`'update'`/`'delete'`, wajib), `p_id` (UUID, opsional — **tidak dipakai** sebagai kunci baris), `p_payload` (JSONB, default `{}`) | baris `growth_memory` | Selalu mengenai baris tunggal `id=1`. `p_payload` hanya memakai kunci `portfolio_ratio`, `optimal_posting_hours`, `winning_hypotheses`, `kill_list`, `last_analyzed_at`; kunci lain diabaikan. `update` = ubah sebagian (kunci yang tidak dikirim dipertahankan). |

### 3.3 View `v_token_cost_summary_idr` (baca saja, peran `authenticated`)

Kolom: `window_label` (`'daily'` | `'last_30d'`), `period_date` (tanggal WIB,
NULL untuk `last_30d`), `agent_name`, `model_id`, `total_runs`,
`total_input_tokens`, `total_output_tokens`, `total_tokens`,
`total_cost_idr` (NUMERIC 14,2). Sumber: `agent_run_logs`. Peran anon TIDAK
diberi GRANT (baca sebagai anon mengembalikan array kosong — terverifikasi
§8.1). Kartu biaya live memakai agregat view ini, BUKAN hitung `token-idr.js`.

### 3.4 RLS (yang harus dihormati klien)

- Anon: `GET stories` → 0 baris; tulis langsung DITOLAK; RPC DITOLAK
  (penjaga `auth.role()`).
- Authenticated: baca 7 tabel + 2 view diizinkan; tulis langsung DITOLAK
  (mutasi HANYA lewat 4 RPC di atas).
- `agent_run_logs`: TIDAK ADA RPC untuk menulis log QA dari klien.
  **v16 TIDAK mencoba `INSERT` ke `agent_run_logs` dari Space** (akan
  ditolak 403). Hasil QA live dicatat lewat `addFeed` + panel QA seperti
  sekarang; pencatatan ke `agent_run_logs` tetap lewat jalur server/backend
  dan dicatat sebagai **pertanyaan terbuka** (§9.2).

---

## 4. Perubahan per berkas

### 4.1 `index.html` — tambah (TIDAK ada yang dihapus)

1. **Lencana mode di topbar** — ubah pill pertama di `.pills` (saat ini teks
   statis `SIMULATION / MOCK`) menjadi:
   ```html
   <span class="pill sim" id="modePill"><span class="dotp"></span><span id="modePillText">MOCK — data simulasi</span></span>
   ```
   Isi per mode (oleh `renderModeBadge()`):
   - `mock`: `MOCK — data simulasi` (kelas `sim`, seperti sekarang).
   - `live-anon`: `LIVE — baca saja (belum masuk)` (kelas `live`).
   - `live-auth`: `LIVE — Admin masuk: <email>` (kelas `live on`; email
     ditampilkan, BUKAN token). Di layar 390px hanya tampil `LIVE — Admin`.
2. **Tombol mode di command bar** — sesudah tombol `#fsToggleBtn`, tambah:
   ```html
   <button class="btn cmdkBtn" id="modeBtn" data-action="mode-menu">Mode: MOCK</button>
   <button class="btn cmdkBtn" id="authBtn" data-action="auth-open">Masuk Admin</button>
   ```
   `#modeBtn` membuka menu kecil (dropdown sederhana di bawah command bar,
   `#modeMenu`, berisi 3 pilihan radio: `MOCK (simulasi)`, `LIVE baca saja`,
   `LIVE + Masuk Admin`; pilihan `LIVE baca saja` memanggil `enterLiveMode()`,
   pilihan MOCK memanggil `exitLiveMode()`). `#authBtn` membuka modal login;
   sesudah login teksnya menjadi `Keluar Admin` dan `data-action` menjadi
   `auth-logout` (diatur `renderModeBadge()`; SATU tombol, dua keadaan —
   jangan buat dua tombol terpisah). Kedua tombol `type="button"`.
3. **Modal login Admin** — sesudah `#confirmModal`, tambah (memakai kelas
   `.overlay`/`.modal` yang sudah ada):
   ```html
   <div class="overlay" id="authModal"><div class="modal" style="max-width:440px">
     <h2 style="margin-top:0;font-size:18px">Masuk Admin — Mode LIVE</h2>
     <p style="color:var(--muted);line-height:1.65;font-size:14px">Masuk dengan
     akun Admin Supabase untuk mengubah data sungguhan (setuju/tolak cerita,
     simpan pengaturan, ubah hipotesis). Tanpa masuk, Mode LIVE hanya bisa
     membaca. Kata sandi tidak pernah disimpan di halaman ini.</p>
     <label class="field">Email<input type="email" id="authEmail"
       autocomplete="username" placeholder="nama@email.com"></label>
     <label class="field">Kata sandi<input type="password" id="authPass"
       autocomplete="current-password" placeholder="Kata sandi Admin"></label>
     <p id="authMsg" style="font-size:13px;color:var(--red);min-height:18px"></p>
     <div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap">
       <button class="btn" data-action="auth-close">Batal</button>
       <button class="btn primary" id="authSubmit" data-action="auth-submit">Masuk</button>
     </div>
   </div></div>
   ```
   - Submit: baca `#authEmail`/`#authPass`, validasi kosong dulu di klien
     (`Email wajib diisi` / `Kata sandi wajib diisi` di `#authMsg`, tanpa
     panggilan jaringan); lalu `signIn()`; selama menunggu, `#authSubmit`
     `disabled` + teks `Memeriksa…`; sukses → tutup modal + kosongkan
     `#authPass` + toast `Masuk sebagai Admin — Mode LIVE aktif`;
     gagal → `#authMsg` berisi pesan awam + `#authPass` dikosongkan.
   - Tutup lewat `Batal`, klik backdrop (`e.target.id==='authModal'`), dan
     `Escape` — sama seperti modal lain (cek QA Q53).
   - **DILARANG:** `autocomplete` dimatikan? TIDAK — biarkan `username` /
     `current-password` supaya pengelola kata sandi browser bisa bekerja;
     yang dilarang adalah MENYIMPAN password di `localStorage`/kode/log.
4. **Konfigurasi Supabase (placeholder kosong — lihat §6):** tepat sebelum
   `<script src="assets/js/token-idr.js">`, tambah:
   ```html
   <script>window.__MC_SUPABASE_CONFIG__={url:'https://kjnjwgteeubcljjcjbiw.supabase.co',anonKey:''};</script>
   ```
   `anonKey:''` kosong sampai pertanyaan injeksi (§6) terjawab. Adapter
   menolak mode live bila kosong — halaman tetap MOCK.
5. **Urutan script** menjadi: `token-idr.js`, `mock-data.js`, `rpc-client.js`,
   **`supabase-live.js` (BARU)**, `app.js`, `qa-suite.js`. (Cek modularisasi
   diperbarui ke 6 modul — §7.2.)
6. **Yang dipertahankan persis:** judul/topbar, favicon `assets/icon.webp`,
   4 kartu KPI, graph 17 node/50 edge, `#humanBar`, kanban, Growth Brain,
   System Control, `#confirmModal`, `#palette`, HUD FS, `#edgePanel`.
   Tidak ada `onclick` baru; semua tombol baru memakai `data-action`.
7. **Glosarium:** tambah 3 istilah (lewat `GLOSSARY` di `mock-data.js`?
   TIDAK — glosarium dirender dari `GLOSSARY`; tambahkan entri di
   `mock-data.js` adalah perubahan data mock yang diizinkan, 3 baris):
   - `Mode LIVE (data sungguhan)` — `Mode saat halaman membaca dan mengubah database Supabase sungguhan, bukan data simulasi. Perlu masuk sebagai Admin untuk mengubah.`
   - `Mode MOCK (simulasi)` — `Mode saat semua data hanya contoh di dalam halaman dan tidak mengubah apa pun di database.`
   - `Kunci publik (anon key)` — `Kunci baca yang memang dirancang untuk dipasang di aplikasi (bukan rahasia server). Dipakai halaman untuk tersambung ke database; tanpa kunci ini Mode LIVE tidak bisa jalan.`
   Jumlah glosarium menjadi ≥28; cek glosarium v15 (`>=25`) tetap lolos.
   Tambah juga `GLOSS_NODE` untuk `Mode LIVE (data sungguhan)` → `'human'`
   (Human Gate adalah penjaga mode live).

### 4.2 `styles.css` — tambah (jangan ubah aturan v15 yang ada)

1. `#modePill.live{border-color:var(--accent);color:#7CE8B6}` dan
   `#modePill.live.on .dotp{background:var(--accent)}` (dot menyala hanya
   saat `live-auth`).
2. `#modeMenu` — dropdown di bawah command bar: `position:absolute`,
   latar `var(--surface)`, border `var(--line)`, radius 10px, bayangan;
   tombol pilihan `display:block;width:100%;text-align:left` + keadaan
   aktif (`.active`) beraksen. Di `#app.sim-mobile` dan lebar ≤700px,
   menu melebar penuh (`left:12px;right:12px`).
3. `#authModal .field input` memakai gaya `.field input` yang sudah ada;
   tambahkan `#authMsg{min-height:18px}` dan `#authSubmit[disabled]{opacity:.6}`.
4. `#authModal .modal` di HP: `max-width:calc(100vw - 24px)` (aturan sudah
   umum untuk `.modal`? bila belum, tambahkan media query yang sama untuk
   `#authModal .modal` + `#confirmModal .modal`).
5. Lencana `Realtime putus`: `#modePill.degraded{border-color:var(--amber)}`
   + teks lencana ditambah `• Realtime putus` oleh `renderModeBadge()`.
6. **JANGAN ubah:** `--mc-modular-css: 1`, artboard 1780×980, aturan
   `#app.sim-mobile`, geometri KPI #4, drawer 410px / z-index 9000, aturan FS.

### 4.3 `js/supabase-live.js` — BERKAS BARU (lihat §2.5 untuk daftar fungsi)

- Baris pertama: `window.__MC_MODULES__.push('supabase-live')` (pola modul lain).
- `"use strict";` di baris kedua.
- Konstanta: `SUPABASE_HOST='kjnjwgteeubcljjcjbiw.supabase.co'`,
  `REALTIME_DEBOUNCE_MS=150`, `TOKEN_REFRESH_SKEW_MS=60000`,
  `POLL_FALLBACK_MS=30000`, `HEARTBEAT_MS=30000`.
- **DILARANG** di berkas ini: nilai kunci apa pun selain membaca
  `window.__MC_SUPABASE_CONFIG__.anonKey`; `service_role`; `console.log`
  yang mencetak token/sesi (log hanya `console.warn` untuk event tak dikenal,
  tanpa payload).
- Fungsi-fungsi persis seperti tabel §2.5. `callRpc` memanggil
  `RpcClient.setLiveMode`? TIDAK — `callRpc` hanya transport; penjaga
  `assertSimulationAllowed` tetap di `rpc-client.js` untuk aksi simulasi,
  sedangkan `callRpc` menolak bila `!isAuthenticated()`.
- `SupabaseLiveAdapter` memakai fungsi `load*Live()` + pemetaan §2.2.
- Realtime: implementasi Phoenix minimal — kirim JSON
  `{topic, event:'phx_join', payload, ref}`; terima `phx_reply` (periksa
  `status==='ok'` sebelum menandai tersambung) dan `postgres_changes`
  (`payload.data.table` + `payload.data.type` INSERT/UPDATE/DELETE).
  Bila `phx_reply` status bukan `ok` → tutup WS + masuk polling darurat +
  toast `Realtime ditolak server — memakai pembaruan berkala`.
- `window.__MC_LIVE_STATS__` diperbarui pada setiap event/flush (§2.4).

### 4.4 `js/rpc-client.js` — ubah (stub → guard + transport nyata)

Keadaan sekarang 44 baris; target ±140 baris. Yang dipertahankan: nama
keempat fungsi RPC, `assertSimulationAllowed`, pesan `SIMULATION_GUARD`,
perilaku mock (kembalikan `{ok:true, mocked:true, executed:false}` bila
`mockMode`).

1. Tambah keadaan: `let authenticated=false;` + `isAuthenticated()`,
   `setAuthenticated(v)`.
2. `setLiveMode(v)`: seperti sekarang; bila `v===false` juga
   `authenticated=false`.
3. `guardRpc(name, opts)` — cabang baru SESUDAH cabang `liveMode && simulated`
   dan SEBELUM cabang `mockMode`:
   ```js
   if(liveMode && !mockMode){
     if(!authenticated) throw new Error(name + ': masuk dulu sebagai Admin (Mode LIVE baca saja tidak boleh mengubah data).');
     return SupabaseLive.callRpc(name, (opts && opts.params) || {});
     // mengembalikan Promise — pemanggil WAJIB await (lihat §4.5)
   }
   ```
   Perhatian: di mode live, keempat fungsi RPC menjadi **async (Promise)**.
   Semua pemanggil di `app.js` diubah menjadi `async`/`await` (lihat §4.5).
   Di mode mock, fungsi tetap sinkron seperti sekarang (cek QA lama tetap lolos).
4. **Pemetaan nama fungsi → nama RPC server + parameter** (di dalam
   `rpc-client.js`, satu tabel):
   ```js
   const RPC_MAP = {
     rpcHumanGateDecision: { fn:'rpc_human_gate_decision',
       params:(p)=>({ p_story_id:p.story_uuid, p_decision:p.decision, p_note:p.note||null }) },
     rpcToggleAutopilot: { fn:'rpc_toggle_autopilot',
       params:(p)=>({ p_enabled:!!p.enabled }) },
     rpcUpdateSystemConfig: { fn:'rpc_update_system_config',
       params:(p)=>({ p_key:p.key, p_value:p.value }) },
     rpcManageGrowthMemory: { fn:'rpc_manage_growth_memory',
       params:(p)=>({ p_action:p.action, p_id:p.id||null, p_payload:p.payload||{} }) },
   };
   ```
   Pemanggil mengirim bentuk `{story_uuid, decision, note}` /
   `{enabled}` / `{key, value}` / `{action, payload}` — BUKAN lagi bentuk
   mock lama `{max_posts_per_day, ...}` sekaligus (lihat §4.5 butir 4).
5. `assertSimulationAllowed(action)`: tetap melempar bila `liveMode`
   (anon MAUPUN auth). Tidak berubah.

### 4.5 `js/app.js` — ubah (cabang live di samping jalur mock)

Prinsip: **setiap fungsi yang menulis data mendapat cabang
`if (RpcClient.isLiveMode()) { ...live...; return; }` di awal, dan jalur mock
di bawahnya TIDAK DIUBAH satu baris pun.** Fungsi baca/render mendapat
parameter sumber data, bukan duplikasi render.

1. **Delegasi klik (listener pusat v13 + listener v14 + listener v15):**
   tambah aksi baru (TANPA mengubah aksi lama):
   - `mode-menu` → buka/tutup `#modeMenu`.
   - `mode-pick` (atribut `data-mode`) → `live-anon` memanggil
     `SupabaseLive.enterLiveMode()`; `mock` memanggil `SupabaseLive.exitLiveMode()`;
     `live-auth` membuka `#authModal`; tutup `#modeMenu` sesudah pilih.
   - `auth-open` → `openAuthModal()` (bila belum login) — bila sudah login,
     tombol ini sudah berganti menjadi `auth-logout` (butir renderModeBadge).
   - `auth-close` → `closeAuthModal()`.
   - `auth-submit` → `submitAuth()` (async; lihat §4.1 butir 3).
   - `auth-logout` → konfirmasi ringan lewat `toast` + `SupabaseLive.signOut()`
     (TIDAK perlu modal konfirmasi — keluar tidak merusak data; toast
     `Keluar Admin — kembali ke mode MOCK`).
   - Tutup `#modeMenu` bila klik di luar menu (di cabang `if(!el)` pada
     listener pusat: bila `e.target` bukan di dalam `#modeMenu`/`#modeBtn`,
     sembunyikan menu).
   - `Escape` menutup `#authModal` + `#modeMenu` (tambah ke handler
     `keydown` Escape yang sudah ada).
   - Backdrop: `if(e.target.id==='authModal')closeAuthModal();` (sejajar
     `confirmModal`/`inspector` yang sudah ada).
2. **Fungsi baru di `app.js`** (diletakkan sesudah `saveConfig`, sebelum
   `/* SIMULATION */`):
   - `openAuthModal()` / `closeAuthModal()` — tambah/hapus kelas `open`
     pada `#authModal`; fokus ke `#authEmail` saat dibuka; kosongkan
     `#authPass` + `#authMsg` saat dibuka.
   - `async submitAuth()` — validasi kosong → `signIn(email, pass)` →
     sukses: `closeAuthModal()`, `renderModeBadge()`, `refreshLiveData()`;
     gagal: `#authMsg.textContent = pesan awam`; `finally`: kembalikan
     tombol submit.
   - `renderModeBadge()` — perbarui `#modePillText` + kelas `#modePill`,
     teks `#modeBtn` (`Mode: MOCK` / `Mode: LIVE baca saja` /
     `Mode: LIVE Admin`), teks `#authBtn` (`Masuk Admin` / `Keluar Admin`)
     + `data-action`-nya, chip `#hudProfile` (`SIMULASI` tetap untuk profil
     biaya; TAMBAH chip baru `#hudMode` di FS HUD? TIDAK — pakai
     `#hudProfile` yang ada dengan teks `SIMULASI • MOCK` /
     `SIMULASI • LIVE` / `PRODUKSI • LIVE Admin`; perbarui `syncFsHud()`
     agar membaca mode dari `SupabaseLive.getMode()`).
   - `async guardLiveWrite()` — helper: bila mode mock → `false`
     (lanjut jalur mock); bila `live-anon` → toast
     `Masuk dulu sebagai Admin untuk mengubah data live` + buka
     `#authModal` + kembalikan `true` (tahan); bila `live-auth` →
     `ensureFreshToken()` lalu `false`.
3. **`humanDecision(ok)` → async + cabang live (PELAJARAN TEST-3A):**
   ```js
   async function humanDecision(ok){
     if(RpcClient.isLiveMode()){
       if(await guardLiveWrite()) return;
       // 1) RESPON UI DULU (segera, sebelum RPC):
       $('humanBar').classList.remove('open');
       toast(ok?'Keputusan dicatat — mengirim Setujui ke database…':'Keputusan dicatat — mengirim Tolak ke database…');
       if(humanResolve){const r=humanResolve; humanResolve=null; r(ok);} // lepas simulasi bila ada
       // 2) BARU KERJAKAN DATABASE:
       const story = curStory; // cerita yang sedang di-Human-Gate
       if(!story || !story.uuid){ toast('Cerita live tidak ditemukan — keputusan tidak terkirim'); return; }
       try{
         const row = await RpcClient.rpcHumanGateDecision(
           {story_uuid: story.uuid, decision: ok?'approved':'rejected'},
           {params:{story_uuid: story.uuid, decision: ok?'approved':'rejected'}});
         toast(ok?'KAS disetujui — status di database: scheduled':'Run ditolak — status di database: failed_dlq');
         await SupabaseLive.refreshLiveData();
       }catch(e){ toast('Gagal mengirim keputusan: ' + pesanAwam(e) + ' — keputusan belum tersimpan, silakan coba lagi dari Pipeline');
         $('humanBar').classList.add('open'); }
       return;
     }
     // ... jalur mock PERSIS seperti sekarang (assertSimulationAllowed + humanResolve) ...
   }
   ```
   Catatan: pemanggilan RPC memakai DUA argumen (payload lama + `opts.params`)
   agar kompatibel dengan `guardRpc` baru; `humanResolve` dilepas SEBELUM
   RPC supaya simulasi yang tertahan tidak menggantung (bila `runSimulation`
   sedang menunggu di mode live — yang seharusnya tidak terjadi karena
   `runSimulation` diblokir guard — ini pengaman).
   **Penjaga klik ganda:** tombol Human Gate (`[data-action="human-approve"]`
   / `"human-reject"]`) di-`disabled` segera setelah klik pertama di mode
   live; diaktifkan lagi hanya bila RPC gagal. (Server tidak idempoten.)
4. **`storyAction(a)` → async + cabang live:**
   - Live: hanya untuk cerita yang punya `uuid` DAN `status==='pending_human'`.
     `approve` → `rpcHumanGateDecision({story_uuid, decision:'approved'})`;
     `reject`/`dlq` → `decision:'rejected'` dengan `note:'DLQ manual dari Inspector'`
     untuk `dlq`. Respons UI dulu: toast `Mengirim…` + tutup Inspector;
     sesudah RPC sukses: `refreshLiveData()` + toast hasil; gagal: toast galat
     + buka kembali Inspector. Status lain → toast
     `Cerita ini statusnya <status> — hanya cerita Menunggu Persetujuan yang bisa diputuskan di sini`.
   - Mock: PERSIS seperti sekarang (pindah `col` + toast simulasi).
5. **`confirmAutopilot()` → async + cabang live:**
   - Live: **TIDAK PERNAH menyalakan.** Bila `autopilot` sudah `false` dan
     pengguna menekan toggle → modal konfirmasi diganti isinya? TIDAK —
     modal `#confirmModal` tetap, tetapi di mode live tombol `Ya, Aktifkan
     Autopilot` di-`disabled` dan ditambah baris penjelasan di modal
     (dimasukkan lewat `askAutopilot()` live: sisipkan `<p id="autoLockNote">`
     `Autopilot dimatikan untuk Fase 3 — menyalakan perlu keputusan user
     tersendiri.</p>` bila belum ada). Bila pengguna menekan toggle saat
     `autopilot===true` (tidak mungkin terjadi di live karena tidak pernah
     dinyalakan; pengaman) → `rpcToggleAutopilot({enabled:false})` lalu
     `setAuto(false)`.
   - Mock: PERSIS seperti sekarang (termasuk `rpcToggleAutopilot({enabled:true},{simulated:true})`).
6. **`saveConfig()` → async + cabang live:**
   - Live: kumpulkan 6 field (`cfgPosts`, `cfgImg`, `cfgNiche`, `cfgGap`,
     `cfgFxRate`, `cfgBudgetCap`) → bandingkan dengan nilai DB terakhir
     (`window.__MC_LAST_CONFIG__`, disimpan `refreshLiveData()`); untuk
     SETIAP field yang berubah, panggil SATU
     `rpcUpdateSystemConfig({key, value}, {params:{p_key:key, p_value:value}})`
     berurutan; `value` = angka untuk kunci numerik, string untuk
     `active_niche`. `autopilot_enabled` TIDAK PERNAH dikirim dari sini.
     UI dulu: `#cfgMsg` = `Menyimpan ke database…`; sesudah semua sukses:
     `#cfgMsg` = `Tersimpan di database: <ringkasan>` + `TokenIdr.setFxRate/
     setCapIdr` + `renderCosts()` + `renderCalc()`; bila satu field gagal:
     berhenti, `#cfgMsg` = `Gagal menyimpan <nama field>: <pesan> — field
     lain yang sudah terkirim tetap tersimpan`, dan form dikembalikan ke
     nilai DB terakhir untuk field yang gagal.
   - Mock: PERSIS seperti sekarang.
7. **`addHyp`/`saveHyp`/`delHyp` → async + cabang live:**
   - Live: ubah array `wins`/`kills` di memori DULU (UI responsif), lalu
     SATU `rpcManageGrowthMemory({action:'update', payload:{
     winning_hypotheses:wins, kill_list:kills,
     last_analyzed_at:new Date().toISOString()}}, ...)`. Gagal → kembalikan
     array dari DB terakhir (`window.__MC_LAST_GROWTH__`), `renderHyp()`,
     toast galat. `editHyp` (membuka textarea) TIDAK berubah (murni UI).
   - Mock: PERSIS seperti sekarang (toast `(simulasi, sesi ini saja)`).
8. **`renderHealth()`:** bila live → isi dari `window.__MC_LAST_HEALTH__`
   (dibangun `refreshLiveData()`: latensi REST terakhir + status Realtime +
   baris mock berlabel `(simulasi)`); bila mock → PERSIS seperti sekarang.
9. **`renderCosts()`:** tambah di awal: bila live dan
   `window.__MC_LAST_COST__` ada → pakai angka view (§2.2) untuk
   `#kpiCost`, `#kpiTokens`, `#kpiBudgetVal`, `#kpiBudgetSub`,
   `#kpiBudgetBar`/`#kpiBudgetGhost` (ghost = 0 di live — tidak ada
   "bayangan" saat data nyata), `#kpiRingVal`/`#kpiRingPct`,
   `#kpiBar1Val`; lalu `return` sebelum hitung mock. Bila live tetapi
   data biaya belum termuat → tampilkan `…` + subteks `Memuat dari database…`.
   Jalur mock PERSIS seperti sekarang.
10. **`runSimulation()` / `trigger-run` / `trigger-sim`:** TIDAK DIUBAH —
    sudah dijaga `assertSimulationAllowed` di pintu masuk; di mode live
    mereka melempar/menampilkan toast guard. `trigger-run` (Production Run
    sungguhan) di mode live: toast `Production Run dijadwalkan lewat
    pipeline server — bukan dari halaman ini` + TIDAK memanggil apa pun
    (tidak ada RPC trigger; ini keputusan sadar — jalankan run produksi
    tetap lewat cron/pipeline, bukan tombol Space — bila user menghendaki
    tombol trigger live, itu Perlu Keputusan terpisah).
11. **`seedFeed()`:** tambah satu entri feed SAAT mode live aktif
    (`addFeed('Supabase_Live','DONE',...,'{ "mode": "...", "realtime": "..." }')`
    — tanpa token). Jalur mock PERSIS.
12. **`syncFsHud()`:** `#hudProfile` memakai format §4.5 butir 2
    (`SIMULASI • MOCK` dst.); `#hudBudget` di live memakai angka DB.
13. **Fungsi bantu baru:** `pesanAwam(e)` — memetakan pesan galat teknis ke
    bahasa awam: mengandung `akses ditolak` → `Kamu belum masuk sebagai
    Admin.`; `Failed to fetch`/`NetworkError` → `Tidak bisa mencapai
    database — periksa koneksi internet.`; `JWT expired` →
    `Sesi Admin habis — silakan masuk lagi.`; selain itu kembalikan
    `e.message` apa adanya (dipotong 120 karakter).

### 4.6 `js/qa-suite.js` — ubah (cek baru + penyesuaian 2 cek lama)

Lihat §7 untuk daftar lengkap cek baru (Q52–Q56) beserta assert persisnya.
Penyesuaian cek lama (HANYA 2 cek):

1. **Cek `Modularisasi v14 (sadar kemasan)`** → ganti nama menjadi
   `Modularisasi v16 (sadar kemasan)` dan ubah predikat: 6 script src
   (`assets/js/token-idr.js`, `mock-data.js`, `rpc-client.js`,
   **`supabase-live.js`**, `app.js`, `qa-suite.js`) dan urutan
   `__MC_MODULES__` menjadi
   `['token-idr','mock-data','rpc-client','supabase-live','app','qa-suite']`.
   Rincian `QA_CHECK_DETAIL` menyebut mode + daftar modul seperti sekarang.
2. **Cek `Stub RPC Fase 3`** → ganti nama menjadi
   `Stub RPC: mode mock NONAKTIF & 4 fungsi rpc_* tersedia (live memakai transport nyata)`:
   predikat lama dipertahankan (mocked===true dalam mode mock) DITAMBAH
   `typeof SupabaseLive==='object' && typeof SupabaseLive.callRpc==='function'`.
   Cek ini TIDAK memanggil RPC live (tidak ada efek samping).
3. **Cek `SIMULATION_GUARD` (lama)** dipertahankan persis (menguji
   `setLiveMode(true)` sementara lalu pulih). Cek baru Q54 menguji guard
   dalam keadaan live yang sebenarnya (bukan sementara).
4. **`runUx`:** 26 skenario lama dipertahankan persis (berjalan dalam mode
   MOCK; `runUx` diawali `assertSimulationAllowed` — di mode live ia
   menolak sejak awal dengan toast; itu perilaku yang benar). Tambah 3
   skenario baru (§7.3). Total runUx v16 = **29 skenario**.
5. **`renderQa()` / `qaResults()`:** tidak berubah (tetap sinkron). Cek baru
   Q52–Q56 dirancang sinkron (tidak ada `await` di dalam predikat; Q55
   memeriksa keberadaan fungsi debounce + statistik, bukan menunggu event
   jaringan).

### 4.7 `space.json` — TIDAK BERUBAH

`runtime: static`, `platformVersion: 15`, `slug` tetap. TIDAK ada field
untuk kunci/config — itulah inti pertanyaan §6.

### 4.8 Berkas yang TIDAK disentuh

`js/mock-data.js` (kecuali 3 entri `GLOSSARY` + 1 entri `GLOSS_NODE` di
§4.1 butir 7 — itu perubahan data tampilan, bukan logika),
`js/token-idr.js` (nol perubahan), `supabase/schema.sql` (nol perubahan),
`contracts/`, `agents/`, `graph/`, `output/golden/`, `.env`.

---

## 5. Urutan penerapan (untuk koordinator → artifact.edit)

| Langkah | Berkas | Isi | Pintu keluar |
|---|---|---|---|
| 1 | `js/rpc-client.js` | Guard + transport (§4.4). Mock tetap sinkron. | `node --check` lolos; cek guard lama tetap PASS di mock. |
| 2 | `js/supabase-live.js` (baru) | Adapter + Realtime + Auth (§2.5, §4.3). | `node --check` lolos; `SupabaseLive.isConfigured()===false` (config kosong). |
| 3 | `index.html` | Lencana mode, tombol mode/auth, modal login, config placeholder, urutan script (§4.1). | 6 script src; 0 `onclick`; modal di DOM. |
| 4 | `styles.css` | Gaya mode/auth/menu (§4.2). | `--mc-modular-css: 1` utuh; tanpa scroll horizontal. |
| 5 | `js/app.js` | Cabang live + fungsi baru (§4.5). | `node --check` lolos; jalur mock tidak berubah (diff hanya penambahan cabang). |
| 6 | `js/qa-suite.js` | 5 cek baru + 2 cek disesuaikan + 3 skenario runUx (§7). | Total cek = 56; total skenario runUx = 29. |
| 7 | `js/mock-data.js` | 3 istilah glosarium + 1 `GLOSS_NODE` (§4.1 butir 7). | Glosarium ≥28 istilah. |
| 8 | — | Terbitkan via artifact.edit (koordinator). | Build sukses; MD5 disk == acuan. |
| 9 | — | Verifikasi §8 (QA 56/56 + runUx 29/29 lokal Playwright 1280px & 390px; probe live; ikon 512). | Gerbang §8.3 terpenuhi. |
| 10 | `docs/FASE3_GELOMBANG_3A_STATE.json` | WP-3A-4 → DONE (atau tetap IN_PROGRESS bila §6 BLOCKED — lihat §6.3). | State diperbarui + MD5 baru dicatat. |

**Aturan diff:** pada langkah 5, setiap fungsi mock yang dicabangkan HARUS
menunjukkan di diff bahwa blok mock lama tidak berubah (hanya penambahan
`if (RpcClient.isLiveMode()) {...return;}` di atasnya). Bila satu baris mock
berubah tanpa alasan, kembalikan.

---

## 6. PERTANYAAN KUNCI — injeksi anon key: STATUS: **BLOCKED**

### 6.1 Yang sudah diperiksa (bukti, bukan asumsi)

1. **`space.json`** — dibaca utuh (8 baris): hanya `runtime`, `platformVersion`,
   `entry`, `name`, `slug`, `managedCronJobs`. **Tidak ada** field `env`,
   `config`, `secrets`, atau sejenisnya.
2. **`AGENTS.md` Space** — dibaca utuh: hanya menyatakan build/terbit lewat
   artifact tools dan larangan mengedit `.space-build`/menjalankan build.
   **Tidak ada** mekanisme injeksi nilai ke bundel.
3. **Dokumen konektor `custom.supabase-anon`** (`CONNECTOR.md` + helper
   `bin/supabase-anon.py`) — dibaca utuh: nilai anon key hidup HANYA di
   koneksi vault terdaftar; helper memperolehnya lewat penukaran surrogate
   (`hsurr:`) yang ditukar Muse **pada saat request ke host terdaftar**
   (`kjnjwgteeubcljjcjbiw.supabase.co`). **Surrogate tidak bisa dibaca
   nilainya, tidak bisa ditempel ke berkas, dan hanya berlaku untuk request
   HTTP dari helper — bukan untuk disisipkan ke bundel statis.**
4. **Pola proyek yang sudah terbukti:** kunci Gemini disimpan di
   `localStorage` browser sesudah user mengirimnya lewat kartu aman
   (MEMORY.md) — TIDAK PERNAH dibakar ke bundel. Tidak ada preseden
   "kunci vault → bundel Space" di proyek ini.
5. **Pencarian di skill `documents`/`artifact`:** tidak ditemukan mekanisme
   "env/config untuk Space statis" yang terdokumentasi.
6. **Nilai yang TIDAK PERNAH dicoba/diminta:** nilai anon key tidak pernah
   diminta ke user di chat (dilarang aturan proyek), tidak pernah dibaca
   dari vault (tidak bisa), tidak ada placeholder kunci palsu di spesifikasi
   ini (dilarang tugas).

### 6.2 Kesimpulan

**Tidak ada mekanisme yang TERBUKTI untuk membawa nilai anon key dari vault
konektor ke dalam bundel klien tanpa ada pihak yang melihat/mencetak nilainya.**
Karena itu v16 dirancang agar **tetap bisa diterbitkan dan di-QA dalam keadaan
"siap-live, kunci belum dipasang"** (`anonKey:''` → mode MOCK + toast jujur),
dan aktivasi LIVE menunggu salah satu dari tiga kebutuhan persis di §6.3.

### 6.3 Kebutuhan persis untuk membuka blokade (satu saja cukup)

- **Opsi A — Injeksi build oleh platform (diutamakan).** Platform (artifact
  build) menyediakan/mengonfirmasi mekanisme config statis: sebuah field di
  `space.json` (mis. `config` / `env`) atau langkah build yang menulis nilai
  dari secure vault langsung ke `window.__MC_SUPABASE_CONFIG__.anonKey` saat
  build, TANPA nilai itu pernah tampil di chat, log, diff, atau dibaca agen.
  Yang perlu dijawab koordinator/platform: nama field/langkahnya + bukti
  satu build percobaan (anon key terpasang, 0 kemunculan nilai di log build).
- **Opsi B — Entri manual oleh user di Space (preseden Gemini).** User
  menyetujui UX: kolom isian `Kunci publik Supabase` di modal login Admin
  (disimpan `localStorage` kunci `mc-supabase-anonkey`, seperti kunci Gemini
  di `localStorage`), diisi SEKALI oleh user di halaman Space itu sendiri
  (bukan lewat chat). Yang perlu: keputusan user atas opsi ini + nilai kunci
  yang diketik user sendiri di Space (agen tidak pernah melihatnya).
  Konsekuensi: mode LIVE hanya aktif di browser yang sudah diisi; QA live
  oleh agen tetap tidak bisa jalan tanpa pengisian itu.
- **Opsi C — Penyerahan nilai lewat jalur aman ke artifact.edit.**
  Koordinator memperoleh nilai anon key melalui kanal yang mendaratkannya
  LANGSUNG sebagai input `artifact.edit` (bukan via chat/log/diff agen).
  Saat ini kanal seperti itu **tidak diketahui ada** — bila koordinator
  menemukannya, sebutkan nama kanalnya di laporan dan lanjutkan.
- **Yang BUKAN jawaban:** menempel nilai kunci di chat; menulis kunci ke
  `.env`/repo/dokumen/state; placeholder `PASTE_ANON_KEY_HERE` di bundel;
  meminta user menempel kunci di chat (dilarang aturan proyek).

### 6.4 Dampak blokade pada gerbang WP-3A-4

- **BISA diterbitkan & di-QA tanpa kunci:** seluruh kode v16, 56 cek QA
  (51 lama + 5 baru — Q55 menguji adapter/debounce tanpa jaringan),
  29 skenario runUx (26 lama + 3 baru — semuanya tanpa password/kunci),
  pagar v15, SIMULATION_GUARD.
- **TIDAK BISA dibuktikan tanpa kunci:** sambungan live sungguhan dari
  browser (baca stories/config, login Admin di UI, Realtime, RPC dari UI).
  Pembuktian itu diganti sementara oleh verifikasi server-side §8.1
  (helper konektor — sudah dilakukan, lihat §8.1) + **uji live UI manual
  oleh user/koordinator sesudah kunci terpasang** (langkah §8.2 butir 6).
- **Keputusan yang diminta dari user/koordinator:** pilih Opsi A, B, atau C.
  Sampai diputuskan, WP-3A-4 tetap `IN_PROGRESS` dengan alasan tercatat
  `BLOCKED_ANON_KEY_INJECTION` (bukan gagal — kode selesai, aktivasi
  menunggu keputusan).

---

## 7. Penambahan QA (total 56 cek) + rencana runUx (29 skenario)

### 7.1 Total

- **QA_CHECKS v16 = 56** (51 v15 + 5 baru Q52–Q56). Gerbang: **56/56 PASS**
  di 1280px DAN 390px (harness Playwright atas berkas sumber + probe live).
- **runUx v16 = 29 skenario** (26 v15 + 3 baru S27–S29). Gerbang: **29/29
  TUNTAS** di 1280px DAN 390px.
- Semua cek baru **sinkron** (tanpa `await`, tanpa jaringan, tanpa password,
  tanpa kunci) supaya bisa jalan di panel QA seperti cek lainnya.

### 7.2 Cek QA baru (nama + assert persis)

**Q52 — `v16 — Sakelar mode MOCK/LIVE: lencana #modePill tampil & ?env=mock memaksa mock`**
```js
['v16 — Sakelar mode MOCK/LIVE: lencana #modePill tampil & ?env=mock memaksa mock',()=>{
  const pill=$('modePill'); if(!pill||typeof SupabaseLive==='undefined') return false;
  const urlHasMock=/[?&]env=mock/.test(location.search);
  const mode=SupabaseLive.getMode();
  const txt=$('modePillText')?$('modePillText').textContent:'';
  QA_CHECK_DETAIL='mode='+mode+' • lencana="'+txt+'" • ?env=mock='+(urlHasMock?'ya':'tidak');
  if(urlHasMock) return mode==='mock'&&/MOCK/.test(txt);
  return /MOCK|LIVE/.test(txt)&&!!$('modeBtn')&&!!$('authBtn'); }]
```
Alasan: mengunci perilaku default + jalan keluar darurat `?env=mock`.

**Q53 — `v16 — Modal login Admin: terbuka, berisi email+password, tertutup via Batal/backdrop/Escape`**
```js
['v16 — Modal login Admin: terbuka, berisi email+password, tertutup via Batal/backdrop/Escape',()=>{
  if(typeof openAuthModal!=='function'||typeof closeAuthModal!=='function') return false;
  openAuthModal();
  const open=$('authModal').classList.contains('open')
    && $('authEmail').type==='email' && $('authPass').type==='password'
    && !!document.querySelector('[data-action="auth-submit"]');
  document.querySelector('[data-action="auth-close"]').click();
  const closedBtn=!$('authModal').classList.contains('open');
  openAuthModal(); $('authModal').click(); // klik backdrop (target = overlay)
  const closedBg=!$('authModal').classList.contains('open');
  openAuthModal();
  document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
  const closedEsc=!$('authModal').classList.contains('open');
  QA_CHECK_DETAIL='terbuka berisi email+password='+(open?'ya':'TIDAK')+' • tutup Batal='+(closedBtn?'ya':'TIDAK')+' • tutup backdrop='+(closedBg?'ya':'TIDAK')+' • tutup Escape='+(closedEsc?'ya':'TIDAK');
  return open&&closedBtn&&closedBg&&closedEsc; }]
```
Catatan implementasi: klik backdrop pada `#authModal` harus menutup (handler
`e.target.id==='authModal'` di §4.5 butir 1); `Escape` menutup lewat handler
yang sama dengan modal lain. Predikat TIDAK mengirim kredensial apa pun.

**Q54 — `v16 — SIMULATION_GUARD diperluas: mode live memblokir simulasi & keluar live memulihkan mock`**
```js
['v16 — SIMULATION_GUARD diperluas: mode live memblokir simulasi & keluar live memulihkan mock',()=>{
  if(typeof RpcClient==='undefined'||typeof SupabaseLive==='undefined') return false;
  const before=SupabaseLive.getMode();
  let blocked=false, restored=false;
  try{
    SupabaseLive.setMode('live-anon'); // tanpa jaringan: hanya ubah keadaan
    try{ RpcClient.assertSimulationAllowed('qa-guard-live'); }catch(e){ blocked=/SIMULATION_GUARD/.test(e.message); }
    try{ RpcClient.rpcToggleAutopilot({enabled:true},{simulated:true}); }catch(e){ blocked=blocked&&/SIMULATION_GUARD/.test(e.message); }
  } finally { SupabaseLive.setMode('mock'); }
  restored=SupabaseLive.getMode()==='mock'&&RpcClient.isLiveMode()===false&&RpcClient.isMockMode()===true;
  QA_CHECK_DETAIL='simulasi diblokir saat live-anon='+(blocked?'ya':'TIDAK')+' • kembali mock utuh='+(restored?'ya':'TIDAK')+' • mode awal dipulihkan ke '+SupabaseLive.getMode();
  return blocked&&restored; }]
```
Catatan: `setMode('live-anon')` di sini HANYA mengubah keadaan lokal
(tidak menyambung WS — `connectRealtime` tidak dipanggil oleh `setMode`;
lihat §2.5). Bila implementasi `setMode` menyambung otomatis, ubah cek ini:
ganti `setMode` dengan `RpcClient.setLiveMode(true)` sementara seperti cek
guard lama, dan catat perbedaannya di `QA_CHECK_DETAIL`.

**Q55 — `v16 — Adapter live: 4 RPC terpetakan, tanpa service_role di bundel, debounce Realtime 150ms`**
```js
['v16 — Adapter live: 4 RPC terpetakan, tanpa service_role di bundel, debounce Realtime 150ms',()=>{
  if(typeof SupabaseLive==='undefined'||typeof RpcClient==='undefined') return false;
  const fns=['rpcHumanGateDecision','rpcToggleAutopilot','rpcUpdateSystemConfig','rpcManageGrowthMemory'];
  const rpcOk=fns.every(n=>typeof RpcClient[n]==='function');
  const apiOk=['restGet','callRpc','connectRealtime','queueLiveRefresh','flushLiveRefresh','signIn','signOut','enterLiveMode','exitLiveMode'].every(n=>typeof SupabaseLive[n]==='function');
  const debounceOk=(typeof SupabaseLive.REALTIME_DEBOUNCE_MS==='number'&&SupabaseLive.REALTIME_DEBOUNCE_MS===150)
    || /150/.test(String(SupabaseLive.queueLiveRefresh));
  // Tanpa service_role di bundel: TIDAK bisa dipindai andal dari DOM (kode sumber
  // tidak tersedia sebagai teks di document); larangan ini dibuktikan lewat grep
  // pada berkas sumber sebagai langkah verifikasi §8.2 butir 1
  // (grep -rn "service_role" js/ index.html = 0 di luar komentar larangan).
  const stats=window.__MC_LIVE_STATS__||null;
  QA_CHECK_DETAIL='4 RPC tersedia='+(rpcOk?'ya':'TIDAK')+' • API adapter lengkap='+(apiOk?'ya':'TIDAK')+' • debounce 150ms='+(debounceOk?'ya':'TIDAK')+' • statistik live='+(stats?JSON.stringify(stats):'belum ada event (wajar di mock)');
  return rpcOk&&apiOk&&debounceOk; }]
```
Catatan: pemindaian `service_role` TIDAK bisa dilakukan andal dari DOM
(kode sumber tidak tersedia sebagai teks di `document`); karena itu cek ini
menguji API + debounce, sedangkan **larangan service_role dibuktikan lewat
grep pada berkas sumber** sebagai langkah verifikasi §8.2 butir 4
(`grep -rn "service_role" js/ index.html` harus 0 kemunculan DI LUAR
komentar larangan — bila ada kemunculan di komentar, cantumkan nomor barisnya
di laporan sebagai pengecualian yang disengaja).

**Q56 — `v16 — Kartu biaya live memakai angka DB (bukan MONTH_BUDGET mock) saat mode live`**
```js
['v16 — Kartu biaya live memakai angka DB (bukan MONTH_BUDGET mock) saat mode live',()=>{
  if(typeof SupabaseLive==='undefined') return false;
  const before=SupabaseLive.getMode();
  let ok=false;
  try{
    // Simulasi keadaan live dengan data DB palsu yang DISUNTIKKAN LEWAT STATE (bukan jaringan):
    window.__MC_LAST_COST__={dailyCostIdr:1250, dailyTokens:42000, last30dCostIdr:1250};
    window.__MC_LAST_CONFIG__={id:1, autopilot_enabled:false, max_posts_per_day:2, max_image_gen_per_story:2, active_niche:'auto', min_part_gap_hours:10, usd_to_idr_rate:16200, monthly_budget_cap_idr:150000};
    SupabaseLive.setMode('live-anon');
    renderCosts();
    const k2=$('kpiCost').textContent, k4=$('kpiBudgetVal').textContent;
    const fx=$('cfgFxRate').value, posts=$('cfgPosts').value, gap=$('cfgGap').value;
    ok=/1\.250/.test(k2)&&/1\.250/.test(k4)&&fx==='16200'&&posts==='2'&&gap==='10';
    QA_CHECK_DETAIL='Kartu#2="'+k2+'" Kartu#4="'+k4+'" • form DB: posts='+posts+' gap='+gap+' (mock lama: 3 dan 4 — HARUS BERBEDA di live)';
  } finally {
    window.__MC_LAST_COST__=null; window.__MC_LAST_CONFIG__=null;
    SupabaseLive.setMode('mock'); renderCosts();
    // kembalikan form mock (nilai v15) bila renderCosts mock tidak mengembalikannya:
    if($('cfgPosts')) $('cfgPosts').value='3'; if($('cfgGap')) $('cfgGap').value='4';
  }
  return ok; }]
```
Catatan: cek ini bergantung pada `renderCosts()` membaca
`window.__MC_LAST_COST__` / `window.__MC_LAST_CONFIG__` saat live
(§4.5 butir 9 + §4.5 butir 6) — itu bagian dari spesifikasi, bukan asumsi.
Bila koordinator memilih implementasi render yang berbeda, sesuaikan cek
ini SEBELUM klaim PASS (jangan ubah cek supaya lolos — ubah implementasi
atau cek bersama dengan alasan tertulis).

### 7.3 Rencana runUx v16 (29 skenario: 26 lama + 3 baru)

26 skenario v15 berjalan **dalam mode MOCK** tanpa perubahan (pintu masuk
`runUx` tetap `assertSimulationAllowed`; di mode live ia menolak dengan
toast — perilaku benar, bukan FAIL). Skenario baru (semuanya TANPA password,
TANPA kunci, TANPA jaringan):

- **S27 — `Mode LIVE (baca saja): buka menu mode, pilih LIVE, halaman berkata jujur bila kunci belum dipasang`**
  Langkah: klik `#modeBtn` → menu terbuka, 3 pilihan terlihat → klik
  `LIVE baca saja` → (a) bila config kosong: toast `Mode LIVE belum siap —
  kunci publik belum dipasang` DAN lencana tetap `MOCK` DAN kanban tetap
  menampilkan data mock (tidak kosong mendadak); (b) bila config terpasang:
  lencana menjadi `LIVE — baca saja`, kanban dimuat ulang dari live.
  Lalu klik `#modeBtn` → pilih `MOCK` → lencana kembali `MOCK`.
  Penilaian Mode Pengguna: apakah toast menjelaskan dengan bahasa awam
  (bukan kode galat)? Apakah pengguna paham kenapa LIVE tidak aktif?
- **S28 — `Mode LIVE: tombol simulasi terkunci & Human Gate tidak bisa diklik sembarangan`**
  Langkah: masuk mode `live-anon` (atau simulasi keadaan live-anon bila
  config kosong — lewat `setMode` SEMENTARA di dalam skenario, lalu
  pulihkan): klik `#simBtn` → toast guard tampil, simulasi TIDAK berjalan
  (`simRunning===false`); klik kartu cerita → Inspector terbuka (baca
  boleh); klik `story-approve` → toast `Masuk dulu sebagai Admin…` dan
  modal login terbuka; tutup modal (Batal) → kembali.
  Penilaian: apakah penolakan terasa sebagai perlindungan (jelas alasannya)
  atau sebagai tombol rusak?
- **S29 — `HP 390px: modal login Admin terbuka penuh, mudah ditutup, tanpa scroll horizontal`**
  Langkah (di dalam `#app.sim-mobile` seperti skenario 13): buka modal
  login → modal memakai lebar layar (`rect.width <= innerWidth+2`),
  tombol `Batal`/`Masuk` setinggi ≥44px dan terjangkau jempol, `Escape`
  menutup; `document.documentElement.scrollWidth <= innerWidth+1`.
  Penilaian: apakah field email/password terbaca tanpa zoom? Apakah tombol
  tutup tidak tertutup keyboard/area jempol?
- **Pemulihan sesudah runUx:** `snap` di `runUx` ditambah `mode` awal +
  `__MC_LAST_COST__`/`__MC_LAST_CONFIG__` + sesi (TIDAK menyimpan token);
  di akhir, `SupabaseLive.setMode(snap.mode)` + `renderCosts()` +
  `renderModeBadge()`. Bila skenario S27/S28 mengubah mode, HARUS pulih ke
  mode awal sebelum `runUx` selesai (cek Q54 mengunci pola yang sama).
- **Jalur manual (BUKAN runUx otomatis — butuh password admin):** sesudah
  kunci terpasang, QA menjalankan SATU lintasan manual: login Admin di UI
  (akun `gayuh3@gmail.com`), lihat kanban live, setujui/tolak satu cerita
  UJI (bukan cerita produksi — dibuat dan dibersihkan seperti TEST-3A),
  simpan satu field config lalu kembalikan, keluar Admin. Hasilnya dicatat
  sebagai Laporan Mode Pengguna terpisah (§8.2 butir 6).

### 7.4 Glosarium + Mode Pengguna (kewajiban piagam)

- 3 istilah baru di glosarium (§4.1 butir 7) + istilah `LIVE`/`MOCK`/`Admin`
  yang tampil di lencana HARUS punya penjelasan awam di tempat yang sama
  (tooltip/`title` pada `#modePill`: `MOCK = data contoh di halaman ini saja`
  / `LIVE = data sungguhan dari database`).
- Laporan Mode Pengguna v16 (orang pertama, bahasa awam, tingkat
  Mengganggu/Membingungkan/Sekadar kurang enak + saran konkret) WAJIB
  meliputi: kebingungan MOCK vs LIVE, modal login, penolakan aksi saat
  belum login, dan tampilan kartu biaya live yang kosong (0 baris).

---

## 8. Rencana verifikasi

### 8.1 Verifikasi live yang SUDAH dilakukan Frontend QA (2026-12-05, tanpa artifact)

Perintah + keluaran ringkas (TANPA nilai rahasia apa pun):

| # | Perintah | Keluaran |
|---|---|---|
| 1 | `python3 ~/workspace/custom-connectors/custom.supabase-anon/bin/supabase-anon.py rest-get stories` | `[]` — anon membaca `stories` → 0 baris (RLS bekerja; tabel ADA, bukan 404 PGRST205) |
| 2 | `python3 ~/workspace/custom-connectors/custom.supabase/bin/supabase.py rest-get system_config` | 1 baris: `id=1, autopilot_enabled=false, max_posts_per_day=2, max_image_gen_per_story=2, active_niche='auto', min_part_gap_hours=10, usd_to_idr_rate=16200.0, monthly_budget_cap_idr=150000.0` — seed BENAR |
| 3 | `python3 ~/workspace/custom-connectors/custom.supabase/bin/supabase.py rest-get v_token_cost_summary_idr` | `[]` — view ADA dan terbaca (belum ada run → 0 baris, wajar) |
| 4 | `.../supabase-anon.py rest-get v_token_cost_summary_idr` | `[]` — anon mendapat array kosong (bukan galat) |
| 5 | `python3 tools/get_admin_jwt.py --email gayuh3@gmail.com --out /tmp/jwt-admin-v16.txt` | `Pengguna ditemukan: gayuh3@gmail.com (terkonfirmasi: True)`; JWT ditulis mode 0600 (panjang 787 karakter — hanya panjangnya yang dicatat, bukan nilainya) |
| 6 | GET `/rest/v1/system_config` dengan JWT itu (header `apikey` surrogate anon + `Authorization: Bearer <JWT>`) | `HTTP 200`, 1 baris, `autopilot_enabled: False` — **login Admin TERBUKTI bekerja** |
| 7 | `rm -f /tmp/jwt-admin-v16.txt` + `ls` | `No such file or directory` — berkas JWT **sudah dihapus** |

Kesimpulan §8.1: Supabase live SIAP untuk v16 (baca anon, baca service-role,
view biaya, login Admin). Yang BELUM terbukti (butuh kunci di klien): sambungan
dari browser Space itu sendiri.

### 8.2 Verifikasi sesudah terbit (oleh koordinator + Frontend QA)

1. **Statis (lokal, sebelum klaim apa pun):** `node --check` ke-6 berkas JS;
   `grep -rn "onclick" index.html js/` = 0; `grep -rn "service_role" js/
   index.html` = 0 di luar komentar larangan (cantumkan baris komentar bila
   ada); `grep -rn "GEMINI_API_KEY\|service_role\|eyJ" js/ index.html` = 0
   (JWT tidak boleh ada di bundel); MD5 ke-7 berkas teks + icon dihitung
   ulang dari disk.
2. **QA lokal (Playwright, berkas sumber via HTTP lokal):** `qaResults()`
   **56/56 PASS** di viewport 1280px DAN 390px; `runUx()` **29/29 TUNTAS**
   di kedua lebar; `scrollWidth <= innerWidth` di semua skenario;
   `window.__MC_MODULES__` = 6 modul berurutan; favicon natural 512×512.
3. **Probe live (artifact.inspect / sesi probe audit):** panel QA live
   56/56; runUx live (mode MOCK) 29/29; lencana mode `MOCK` tampil;
   klik `LIVE baca saja` → toast jujur kunci belum dipasang (bila §6 masih
   BLOCKED) ATAU tersambung live (bila §6 sudah terjawab).
4. **Pagar v15:** 8 cek geometri/FS/ikon tetap PASS (cek v15 yang sama);
   0 elemen KPI #4 meluber; 136 pasangan node 0 tabrakan, celah ≥16px.
5. **Regresi emas:** `output/golden/` tidak berubah (bandingkan MD5 gabungan
   dengan `PRE_FASE3_STATE.json` baseline `afdc4215c56f6d63d0659e0d28d82ada`).
6. **Uji live UI manual (hanya bila §6 terjawab):** login Admin di UI →
   kanban live → satu keputusan Human Gate pada cerita UJI → simpan satu
   field config lalu kembalikan → Realtime: ubah satu baris dari luar
   (helper) dan amati kanban berubah ≤1 dtk (debounce 150ms + latensi) →
   keluar Admin → lencana kembali MOCK. Baris uji dibersihkan seperti
   TEST-3A. Hasil dicatat di Laporan Mode Pengguna v16.

### 8.3 Gerbang penutup WP-3A-4 (harus SEMUA terpenuhi)

- [ ] v16 terbit (build sukses, MD5 disk == acuan).
- [ ] QA_CHECKS **56/56 PASS** di live (1280px & 390px).
- [ ] runUx **29/29 TUNTAS** di live (1280px & 390px).
- [ ] SIMULATION_GUARD mengunci simulasi saat mode live (Q54 + uji manual).
- [ ] 0 rahasia server di bundel klien (grep §8.2 butir 1).
- [ ] `assets/icon.webp` 512×512 utuh (natural terukur).
- [ ] `autopilot_enabled` tetap `false` (baca live sesudah semua uji).
- [ ] §6 diputuskan (Opsi A/B/C) ATAU WP-3A-4 ditutup sebagai
      "kode selesai, aktivasi LIVE menunggu keputusan kunci" dengan alasan
      tercatat (keputusan koordinator utama — bukan Frontend QA sendiri).

---

## 9. Hal yang sengaja TIDAK ada di v16 (batas cakupan)

### 9.1 Tidak dibangun

- Tombol trigger Production Run live (tidak ada RPC-nya; run produksi tetap
  lewat cron/pipeline — Perlu Keputusan terpisah bila diinginkan).
- Upload gambar ke bucket `carousel-slides` dari Space (bukan wewenang
  Frontend QA; Renderer & Archivist).
- Publikasi ke IG/Threads/TikTok dari Space (3C — dilarang).
- Pemakaian kunci Gemini di Space (3B — dilarang; panel `#modelSchema`
  tetap informatif seperti v15).
- Pustaka `supabase-js` CDN (dilarang pagar nol-framework).
- Perubahan `supabase/schema.sql` (nol perubahan — tidak ada RPC baru untuk
  log QA; tidak ada kolom baru).

### 9.2 Pertanyaan terbuka (untuk koordinator / user — bukan dikerjakan diam-diam)

1. **Injeksi anon key (§6):** pilih Opsi A, B, atau C.
2. **Pencatatan QA ke `agent_run_logs`:** piagam Frontend QA mewajibkan
   pencatatan `started`/`completed`/`failed` ke `agent_run_logs`, tetapi
   tidak ada RPC untuk itu dan tulis langsung ditolak RLS. Opsi: (a) RPC
   baru `rpc_log_agent_run` (perlu perubahan skema + keputusan user);
   (b) pencatatan tetap di `addFeed`/panel QA saja. **v16 memilih (b)
   sementara** — jangan klaim pencatatan DB sudah terjadi.
3. **Nilai form mock vs seed DB** (`max_posts_per_day` 3 vs 2,
   `min_part_gap_hours` 4 vs 10): v16 menampilkan nilai DB saat live
   (sudah dikunci Q56). Bila user ingin seed diubah ke nilai mock, itu
   keputusan data — bukan Frontend QA.
4. **Sesi Admin di `localStorage`:** v16 memakai pola yang sama dengan kunci
   Gemini (MEMORY.md). Bila user menghendaki sesi hanya di memori (hilang
   saat tab ditutup — lebih aman, kurang nyaman), itu keputusan user;
   implementasi saat ini memakai `localStorage` + refresh token.

---

## 10. Lampiran — peta cepat (untuk koordinator)

- Piagam: `~/workspace/wa-content-factory/agents/frontend-qa-uiux.md`
  (Tugas 1 protokol uji, Tugas 5 Mode Pengguna, Batas Wewenang).
- State: `~/workspace/wa-content-factory/docs/FASE3_GELOMBANG_3A_STATE.json`
  (WP-3A-4 IN_PROGRESS; gerbang: v16 terbit, ≥53 cek, guard, 0 rahasia, ikon).
- Skema: `~/workspace/wa-content-factory/supabase/schema.sql`
  (RPC baris 494–746, view baris 750–822, Realtime baris 825–854).
- Helper verifikasi: `~/workspace/custom-connectors/custom.supabase/bin/supabase.py`,
  `~/workspace/custom-connectors/custom.supabase-anon/bin/supabase-anon.py`,
  `~/workspace/wa-content-factory/tools/get_admin_jwt.py`,
  `~/workspace/wa-content-factory/tools/test_supabase_security.py`
  (33/33 PASS pada WP-3A-2 — tidak perlu diulang kecuali sesudah perubahan skema).
- Log perubahan frontend (format piagam Tugas 4) untuk ronde ini:
  `UBAH FRONTEND | 2026-12-05 | pemicu: mandat WP-3A-4 (spesifikasi v16, belum diterapkan) | diubah: spesifikasi dual-mode MOCK+LIVE Supabase (6 berkas, 5 cek QA baru, 3 skenario runUx baru) | uji regresi: BELUM — menunggu penerapan + penerbitan oleh koordinator`
