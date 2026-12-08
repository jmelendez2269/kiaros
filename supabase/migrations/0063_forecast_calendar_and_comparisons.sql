-- ============================================================
-- 0063_forecast_calendar_and_comparisons.sql
--
-- 1. followed_forecasts.show_on_calendar: a member can hide a forecast's
--    moments from their calendar and Today without unfollowing it.
--
-- 2. forecast_comparisons: when two or more forecasts a member follows
--    talk about the same sky event, a short note of where the astrologers
--    agree and differ, written from their stored takes (never from
--    transcripts) and kept so it is not rewritten on every visit.
--    inputs_hash is a hash of the takes it was written from, so a new
--    reading or a newly followed forecast writes a fresh one.
--
-- Both stay private to the member. Writes go through API routes
-- (service role); RLS limits any direct access to the member's own rows.
-- ============================================================

BEGIN;

ALTER TABLE public.followed_forecasts
  ADD COLUMN IF NOT EXISTS show_on_calendar BOOLEAN NOT NULL DEFAULT TRUE;

CREATE TABLE public.forecast_comparisons (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  plan_year    SMALLINT NOT NULL CHECK (plan_year BETWEEN 2000 AND 2100),
  cycle_id     TEXT NOT NULL,
  inputs_hash  TEXT NOT NULL,
  summary      TEXT NOT NULL CHECK (char_length(summary) <= 1200),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT forecast_comparisons_user_event_unique UNIQUE (user_id, plan_year, cycle_id)
);

COMMENT ON TABLE public.forecast_comparisons IS
  'Where the astrologers a member follows agree and differ on one sky event, written from their stored takes. Private to the member.';

CREATE OR REPLACE FUNCTION public.set_forecast_comparisons_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER forecast_comparisons_set_updated_at
  BEFORE UPDATE ON public.forecast_comparisons
  FOR EACH ROW
  EXECUTE FUNCTION public.set_forecast_comparisons_updated_at();

ALTER TABLE public.forecast_comparisons ENABLE ROW LEVEL SECURITY;

CREATE POLICY "own_forecast_comparisons" ON public.forecast_comparisons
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

COMMIT;

-- =============================================================================
-- ROLLBACK (manual)
-- =============================================================================
-- BEGIN;
-- DROP POLICY IF EXISTS "own_forecast_comparisons" ON public.forecast_comparisons;
-- DROP TRIGGER IF EXISTS forecast_comparisons_set_updated_at ON public.forecast_comparisons;
-- DROP FUNCTION IF EXISTS public.set_forecast_comparisons_updated_at();
-- DROP TABLE IF EXISTS public.forecast_comparisons;
-- ALTER TABLE public.followed_forecasts DROP COLUMN IF EXISTS show_on_calendar;
-- COMMIT;
