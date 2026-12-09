# FASE 2 — Checklist Kredensial Terpadu (Satu Kali Serah Terima)

Serahkan semua item di bawah ini **sekaligus** lewat jalur aman (jangan kirim nilai asli lewat chat biasa bila ada jalur vault/kredensial). Setelah lengkap, Fase 3 (auto-provisioning & integrasi live) dijalankan: migrasi `supabase/schema.sql`, pembuatan bucket `carousel-slides`, penyambungan Gemini/Nano Banana Pro, Google Drive, Telegram, kanal publikasi Instagram + Threads + TikTok, deploy Renderer, Mission Control mode Live (Supabase Realtime), dan 1x end-to-end live test.

## 1. Supabase (database + storage + realtime)
- [ ] `SUPABASE_URL` — URL proyek Supabase
- [ ] `SUPABASE_SERVICE_ROLE_KEY` — hanya untuk backend, TIDAK PERNAH di frontend
- [ ] `SUPABASE_ANON_KEY` — untuk baca frontend fase live (keputusan B-12: Mission Control membaca lewat Supabase Auth peran `authenticated` dengan policy SELECT-only; anon key sendiri tidak memberi akses tanpa login admin). Buat juga satu akun admin di Supabase Auth untuk login Mission Control.
- [ ] Akun Supabase sudah dibuat (daftar di supabase.com, buat project baru, region terdekat: Singapore)

## 2. Gemini API (Research, Writer, QC, Visual Evidence / Nano Banana Pro)
- [ ] `GEMINI_API_KEY` — dari Google AI Studio (aistudio.google.com → Get API Key)

## 3. Google Drive (arsip permanen + laporan mingguan)
- [ ] OAuth Google: `GOOGLE_DRIVE_CLIENT_ID`, `GOOGLE_DRIVE_CLIENT_SECRET`, `GOOGLE_DRIVE_REFRESH_TOKEN`
- [ ] `GOOGLE_DRIVE_ROOT_FOLDER_ID` — folder induk untuk `/Content_Factory/` (buat folder kosong di Drive, salin ID dari URL-nya)
- Panduan singkat: Google Cloud Console → buat project → aktifkan Google Drive API → OAuth consent screen → buat OAuth Client (Desktop/Web) → tukarkan authorization code menjadi refresh token (dibantu saat Fase 3 bila perlu).

## 4. Telegram (approval 1-klik + peringatan anomaly pause)
- [ ] `TELEGRAM_BOT_TOKEN` — chat @BotFather → /newbot
- [ ] `TELEGRAM_CHAT_ID` — kirim pesan ke bot, lalu ambil chat id dari getUpdates (dibantu saat Fase 3)

## 5. Instagram (Meta Graph API)
- [ ] `IG_ACCESS_TOKEN` (long-lived), `IG_USER_ID`, `IG_APP_ID`, `IG_APP_SECRET`
- [ ] Syarat: akun IG Professional (Creator/Business) terhubung ke Facebook Page; app di developers.facebook.com dengan izin instagram_content_publish
- Catatan jalur (2026-12-03, keputusan user: akun **Creator**, tanpa membuat Facebook Page): Meta menyediakan jalur tanpa Page — **Instagram API with Instagram Login** (host graph.instagram.com, izin `instagram_business_content_publish`) untuk app yang menawarkannya, dan **Unified Login** untuk app baru yang tidak lagi menawarkan Instagram Login (token system-user dari portofolio bisnis Meta, tidak kedaluwarsa, izin `instagram_basic` + `instagram_content_publish`). App "Cerita Centang Biru" dibuat 2026-12-03 dan halaman "API setup with Instagram login" TIDAK muncul di dashboardnya — indikasi kuat app ini hanya menawarkan Unified Login; jalur itulah yang dipakai Fase 3. Konfigurasi Unified-nya SUDAH dibuat user 2026-12-03 (Login variation General, SUAT, tidak kedaluwarsa, aset Instagram required, 6 izin termasuk `instagram_content_publish`) — **ID konfigurasi itu dicatat user dan diserahkan bersama item IG di atas** karena dipakai alur OAuth Unified di Fase 3. Item kredensial di atas tidak berubah (token + user id + app id + app secret tetap diserahkan), yang berubah hanya jalur login/token-nya. Syarat Page pada baris di atas berlaku hanya bila kelak pindah ke jalur Facebook Login.

## 6. TikTok Content Posting API
- [ ] `TIKTOK_CLIENT_KEY`, `TIKTOK_CLIENT_SECRET`, `TIKTOK_ACCESS_TOKEN`, `TIKTOK_REFRESH_TOKEN`, `TIKTOK_OPEN_ID`
- [ ] Syarat: app di developers.tiktok.com, scope video.publish / video.upload; akun melewati audit Direct Post bila ingin posting publik langsung (selama belum diaudit, posting masuk sebagai draft/private — ini batasan TikTok, bukan sistem)

## 7. Threads (Threads API — app Meta yang sama dengan Instagram)
- [ ] `THREADS_ACCESS_TOKEN` (long-lived), `THREADS_USER_ID`
- [ ] Syarat: profil Threads **publik** tertaut ke akun IG @ceritacentangbiru; TIDAK perlu Facebook Page. Pakai app Meta yang sama dengan Bagian 5 — tambahkan use case Threads API di app itu dengan izin `threads_basic` + `threads_content_publish`. Token Threads terpisah dari token IG walau app-nya sama; `IG_APP_ID`/`IG_APP_SECRET` tidak diserahkan dua kali.

## 8. Renderer & Admin
- [ ] `RENDERER_API_KEY` — buat string acak panjang (header X-API-Key microservice renderer)
- `RENDERER_BASE_URL` — **bukan item serah terima**: variabel ini ada di `.env.example` dan diisi saat deploy Fase 3 dari alamat renderer yang ter-deploy (dicatat di sini agar hubungan `.env.example` ↔ checklist lengkap dua arah)
- [ ] `ADMIN_PIN` — PIN login admin Mission Control (ganti dari default simulasi)

## Catatan keamanan
- Semua nilai di atas masuk ke `.env` backend / secret manager, tidak pernah ke kode frontend Space.
- Tidak ada publikasi ke akun sosmed publik sebelum Fase 4 kalibrasi 7 hari selesai dan ada persetujuan akhir user.
