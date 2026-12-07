-- ============================================================
-- 0063_user_pattern_opens.sql
--
-- Which patterns a member has opened, so a newly formed pattern shows as
-- "new" on Insights and Patterns until they open it, on every device.
--
-- Keyed by the sky (pattern_type + pattern_key), not by the
-- user_pattern_insights row: those rows are deleted and rebuilt when a
-- member changes journal consent or a pattern's last entry goes, and a
-- pattern the member has already opened should not come back as new.
--
-- Members write their own rows through the RLS client (API route
-- /api/insights/patterns/opened).
-- ============================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.user_pattern_opens (
  user_id       UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  pattern_type  TEXT NOT NULL,
  pattern_key   TEXT NOT NULL,
  opened_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, pattern_type, pattern_key)
);

ALTER TABLE public.user_pattern_opens ENABLE ROW LEVEL SECURITY;

CREATE POLICY "own_user_pattern_opens" ON public.user_pattern_opens
  FOR ALL
  USING (
    user_id = (
      SELECT id FROM public.user_profiles
      WHERE clerk_user_id = public.app_current_clerk_user_id()
    )
  )
  WITH CHECK (
    user_id = (
      SELECT id FROM public.user_profiles
      WHERE clerk_user_id = public.app_current_clerk_user_id()
    )
  );

-- Patterns already established when this lands are not new: the old
-- pop-up announced them. Only patterns that form from here on show as new.
INSERT INTO public.user_pattern_opens (user_id, pattern_type, pattern_key)
SELECT user_id, pattern_type, pattern_key
FROM public.user_pattern_insights
WHERE sample_size >= 4
ON CONFLICT DO NOTHING;

COMMIT;

-- =============================================================================
-- ROLLBACK (manual)
-- =============================================================================
-- BEGIN;
-- DROP POLICY IF EXISTS "own_user_pattern_opens" ON public.user_pattern_opens;
-- DROP TABLE IF EXISTS public.user_pattern_opens;
-- COMMIT;
