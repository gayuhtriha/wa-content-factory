-- ============================================================================
-- Migrasi Inkremental v16.3 — Penyelesaian Fase 3 Lapis S & Agent Bus (2026-12-09)
-- Menambahkan & memperbaiki:
--   1. Perbaikan nilai priority pada `rpc_request_run` ('high' -> 'tinggi') agar
--      patuh 100% pada CHECK constraint `agent_messages` ('normal' | 'tinggi').
--   2. GRANT SELECT pada view `v_error_registry` ke peran `authenticated` agar
--      panel Registri Kesalahan Lapis S (F3-S4) di Mission Control bisa membaca live.
--   3. Pendaftaran tabel `agent_messages` ke publikasi `supabase_realtime` (6 tabel
--      Realtime penuh untuk panel Komunikasi Antar-Agen Kom-4 / F3-S6).
--   4. GRANT EXECUTE pada `fn_carousel_cleanup_candidates()` ke `service_role`
--      untuk pembersihan aman Storage > 7 hari khusus cerita `published` (WP-1 #7).
-- Idempoten penuh — tidak menyentuh atau melonggarkan satu pun Anchor A1–A10.
-- ============================================================================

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
    COALESCE(v_row.story_code, 'RUNREQ-' || SUBSTRING(v_row.id::TEXT, 8)),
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

GRANT SELECT ON v_error_registry TO authenticated;
GRANT SELECT ON v_token_cost_summary_idr TO authenticated;
GRANT EXECUTE ON FUNCTION fn_carousel_cleanup_candidates() TO service_role;

DO $$
BEGIN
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
