-- ============================================================================
-- WA Content Factory — Supabase Schema (Fase 1 + Pembaruan Pra-Fase-3 WP-1
-- + WP-IDR-1: akuntansi biaya Rupiah — token per run di agent_run_logs,
-- kurs & plafon anggaran IDR di system_config, view v_token_cost_summary_idr)
-- PostgreSQL (Supabase): 7 tabel + index + seed + RLS + Realtime + RPC.
-- (Tabel ke-6 agent_messages ditambahkan oleh eksekusi audit Fase 1;
--  tabel ke-7 `series` + RPC Human Gate/config/growth-memory + view
--  registri kesalahan ditambahkan oleh WP-1 Mandat Pra-Fase-3,
--  2026-12-05 — lihat docs/PRE_FASE3_STATE.json.)
--
-- IDEMPOTEN: berkas ini aman dijalankan ulang. Definisi tabel memakai
-- IF NOT EXISTS, kolom baru ditambahkan lewat ADD COLUMN IF NOT EXISTS,
-- constraint dipasang ulang lewat DROP CONSTRAINT IF EXISTS + ADD,
-- policy lewat DROP POLICY IF EXISTS + buat ulang, fungsi lewat
-- CREATE OR REPLACE, dan penambahan tabel ke publikasi Realtime
-- dijaga blok DO (tidak error bila sudah terdaftar).
--
-- KEAMANAN:
--   * RLS diaktifkan pada KETUJUH tabel.
--   * Backend/agen memakai SUPABASE_SERVICE_ROLE_KEY (service_role
--     melewati RLS). Key ini TIDAK PERNAH ada di frontend.
--   * Frontend fase live membaca lewat peran `authenticated` (Supabase
--     Auth, admin) dengan policy SELECT-ONLY (keputusan B-12, diperluas
--     WP-1 ke publish_logs, agent_messages, dan series). Mutasi dari
--     dashboard HANYA lewat 4 fungsi RPC SECURITY DEFINER di bagian
--     akhir berkas ini (rpc_*), yang memvalidasi peran masuk.
--     Peran anon tidak mendapat policy apa pun.
-- ============================================================================

