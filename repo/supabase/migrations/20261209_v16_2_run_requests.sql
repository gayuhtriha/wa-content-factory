-- ============================================================================
-- Migrasi Inkremental v16.2 — WA Content Factory (2026-12-09)
-- Menambahkan:
--   1. Tabel ke-8 `run_requests` (antrean tombol "Jalankan Cerita Sekarang")
--      lengkap dengan RLS, policy SELECT `authenticated`, dan trigger updated_at.
--   2. Fungsi RPC ke-5 `rpc_request_run(p_niche, p_story_code, p_note)`
--      (SECURITY DEFINER, penjaga auth.role() = 'authenticated', anti-klik-ganda
--      saat masih ada antrean pending/claimed/running, dan log ke agent_messages).
--   3. Pendaftaran `growth_memory` dan `run_requests` ke publikasi `supabase_realtime`.
-- Idempoten penuh — aman dijalankan pada proyek live kjnjwgteeubcljjcjbiw.
-- ============================================================================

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

ALTER TABLE run_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "mission_control_read_run_requests" ON run_requests;
CREATE POLICY "mission_control_read_run_requests"
  ON run_requests FOR SELECT TO authenticated USING (true);

GRANT SELECT ON run_requests TO anon, authenticated;
GRANT ALL ON run_requests TO service_role;

DROP TRIGGER IF EXISTS trg_run_requests_set_updated_at ON run_requests;
CREATE TRIGGER trg_run_requests_set_updated_at
  BEFORE UPDATE ON run_requests
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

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

DO $$
BEGIN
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
END;
$$;