-- gen_random_uuid() untuk primary key UUID
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- 0. Fungsi pemicu updated_at (dipakai pemicu di bagian akhir berkas)
--    Setiap UPDATE pada tabel berkala updated_at menyegarkan kolom itu
--    ke waktu sekarang secara otomatis.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- ----------------------------------------------------------------------------
-- 1. System Config (Circuit Breaker) — baris tunggal id = 1
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS system_config (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  autopilot_enabled BOOLEAN DEFAULT FALSE,
  -- B-05: cap publikasi dihitung per cerita UNIK (DISTINCT story_uuid
  -- di publish_logs) per hari WIB — bukan per baris publish_logs.
  max_posts_per_day INTEGER DEFAULT 2,
  max_image_gen_per_story INTEGER DEFAULT 2,
  -- D-08: 'auto' = niche dipilih Research Brief per cerita mengikuti
  -- komposisi portofolio; nilai niche eksplisit = override manual.
  active_niche TEXT DEFAULT 'auto'
    CHECK (active_niche IN ('auto', 'mistis_pov', 'drama_detektif')),
  min_part_gap_hours INTEGER DEFAULT 10,
  pause_reason TEXT,
  -- WP-IDR-1: kurs konversi USD->IDR untuk akuntansi biaya model
  -- (rentang wajar dijaga constraint; diperbarui lewat RPC config).
  usd_to_idr_rate NUMERIC(10,2) NOT NULL DEFAULT 16200.00
    CHECK (usd_to_idr_rate >= 10000 AND usd_to_idr_rate <= 30000),
  -- WP-IDR-1: plafon anggaran bulanan dalam Rupiah.
  monthly_budget_cap_idr NUMERIC(14,2) NOT NULL DEFAULT 150000.00
    CHECK (monthly_budget_cap_idr >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 2. Growth Memory (Otak Closed-Loop) — baris tunggal id = 1
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS growth_memory (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  portfolio_ratio JSONB DEFAULT '{"explore": 70, "exploit": 20, "wildcard": 10}'::jsonb,
  -- D-10: jam tayang mistis_pov digeser dekat jam cerita (23:10/23:55 WIB);
  -- Growth Analyst boleh menggeser lagi hanya dengan bukti >= 5 postingan.
  optimal_posting_hours JSONB DEFAULT '{"mistis_pov": ["23:10", "23:55"], "drama_detektif": ["12:15", "19:00"]}'::jsonb,
  winning_hypotheses JSONB DEFAULT '[]'::jsonb,
  kill_list JSONB DEFAULT '[]'::jsonb,
  last_analyzed_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 3. Series (BARU, WP-1) — seri cerita berkelanjutan lintas Part.
--    fact_book_json      : buku fakta resmi seri (tokoh, tempat, aturan
--                          dunia) — artefak Arsitek Cerita.
--    canonical_avatars_json : foto/acuan tokoh kanonis seri yang dibuat
--                          sekali dan dipakai ulang di semua Part.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS series (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  series_code TEXT UNIQUE NOT NULL,
  niche TEXT NOT NULL CHECK (niche IN ('mistis_pov', 'drama_detektif')),
  title TEXT NOT NULL,
  fact_book_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  canonical_avatars_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 4. Stories (Antrean Produksi + Log Topik + DLQ)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS stories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  story_code TEXT NOT NULL,
  part_number INTEGER NOT NULL DEFAULT 1,
  niche TEXT NOT NULL CHECK (niche IN ('mistis_pov', 'drama_detektif')),
  category TEXT NOT NULL DEFAULT 'explore'
    CHECK (category IN ('explore', 'exploit', 'wildcard')),
  topic_summary TEXT NOT NULL,
  hypothesis_tested TEXT,
  brief_json JSONB,
  script_json JSONB,
  qc_score INTEGER,
  -- WP-1: qc_notes dikunci menjadi 4 kunci standar opsional —
  -- text_qc & hook_qc (Quality Gate), image_qc (gerbang gambar),
  -- visual_qc (Visual QC). Masing-masing gerbang hanya menulis
  -- kuncinya sendiri (merge di level kunci, tidak saling menimpa).
  -- Kunci lain apa pun DITOLAK constraint di bawah ini.
  qc_notes JSONB,
  CONSTRAINT stories_qc_notes_keys_check CHECK (
    qc_notes IS NULL
    OR qc_notes - 'text_qc' - 'hook_qc' - 'image_qc' - 'visual_qc' = '{}'::jsonb
  ),
  retry_count INTEGER DEFAULT 0,
  public_image_urls JSONB DEFAULT '[]'::jsonb,
  gdrive_folder_url TEXT,
  -- D-07: caption_sosmed & first_comment adalah SUMBER KEBENARAN untuk
  -- publikasi (disalin dari script_json saat cerita APPROVED); Social
  -- Officer membaca dari kolom ini, bukan dari script_json.
  caption_sosmed TEXT,
  first_comment TEXT,
  -- B-07/D-05: enum status kanonis (15 nilai) — sama persis dengan
  -- dokumen Orchestrator & agents.json. 'render_failed' adalah status
  -- cerita; 'RENDER_FAILED' hanya kode respons API renderer.
  status TEXT NOT NULL DEFAULT 'briefed' CHECK (status IN (
    'briefed', 'writing', 'qc', 'revision', 'visual', 'rendering',
    'rendered', 'visual_qc', 'approved', 'pending_human', 'scheduled',
    'publishing', 'published', 'render_failed', 'failed_dlq'
  )),
  error_log TEXT,
  -- WP-1: keterkaitan cerita ke seri (NULL = cerita lepas). Bila seri
  -- dihapus, cerita tidak ikut terhapus — keterkaitannya dikosongkan.
  series_id UUID REFERENCES series(id) ON DELETE SET NULL,
  -- WP-1: daftar aset slide per rasio turunan: {"9_16": [...], "4_5": [...]}
  slide_assets JSONB NOT NULL DEFAULT '{"9_16": [], "4_5": []}'::jsonb,
  -- WP-1: profil model aktif saat cerita diproduksi (mekanisme profil
  -- konfigurasi SIMULASI vs PRODUKSI, keputusan user 2026-12-03).
  model_profile TEXT NOT NULL DEFAULT 'SIMULASI'
    CHECK (model_profile IN ('SIMULASI', 'PRODUKSI')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(story_code, part_number)
);

-- ----------------------------------------------------------------------------
-- 5. Publish Logs (Tracking Upload & Metrik H+1 / H+3)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS publish_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  story_uuid UUID REFERENCES stories(id) ON DELETE CASCADE,
  -- WP-1: 'threads' ditambahkan (keputusan user 2026-12-03: kanal
  -- publikasi diperluas menjadi Instagram + Threads + TikTok).
  platform TEXT NOT NULL,
  CONSTRAINT publish_logs_platform_check
    CHECK (platform IN ('instagram', 'threads', 'tiktok')),
  post_id TEXT,
  permalink TEXT,
  published_at TIMESTAMPTZ DEFAULT NOW(),
  metrics_24h JSONB,
  metrics_72h JSONB,
  is_analyzed_24h BOOLEAN DEFAULT FALSE,
  is_analyzed_72h BOOLEAN DEFAULT FALSE,
  -- WP-1: anti-zombie-lock — klaim publikasi yang macet (proses mati
  -- di tengah jalan) bisa dikenali dari publish_status='claimed' yang
  -- claimed_at-nya sudah tua, lalu aman dicoba ulang bila statusnya
  -- 'failed_retryable'; 'failed_permanent' tidak boleh dicoba lagi.
  publish_status TEXT NOT NULL DEFAULT 'claimed'
    CHECK (publish_status IN (
      'claimed', 'published', 'failed_retryable', 'failed_permanent'
    )),
  claimed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- WP-1: penanda kepatuhan AIGC (konten buatan AI) per unggahan —
  -- dipakai untuk label/disclosure AI di platform yang mewajibkannya.
  is_aigc BOOLEAN NOT NULL DEFAULT FALSE,
  error_message TEXT,
  -- B-11: idempotensi publikasi — satu cerita hanya boleh punya SATU
  -- baris per platform; posting ganda tertolak di level database.
  -- Baris dibuat SEBELUM panggilan API (klaim, bersamaan dengan status
  -- stories='publishing'), lalu post_id/permalink diisi sesudah sukses.
  UNIQUE (story_uuid, platform)
);

-- ----------------------------------------------------------------------------
-- 6. Agent Run Logs (Live Feed Mission Control Space)
--    step_status: 'started' | 'completed' | 'retrying' | 'failed'
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS agent_run_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  story_uuid UUID REFERENCES stories(id) ON DELETE SET NULL,
  story_code TEXT,
  agent_name TEXT NOT NULL,
  step_status TEXT NOT NULL CHECK (step_status IN (
    'started', 'completed', 'retrying', 'failed'
  )), -- 'started' | 'completed' | 'retrying' | 'failed'
  attempt_number INTEGER DEFAULT 1,
  input_summary TEXT,
  output_summary TEXT,
  duration_ms INTEGER,
  -- WP-IDR-1: akuntansi token & biaya Rupiah per run (menggantikan
  -- kolom estimasi USD lama). model_id = identitas model yang dipakai
  -- run ini; biaya dicatat langsung dalam IDR.
  model_id TEXT,
  input_tokens INTEGER NOT NULL DEFAULT 0 CHECK (input_tokens >= 0),
  output_tokens INTEGER NOT NULL DEFAULT 0 CHECK (output_tokens >= 0),
  cost_estimate_idr NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (cost_estimate_idr >= 0),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 7. Agent Messages (Protokol Komunikasi Antar-Agen)
--    Amplop standar sesuai docs/SISTEM_KOMUNIKASI_AGEN.md. Fase 1-2 pesan
--    hidup di docs/research/KOMUNIKASI_LOG.md; tabel ini menjadi rumah
--    live-nya di Fase 3. Status pesan: open -> accepted | rejected |
--    forwarded -> decided. Prioritas: normal | tinggi.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS agent_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  msg_ref TEXT NOT NULL UNIQUE, -- 'MSG-YYYYMMDD-NNN' (sama dengan log md)
  ref_id TEXT,                  -- story_code / temuan / pesan induk
  from_agent TEXT NOT NULL,
  to_agent TEXT,                -- NULL + is_broadcast = siaran ke semua agen
  is_broadcast BOOLEAN NOT NULL DEFAULT FALSE,
  msg_type TEXT NOT NULL CHECK (msg_type IN (
    'PROPOSAL', 'PROBLEM_REPORT', 'SOLUTION_OFFER', 'RECOMMENDATION',
    'HELP_REQUEST', 'LEARNING_SHARE', 'DECISION_NEEDED'
  )),
  topic TEXT NOT NULL,          -- mis. 'visual:*', 'qc:*', 'kontrak:*'
  priority TEXT NOT NULL DEFAULT 'normal'
    CHECK (priority IN ('normal', 'tinggi')),
  body TEXT NOT NULL,
  evidence TEXT,
  requested_action TEXT,
  respond_by TEXT,              -- mis. 'siklus kerja penerima berikutnya'
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN (
    'open', 'accepted', 'rejected', 'forwarded', 'decided'
  )),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  responded_at TIMESTAMPTZ
);

-- ----------------------------------------------------------------------------
-- Kolom & constraint tambahan untuk database yang SUDAH terlanjur dibuat
-- dari versi skema lama (pada database baru bagian ini tidak mengubah
-- apa pun, karena kolom/constraint-nya sudah ada dari definisi di atas).
-- ----------------------------------------------------------------------------
ALTER TABLE stories
  ADD COLUMN IF NOT EXISTS series_id UUID REFERENCES series(id) ON DELETE SET NULL;
ALTER TABLE stories
  ADD COLUMN IF NOT EXISTS slide_assets JSONB NOT NULL
    DEFAULT '{"9_16": [], "4_5": []}'::jsonb;
ALTER TABLE stories
  ADD COLUMN IF NOT EXISTS model_profile TEXT NOT NULL DEFAULT 'SIMULASI';
ALTER TABLE publish_logs
  ADD COLUMN IF NOT EXISTS publish_status TEXT NOT NULL DEFAULT 'claimed';
ALTER TABLE publish_logs
  ADD COLUMN IF NOT EXISTS claimed_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE publish_logs
  ADD COLUMN IF NOT EXISTS is_aigc BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE publish_logs
  ADD COLUMN IF NOT EXISTS error_message TEXT;
-- WP-IDR-1: kolom akuntansi Rupiah untuk database lama (pada database
-- baru kolom-kolom ini sudah ada dari definisi tabel di atas).
ALTER TABLE system_config
  ADD COLUMN IF NOT EXISTS usd_to_idr_rate NUMERIC(10,2) NOT NULL
    DEFAULT 16200.00
    CHECK (usd_to_idr_rate >= 10000 AND usd_to_idr_rate <= 30000);
ALTER TABLE system_config
  ADD COLUMN IF NOT EXISTS monthly_budget_cap_idr NUMERIC(14,2) NOT NULL
    DEFAULT 150000.00 CHECK (monthly_budget_cap_idr >= 0);
ALTER TABLE agent_run_logs
  ADD COLUMN IF NOT EXISTS model_id TEXT;
ALTER TABLE agent_run_logs
  ADD COLUMN IF NOT EXISTS input_tokens INTEGER NOT NULL DEFAULT 0
    CHECK (input_tokens >= 0);
ALTER TABLE agent_run_logs
  ADD COLUMN IF NOT EXISTS output_tokens INTEGER NOT NULL DEFAULT 0
    CHECK (output_tokens >= 0);
ALTER TABLE agent_run_logs
  ADD COLUMN IF NOT EXISTS cost_estimate_idr NUMERIC(14,2) NOT NULL
    DEFAULT 0 CHECK (cost_estimate_idr >= 0);

-- updated_at untuk keempat tabel target pemicu (butir WP-1 #6): pada
-- skema ini keempatnya sudah punya kolom itu; baris di bawah hanya
-- berjaga-jaga untuk database lama yang belum punya.
ALTER TABLE system_config
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE growth_memory
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE stories
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE series
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- Constraint dipasang (ulang) secara eksplisit agar database lama ikut
-- mendapatkannya dan menjalankan ulang berkas ini tetap aman.
ALTER TABLE stories DROP CONSTRAINT IF EXISTS stories_qc_notes_keys_check;
ALTER TABLE stories ADD CONSTRAINT stories_qc_notes_keys_check CHECK (
  qc_notes IS NULL
  OR qc_notes - 'text_qc' - 'hook_qc' - 'image_qc' - 'visual_qc' = '{}'::jsonb
);
ALTER TABLE publish_logs DROP CONSTRAINT IF EXISTS publish_logs_platform_check;
ALTER TABLE publish_logs ADD CONSTRAINT publish_logs_platform_check
  CHECK (platform IN ('instagram', 'threads', 'tiktok'));
ALTER TABLE publish_logs DROP CONSTRAINT IF EXISTS publish_logs_publish_status_check;
ALTER TABLE publish_logs ADD CONSTRAINT publish_logs_publish_status_check
  CHECK (publish_status IN (
    'claimed', 'published', 'failed_retryable', 'failed_permanent'
  ));
ALTER TABLE stories DROP CONSTRAINT IF EXISTS stories_model_profile_check;
ALTER TABLE stories ADD CONSTRAINT stories_model_profile_check
  CHECK (model_profile IN ('SIMULASI', 'PRODUKSI'));

-- ----------------------------------------------------------------------------
-- Index
-- ----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_stories_status ON stories(status);
CREATE INDEX IF NOT EXISTS idx_stories_created ON stories(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_stories_series ON stories(series_id);
CREATE INDEX IF NOT EXISTS idx_publish_logs_platform ON publish_logs(platform, published_at DESC);
CREATE INDEX IF NOT EXISTS idx_publish_logs_claimed ON publish_logs(publish_status, claimed_at);
CREATE INDEX IF NOT EXISTS idx_agent_run_logs_created ON agent_run_logs(created_at DESC);
-- WP-IDR-1: mendukung agregasi view v_token_cost_summary_idr per agen+model.
CREATE INDEX IF NOT EXISTS idx_agent_run_logs_agent_model ON agent_run_logs(agent_name, model_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_agent_messages_open ON agent_messages(status, created_at)
  WHERE status = 'open';
CREATE INDEX IF NOT EXISTS idx_agent_messages_to ON agent_messages(to_agent, created_at DESC);

-- ----------------------------------------------------------------------------
-- Seed (baris tunggal id = 1 untuk tabel konfigurasi & memori)
-- ----------------------------------------------------------------------------
INSERT INTO system_config (id, usd_to_idr_rate, monthly_budget_cap_idr)
  VALUES (1, 16200.00, 150000.00) ON CONFLICT (id) DO NOTHING;
INSERT INTO growth_memory (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- Aturan pembersihan bucket Storage 'carousel-slides' (WP-1 #7)
--
-- KEBIJAKAN (mengikat, menggantikan aturan lama "file > 7 hari dihapus"):
--   Aset slide sebuah cerita HANYA BOLEH dihapus dari bucket bila cerita
--   itu berstatus 'published' DAN terakhir berubah lebih dari 7 hari
--   yang lalu (updated_at < NOW() - INTERVAL '7 days').
--   Aset cerita berstatus 'pending_human' atau 'scheduled' DILARANG
--   dihapus dengan alasan apa pun — cerita itu belum tayang dan masih
--   membutuhkan asetnya. Hal yang sama berlaku untuk semua status
--   selain 'published'.
--   Arsip permanen tetap ada di Google Drive; bucket hanya tempat
--   aset tayang sementara.
--
-- Fungsi di bawah ini adalah wujud SQL kebijakan itu: pekerjaan
-- pembersihan (Renderer & Archivist) WAJIB mengambil daftar cerita
-- yang boleh dibersihkan dari fungsi ini, bukan dari tebakan umurnya
-- sendiri. (Policy pada tabel internal storage.objects tidak ditulis
-- di berkas ini karena bucket dibuat lewat Storage API/Dashboard —
-- lihat blok STORAGE di akhir berkas.)
-- ----------------------------------------------------------------------------
-- ----------------------------------------------------------------------------
-- 8. Run Requests (BARU, v16.2) — antrean pemicu manual "Jalankan Cerita Sekarang"
--    dari Mission Control ke pekerja backend DAG Python / GitHub Actions.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS run_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  story_code TEXT,
  niche_override TEXT NOT NULL DEFAULT 'auto'
    CHECK (niche_override IN ('auto', 'mistis_pov', 'drama_detektif')),
  requested_by TEXT,
  note TEXT,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'claimed', 'running', 'completed', 'failed', 'cancelled')),
  worker_id TEXT,
  claimed_at TIMESTAMPTZ,
  finished_at TIMESTAMPTZ,
  result_story_uuid UUID REFERENCES stories(id) ON DELETE SET NULL,
  result_summary JSONB,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_run_requests_status_created
  ON run_requests (status, created_at ASC);

CREATE OR REPLACE FUNCTION fn_carousel_cleanup_candidates()
RETURNS SETOF stories
LANGUAGE sql
STABLE
AS $$
  SELECT *
  FROM stories
  WHERE status = 'published'
    AND updated_at < NOW() - INTERVAL '7 days';
$$;

-- ----------------------------------------------------------------------------
-- Row Level Security — aktif untuk ketujuh tabel.
-- Backend memakai service_role key yang melewati RLS (tulis penuh).
-- B-12 + WP-1: frontend fase live (Mission Control) membaca lewat
-- Supabase Auth peran `authenticated` dengan policy SELECT-ONLY di
-- bawah ini — kini mencakup publish_logs, agent_messages, dan series
-- juga, agar Mission Control bisa membaca tanpa service_role.
-- TIDAK ADA policy tulis untuk authenticated/anon — semua mutasi
-- dashboard lewat fungsi RPC SECURITY DEFINER di bawah.
-- ----------------------------------------------------------------------------
ALTER TABLE system_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE growth_memory ENABLE ROW LEVEL SECURITY;
ALTER TABLE stories ENABLE ROW LEVEL SECURITY;
ALTER TABLE publish_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE agent_run_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE agent_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE series ENABLE ROW LEVEL SECURITY;
ALTER TABLE run_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "mission_control_read_stories" ON stories;
CREATE POLICY "mission_control_read_stories"
  ON stories FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "mission_control_read_system_config" ON system_config;
CREATE POLICY "mission_control_read_system_config"
  ON system_config FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "mission_control_read_growth_memory" ON growth_memory;
CREATE POLICY "mission_control_read_growth_memory"
  ON growth_memory FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "mission_control_read_agent_run_logs" ON agent_run_logs;
CREATE POLICY "mission_control_read_agent_run_logs"
  ON agent_run_logs FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "mission_control_read_publish_logs" ON publish_logs;
CREATE POLICY "mission_control_read_publish_logs"
  ON publish_logs FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "mission_control_read_agent_messages" ON agent_messages;
CREATE POLICY "mission_control_read_agent_messages"
  ON agent_messages FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "mission_control_read_series" ON series;
CREATE POLICY "mission_control_read_series"
  ON series FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "mission_control_read_run_requests" ON run_requests;
CREATE POLICY "mission_control_read_run_requests"
  ON run_requests FOR SELECT TO authenticated USING (true);

-- ----------------------------------------------------------------------------
-- Hak akses tabel (GRANT) + hak bawaan (DEFAULT PRIVILEGES)
--
-- ALASAN (celah yang ditemukan 2026-12-05, WP-3A-2): migrasi skema
-- berhasil penuh, tetapi tabel TIDAK BISA dibaca siapa pun —
-- service_role dan anon sama-sama ditolak dengan kode 42501
-- "permission denied for table stories". Penyebabnya: skema ini
-- tidak pernah memberi GRANT tabel ke peran apa pun, dan nilai
-- bawaan proyek Supabase ini tidak menutupinya.
--
-- Pelajaran yang dikunci di sini: policy RLS saja TIDAK CUKUP.
-- Melewati RLS (seperti service_role) bukan berarti punya hak
-- atas tabel — peran tetap butuh GRANT pada tabelnya. GRANT SELECT
-- ke anon aman karena TIDAK ADA policy untuk anon (RLS tetap
-- menutup semua baris untuk anon — dibuktikan skrip uji keamanan).
-- Blok ini idempoten (aman dijalankan ulang) dan DILARANG dihapus:
-- tanpa blok ini migrasi berikutnya akan mengulang celah yang sama.
-- ----------------------------------------------------------------------------
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO anon, authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT ALL ON ALL FUNCTIONS IN SCHEMA public TO service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT SELECT ON TABLES TO anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON SEQUENCES TO service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON FUNCTIONS TO service_role;

-- ----------------------------------------------------------------------------
-- Pemicu updated_at — BEFORE UPDATE pada 4 tabel berkala updated_at:
-- system_config, growth_memory, stories, series.
-- ----------------------------------------------------------------------------
DROP TRIGGER IF EXISTS trg_system_config_set_updated_at ON system_config;
CREATE TRIGGER trg_system_config_set_updated_at
  BEFORE UPDATE ON system_config
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
DROP TRIGGER IF EXISTS trg_growth_memory_set_updated_at ON growth_memory;
CREATE TRIGGER trg_growth_memory_set_updated_at
  BEFORE UPDATE ON growth_memory
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
DROP TRIGGER IF EXISTS trg_stories_set_updated_at ON stories;
CREATE TRIGGER trg_stories_set_updated_at
  BEFORE UPDATE ON stories
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
DROP TRIGGER IF EXISTS trg_series_set_updated_at ON series;
CREATE TRIGGER trg_series_set_updated_at
  BEFORE UPDATE ON series
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
DROP TRIGGER IF EXISTS trg_run_requests_set_updated_at ON run_requests;
CREATE TRIGGER trg_run_requests_set_updated_at
  BEFORE UPDATE ON run_requests
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ----------------------------------------------------------------------------
-- RPC untuk Mission Control (WP-1 #9)
-- Keempat fungsi di bawah adalah SECURITY DEFINER (berjalan dengan hak
-- pemilik fungsi, melewati RLS) dengan search_path dikunci ke public,
-- dan SEMUANYA memvalidasi auth.role() = 'authenticated' di baris
-- pertama badannya — pemanggil selain pengguna yang masuk ditolak
-- dengan pengecualian. Izin eksekusi dicabut dari publik dan hanya
-- diberikan ke peran authenticated.
-- ----------------------------------------------------------------------------

-- (a) Keputusan Human Gate atas satu cerita.
--     Pemetaan status (dari enum status stories yang sah):
--       'approved' -> 'scheduled'  (cerita lolos gerbang manusia dan
--                      masuk antrean tayang; Social Officer hanya
--                      menerbitkan cerita berstatus 'scheduled')
--       'rejected' -> 'failed_dlq' (penolakan akhir: cerita masuk
--                      dead-letter queue, tidak diterbitkan)
--     Keputusan dicatat sebagai baris agent_messages berstatus
--     'decided' (bukan di qc_notes, karena kunci qc_notes dikunci
--     hanya untuk 4 kunci gerbang QC — lihat butir WP-1 #1).
CREATE OR REPLACE FUNCTION rpc_human_gate_decision(
  p_story_id UUID,
  p_decision TEXT,
  p_note TEXT DEFAULT NULL
)
RETURNS stories
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_new_status TEXT;
  v_row stories%ROWTYPE;
  v_msg_ref TEXT;
BEGIN
  IF auth.role() IS DISTINCT FROM 'authenticated' THEN
    RAISE EXCEPTION 'akses ditolak: hanya pengguna masuk (authenticated) yang boleh memutuskan Human Gate';
  END IF;
  IF p_decision NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'keputusan tidak sah: % (harus approved atau rejected)', p_decision;
  END IF;

  v_new_status := CASE p_decision
    WHEN 'approved' THEN 'scheduled'
    ELSE 'failed_dlq'
  END;

  UPDATE stories
  SET status = v_new_status
  WHERE id = p_story_id
  RETURNING * INTO v_row;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'cerita tidak ditemukan: %', p_story_id;
  END IF;

  v_msg_ref := 'MSG-' || TO_CHAR(NOW(), 'YYYYMMDD') || '-'
    || UPPER(SUBSTRING(REPLACE(gen_random_uuid()::TEXT, '-', ''), 1, 8));

  INSERT INTO agent_messages (
    msg_ref, ref_id, from_agent, to_agent, msg_type, topic, priority,
    body, evidence, status, responded_at
  ) VALUES (
    v_msg_ref, v_row.story_code, 'human-gate', 'orchestrator',
    'DECISION_NEEDED', 'human-gate:decision', 'normal',
    'Keputusan Human Gate: ' || p_decision || ' -> status ' || v_new_status
      || COALESCE(' — catatan: ' || p_note, ''),
    'story_id=' || p_story_id::TEXT,
    'decided', NOW()
  );

  RETURN v_row;
END;
$$;

-- (b) Menyalakan/mematikan autopilot (kolom autopilot_enabled pada
--     baris tunggal system_config id = 1). Mengembalikan nilai baru.
CREATE OR REPLACE FUNCTION rpc_toggle_autopilot(p_enabled BOOLEAN)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_new BOOLEAN;
BEGIN
  IF auth.role() IS DISTINCT FROM 'authenticated' THEN
    RAISE EXCEPTION 'akses ditolak: hanya pengguna masuk (authenticated) yang boleh mengubah autopilot';
  END IF;

  INSERT INTO system_config (id, autopilot_enabled)
  VALUES (1, p_enabled)
  ON CONFLICT (id) DO UPDATE
    SET autopilot_enabled = EXCLUDED.autopilot_enabled
  RETURNING autopilot_enabled INTO v_new;

  RETURN v_new;
END;
$$;

-- (c) Mengubah satu kunci konfigurasi sistem. Daftar putih kunci =
--     kolom kontrol nyata pada baris tunggal system_config:
--       autopilot_enabled        (saklar autopilot)
--       max_posts_per_day        (batas cerita terbit per hari)
--       max_image_gen_per_story  (batas gambar AI per cerita)
--       active_niche             (niche aktif / 'auto')
--       min_part_gap_hours       (jeda minimum antar-Part, jam)
--       pause_reason             (alasan jeda circuit breaker)
--       usd_to_idr_rate          (kurs USD->IDR, WP-IDR-1)
--       monthly_budget_cap_idr   (plafon anggaran bulanan IDR, WP-IDR-1)
--     Kunci di luar daftar ini DITOLAK. Nilai diberikan sebagai JSONB
--     skalar (true/false, angka, atau teks) dan dikonversi ke tipe
--     kolomnya. Mengembalikan baris konfigurasi sesudah perubahan.
CREATE OR REPLACE FUNCTION rpc_update_system_config(
  p_key TEXT,
  p_value JSONB
)
RETURNS system_config
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row system_config%ROWTYPE;
BEGIN
  IF auth.role() IS DISTINCT FROM 'authenticated' THEN
    RAISE EXCEPTION 'akses ditolak: hanya pengguna masuk (authenticated) yang boleh mengubah konfigurasi';
  END IF;
  IF p_key NOT IN (
    'autopilot_enabled', 'max_posts_per_day', 'max_image_gen_per_story',
    'active_niche', 'min_part_gap_hours', 'pause_reason',
    'usd_to_idr_rate', 'monthly_budget_cap_idr'
  ) THEN
    RAISE EXCEPTION 'kunci konfigurasi tidak diizinkan: %', p_key;
  END IF;

  INSERT INTO system_config (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

  CASE p_key
    WHEN 'autopilot_enabled' THEN
      UPDATE system_config
      SET autopilot_enabled = (p_value #>> '{}')::BOOLEAN
      WHERE id = 1 RETURNING * INTO v_row;
    WHEN 'max_posts_per_day' THEN
      UPDATE system_config
      SET max_posts_per_day = (p_value #>> '{}')::INTEGER
      WHERE id = 1 RETURNING * INTO v_row;
    WHEN 'max_image_gen_per_story' THEN
      UPDATE system_config
      SET max_image_gen_per_story = (p_value #>> '{}')::INTEGER
      WHERE id = 1 RETURNING * INTO v_row;
    WHEN 'active_niche' THEN
      UPDATE system_config
      SET active_niche = (p_value #>> '{}')
      WHERE id = 1 RETURNING * INTO v_row;
    WHEN 'min_part_gap_hours' THEN
      UPDATE system_config
      SET min_part_gap_hours = (p_value #>> '{}')::INTEGER
      WHERE id = 1 RETURNING * INTO v_row;
    WHEN 'pause_reason' THEN
      UPDATE system_config
      SET pause_reason = (p_value #>> '{}')
      WHERE id = 1 RETURNING * INTO v_row;
    WHEN 'usd_to_idr_rate' THEN
      UPDATE system_config
      SET usd_to_idr_rate = (p_value #>> '{}')::NUMERIC
      WHERE id = 1 RETURNING * INTO v_row;
    WHEN 'monthly_budget_cap_idr' THEN
      UPDATE system_config
      SET monthly_budget_cap_idr = (p_value #>> '{}')::NUMERIC
      WHERE id = 1 RETURNING * INTO v_row;
  END CASE;

  RETURN v_row;
END;
$$;

-- (d) Mengelola growth_memory (memori pertumbuhan baris tunggal id = 1).
--     p_action: 'insert' | 'update' | 'delete'.
--     p_payload: objek JSONB berisi kolom nyata growth_memory yang
--       boleh diisi — portfolio_ratio, optimal_posting_hours,
--       winning_hypotheses, kill_list, last_analyzed_at. Kunci lain
--       diabaikan.
--     Catatan asumsi: growth_memory adalah tabel baris tunggal dengan
--       kunci INTEGER id = 1, jadi parameter p_id (UUID, dipertahankan
--       demi keseragaman tanda tangan RPC) tidak dipakai sebagai kunci
--       baris; semua aksi selalu mengenai baris tunggal id = 1.
--       'insert' = buat baris tunggal bila belum ada, timpa isinya
--       bila sudah ada (upsert). 'delete' = hapus baris tunggal dan
--       kembalikan baris yang terhapus.
CREATE OR REPLACE FUNCTION rpc_manage_growth_memory(
  p_action TEXT,
  p_id UUID DEFAULT NULL,
  p_payload JSONB DEFAULT '{}'::jsonb
)
RETURNS growth_memory
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row growth_memory%ROWTYPE;
BEGIN
  IF auth.role() IS DISTINCT FROM 'authenticated' THEN
    RAISE EXCEPTION 'akses ditolak: hanya pengguna masuk (authenticated) yang boleh mengelola growth_memory';
  END IF;
  IF p_action NOT IN ('insert', 'update', 'delete') THEN
    RAISE EXCEPTION 'aksi tidak sah: % (harus insert, update, atau delete)', p_action;
  END IF;

  IF p_action = 'insert' THEN
    INSERT INTO growth_memory (
      id, portfolio_ratio, optimal_posting_hours,
      winning_hypotheses, kill_list, last_analyzed_at
    ) VALUES (
      1,
      COALESCE(p_payload -> 'portfolio_ratio',
               '{"explore": 70, "exploit": 20, "wildcard": 10}'::jsonb),
      COALESCE(p_payload -> 'optimal_posting_hours', '{}'::jsonb),
      COALESCE(p_payload -> 'winning_hypotheses', '[]'::jsonb),
      COALESCE(p_payload -> 'kill_list', '[]'::jsonb),
      (p_payload ->> 'last_analyzed_at')::TIMESTAMPTZ
    )
    ON CONFLICT (id) DO UPDATE SET
      portfolio_ratio = EXCLUDED.portfolio_ratio,
      optimal_posting_hours = EXCLUDED.optimal_posting_hours,
      winning_hypotheses = EXCLUDED.winning_hypotheses,
      kill_list = EXCLUDED.kill_list,
      last_analyzed_at = EXCLUDED.last_analyzed_at
    RETURNING * INTO v_row;
  ELSIF p_action = 'update' THEN
    INSERT INTO growth_memory (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
    UPDATE growth_memory SET
      portfolio_ratio = COALESCE(p_payload -> 'portfolio_ratio', portfolio_ratio),
      optimal_posting_hours = COALESCE(p_payload -> 'optimal_posting_hours', optimal_posting_hours),
      winning_hypotheses = COALESCE(p_payload -> 'winning_hypotheses', winning_hypotheses),
      kill_list = COALESCE(p_payload -> 'kill_list', kill_list),
      last_analyzed_at = COALESCE((p_payload ->> 'last_analyzed_at')::TIMESTAMPTZ, last_analyzed_at)
    WHERE id = 1
    RETURNING * INTO v_row;
  ELSE -- 'delete'
    DELETE FROM growth_memory
    WHERE id = 1
    RETURNING * INTO v_row;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'growth_memory kosong: tidak ada baris untuk dihapus';
    END IF;
  END IF;

  RETURN v_row;
END;
$$;

-- Izin eksekusi RPC: cabut dari publik, berikan hanya ke authenticated.
REVOKE EXECUTE ON FUNCTION rpc_human_gate_decision(UUID, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION rpc_human_gate_decision(UUID, TEXT, TEXT) TO authenticated;
REVOKE EXECUTE ON FUNCTION rpc_toggle_autopilot(BOOLEAN) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION rpc_toggle_autopilot(BOOLEAN) TO authenticated;
REVOKE EXECUTE ON FUNCTION rpc_update_system_config(TEXT, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION rpc_update_system_config(TEXT, JSONB) TO authenticated;
REVOKE EXECUTE ON FUNCTION rpc_manage_growth_memory(TEXT, UUID, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION rpc_manage_growth_memory(TEXT, UUID, JSONB) TO authenticated;

-- (e) Meminta 1x eksekusi cerita baru ("Jalankan Cerita Sekarang", v16.2).
--     Menolak bila bukan peran authenticated atau masih ada antrean aktif
--     (pending / claimed / running) sebagai penjaga anti-klik-ganda.
CREATE OR REPLACE FUNCTION rpc_request_run(
  p_niche TEXT DEFAULT 'auto',
  p_story_code TEXT DEFAULT NULL,
  p_note TEXT DEFAULT NULL
)
RETURNS run_requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_niche TEXT;
  v_requester TEXT;
  v_row run_requests%ROWTYPE;
  v_msg_ref TEXT;
BEGIN
  IF auth.role() IS DISTINCT FROM 'authenticated' THEN
    RAISE EXCEPTION 'akses ditolak: hanya pengguna masuk (authenticated) yang boleh meminta eksekusi cerita';
  END IF;

  v_niche := COALESCE(NULLIF(TRIM(p_niche), ''), 'auto');
  IF v_niche NOT IN ('auto', 'mistis_pov', 'drama_detektif') THEN
    RAISE EXCEPTION 'niche tidak sah: % (harus auto, mistis_pov, atau drama_detektif)', v_niche;
  END IF;

  IF EXISTS (
    SELECT 1 FROM run_requests
    WHERE status IN ('pending', 'claimed', 'running')
  ) THEN
    RAISE EXCEPTION 'antrean aktif: masih ada permintaan run yang sedang menunggu atau berjalan';
  END IF;

  v_requester := COALESCE(
    NULLIF(auth.jwt() ->> 'email', ''),
    auth.uid()::TEXT,
    'authenticated-admin'
  );

  INSERT INTO run_requests (
    story_code, niche_override, requested_by, note, status
  ) VALUES (
    NULLIF(TRIM(p_story_code), ''),
    v_niche,
    v_requester,
    NULLIF(TRIM(p_note), ''),
    'pending'
  )
  RETURNING * INTO v_row;

  v_msg_ref := 'MSG-' || TO_CHAR(NOW(), 'YYYYMMDD') || '-'
    || UPPER(SUBSTRING(REPLACE(gen_random_uuid()::TEXT, '-', ''), 1, 8));

  INSERT INTO agent_messages (
    msg_ref, ref_id, from_agent, to_agent, msg_type, topic, priority,
    body, evidence, status
  ) VALUES (
    v_msg_ref,
    COALESCE(v_row.story_code, 'RUNREQ-' || SUBSTRING(v_row.id::TEXT, 1, 8)),
    'human-gate',
    'orchestrator',
    'DECISION_NEEDED',
    'manual-trigger:run_request',
    'tinggi',
    'Permintaan manual Jalankan Cerita Sekarang (niche=' || v_niche || ')'
      || COALESCE(' — catatan: ' || v_row.note, ''),
    'run_request_id=' || v_row.id::TEXT,
    'open'
  );

  RETURN v_row;
END;
$$;

REVOKE EXECUTE ON FUNCTION rpc_request_run(TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION rpc_request_run(TEXT, TEXT, TEXT) TO authenticated;

-- ----------------------------------------------------------------------------
-- View Registri Kesalahan (WP-1 #10) — satu daftar deterministik dari
-- dua sumber catatan kegagalan:
--   1. agent_run_logs: baris run yang gagal (step_status = 'failed').
--   2. stories.qc_notes: entri per kunci QC (text_qc/hook_qc/image_qc/
--      visual_qc) yang isinya memuat tanda penolakan/masalah
--      (reject / fail / error / gagal / visual_fail — dicocokkan
--      tanpa peduli huruf besar-kecil pada teks JSON nilainya).
-- Kolom seragam: sumber | id_referensi | kelas | pesan | waktu.
-- Asumsi: qc_notes selalu objek JSONB berkunci 4 kunci standar
-- (dijamin constraint stories_qc_notes_keys_check), sehingga
-- jsonb_each aman dipakai untuk membongkarnya per kunci.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE VIEW v_error_registry AS
SELECT
  'agent_run_logs'::TEXT AS sumber,
  arl.id::TEXT AS id_referensi,
  'agent_run:failed'::TEXT AS kelas,
  COALESCE(
    arl.output_summary,
    arl.input_summary,
    arl.agent_name || ' gagal' || COALESCE(' pada cerita ' || arl.story_code, '')
  ) AS pesan,
  arl.created_at AS waktu
FROM agent_run_logs arl
WHERE arl.step_status = 'failed'
UNION ALL
SELECT
  'stories.qc_notes'::TEXT AS sumber,
  s.id::TEXT AS id_referensi,
  'qc_notes:' || kv.key AS kelas,
  kv.value::TEXT AS pesan,
  s.updated_at AS waktu
FROM stories s,
     LATERAL jsonb_each(COALESCE(s.qc_notes, '{}'::jsonb)) AS kv(key, value)
WHERE s.qc_notes IS NOT NULL
  AND kv.value::TEXT ~* '(reject|fail|error|gagal|visual_fail)';

-- ----------------------------------------------------------------------------
-- View Ringkasan Token & Biaya Rupiah (WP-IDR-1) — agregasi dari
-- agent_run_logs dalam DUA jendela, dibedakan kolom window_label:
--   'daily'    : per tanggal WIB (period_date terisi), per agen + model.
--   'last_30d' : 30 hari terakhir dari sekarang (period_date NULL),
--                per agen + model.
-- Kolom: total_runs (COUNT), total_input_tokens, total_output_tokens,
-- total_tokens (input + output), total_cost_idr.
-- Keamanan mengikuti pola v_error_registry: view baca-saja untuk peran
-- authenticated (Mission Control); peran anon tidak diberi akses;
-- backend service_role berjalan seperti biasa.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE VIEW v_token_cost_summary_idr AS
SELECT
  'daily'::TEXT AS window_label,
  (arl.created_at AT TIME ZONE 'Asia/Jakarta')::DATE AS period_date,
  arl.agent_name AS agent_name,
  arl.model_id AS model_id,
  COUNT(*)::BIGINT AS total_runs,
  COALESCE(SUM(arl.input_tokens), 0)::BIGINT AS total_input_tokens,
  COALESCE(SUM(arl.output_tokens), 0)::BIGINT AS total_output_tokens,
  COALESCE(SUM(arl.input_tokens), 0)::BIGINT
    + COALESCE(SUM(arl.output_tokens), 0)::BIGINT AS total_tokens,
  COALESCE(SUM(arl.cost_estimate_idr), 0)::NUMERIC(14,2) AS total_cost_idr
FROM agent_run_logs arl
GROUP BY
  (arl.created_at AT TIME ZONE 'Asia/Jakarta')::DATE,
  arl.agent_name,
  arl.model_id
UNION ALL
SELECT
  'last_30d'::TEXT AS window_label,
  NULL::DATE AS period_date,
  arl.agent_name AS agent_name,
  arl.model_id AS model_id,
  COUNT(*)::BIGINT AS total_runs,
  COALESCE(SUM(arl.input_tokens), 0)::BIGINT AS total_input_tokens,
  COALESCE(SUM(arl.output_tokens), 0)::BIGINT AS total_output_tokens,
  COALESCE(SUM(arl.input_tokens), 0)::BIGINT
    + COALESCE(SUM(arl.output_tokens), 0)::BIGINT AS total_tokens,
  COALESCE(SUM(arl.cost_estimate_idr), 0)::NUMERIC(14,2) AS total_cost_idr
FROM agent_run_logs arl
WHERE arl.created_at >= NOW() - INTERVAL '30 days'
GROUP BY
  arl.agent_name,
  arl.model_id;

GRANT SELECT ON v_error_registry TO authenticated;
GRANT SELECT ON v_token_cost_summary_idr TO authenticated;
GRANT EXECUTE ON FUNCTION fn_carousel_cleanup_candidates() TO service_role;

-- ----------------------------------------------------------------------------
-- Supabase Realtime — Mission Control Space berlangganan perubahan pada
-- stories, system_config, dan agent_run_logs. Penambahan dijaga blok
-- DO agar menjalankan ulang berkas ini tidak error (tabel yang sudah
-- terdaftar dilewati; publikasi yang belum ada juga dilewati).
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime')
     AND NOT EXISTS (
       SELECT 1 FROM pg_publication_tables
       WHERE pubname = 'supabase_realtime'
         AND schemaname = 'public' AND tablename = 'stories'
     ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE stories;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime')
     AND NOT EXISTS (
       SELECT 1 FROM pg_publication_tables
       WHERE pubname = 'supabase_realtime'
         AND schemaname = 'public' AND tablename = 'system_config'
     ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE system_config;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime')
     AND NOT EXISTS (
       SELECT 1 FROM pg_publication_tables
       WHERE pubname = 'supabase_realtime'
         AND schemaname = 'public' AND tablename = 'agent_run_logs'
     ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE agent_run_logs;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime')
     AND NOT EXISTS (
       SELECT 1 FROM pg_publication_tables
       WHERE pubname = 'supabase_realtime'
         AND schemaname = 'public' AND tablename = 'growth_memory'
     ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE growth_memory;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime')
     AND NOT EXISTS (
       SELECT 1 FROM pg_publication_tables
       WHERE pubname = 'supabase_realtime'
         AND schemaname = 'public' AND tablename = 'run_requests'
     ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE run_requests;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime')
     AND NOT EXISTS (
       SELECT 1 FROM pg_publication_tables
       WHERE pubname = 'supabase_realtime'
         AND schemaname = 'public' AND tablename = 'agent_messages'
     ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE agent_messages;
  END IF;
END;
$$;

-- ============================================================================
-- STORAGE BUCKET 'carousel-slides' — DIBUAT VIA STORAGE API / DASHBOARD,
-- BUKAN VIA SQL MIGRATION INI (bucket Storage tidak dibuat dengan DDL tabel).
--
-- Spesifikasi bucket (Fase 3, saat provisioning):
--   * Nama bucket : carousel-slides
--   * Public      : YA (publik) — agar URL HTTPS langsung bisa dipakai
--                   API Instagram / TikTok.
--   * File size limit : 5 MB (5242880 byte)
--   * Allowed MIME types : image/jpeg, image/png
--
-- Cara buat (pilih salah satu):
--   1. Supabase Dashboard → Storage → New bucket → nama "carousel-slides",
--      centang Public bucket, set file size limit 5 MB dan batasi MIME
--      types ke image/jpeg + image/png.
--   2. Storage API (backend, service_role):
--        POST {SUPABASE_URL}/storage/v1/bucket
--        Header: Authorization: Bearer {SUPABASE_SERVICE_ROLE_KEY}
--                apikey: {SUPABASE_SERVICE_ROLE_KEY}
--                Content-Type: application/json
--        Body: {
--          "id": "carousel-slides",
--          "name": "carousel-slides",
--          "public": true,
--          "file_size_limit": 5242880,
--          "allowed_mime_types": ["image/jpeg", "image/png"]
--        }
--
-- KEBIJAKAN PEMBERSIHAN (WP-1 #7, menggantikan aturan lama "file
-- berumur > 7 hari dihapus" tanpa syarat status):
--   * File aset sebuah cerita HANYA boleh dihapus bila cerita itu
--     berstatus 'published' DAN updated_at < NOW() - INTERVAL '7 days'.
--   * Cerita berstatus 'pending_human' atau 'scheduled' DILARANG
--     dihapus asetnya — cerita itu belum tayang dan masih membutuhkan
--     asetnya. Semua status selain 'published' juga dilarang.
--   * Pekerjaan pembersihan harian Renderer & Archivist WAJIB memakai
--     daftar dari fungsi fn_carousel_cleanup_candidates() di berkas
--     ini sebagai satu-satunya daftar cerita yang boleh dibersihkan.
--   * Arsip permanen ada di Google Drive; bucket hanya untuk tayang.
-- ============================================================================
