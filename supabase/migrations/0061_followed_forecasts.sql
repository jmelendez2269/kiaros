-- ============================================================
-- 0061_followed_forecasts.sql
--
-- Forecasts a member follows: YouTube forecast videos by astrologers,
-- saved privately to their own planner, with moments that point back to
-- the video at the second a sky event is discussed.
--
-- Private by design. Each row belongs to one member and is never shown
-- to anyone else. We keep the video's public details (title, channel)
-- so we can credit and link the astrologer, and the member's own notes.
-- We do not keep transcripts: a pasted transcript is read once to find
-- the moments and then discarded. Moment labels and chart notes are
-- written by our code from our own sky data, never from the video's words.
--
-- Writes go through API routes (service role); RLS limits any direct
-- read or write to the member's own rows.
-- ============================================================

BEGIN;

CREATE TABLE public.followed_forecasts (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  video_id       TEXT NOT NULL CHECK (video_id ~ '^[A-Za-z0-9_-]{11}$'),
  title          TEXT NOT NULL,
  channel_name   TEXT NOT NULL,
  channel_url    TEXT,
  thumbnail_url  TEXT,
  plan_year      SMALLINT NOT NULL CHECK (plan_year BETWEEN 2000 AND 2100),
  -- The sign a sign-by-sign video is made for ("Leo"), when the reading found one.
  for_sign       TEXT,
  notes          TEXT,
  read_at        TIMESTAMPTZ,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT followed_forecasts_user_video_unique UNIQUE (user_id, video_id)
);

CREATE INDEX idx_followed_forecasts_user ON public.followed_forecasts (user_id, created_at DESC);

COMMENT ON TABLE public.followed_forecasts IS
  'YouTube forecast videos a member follows, private to them. No transcripts are stored.';

CREATE TABLE public.forecast_moments (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  forecast_id    UUID NOT NULL REFERENCES public.followed_forecasts(id) ON DELETE CASCADE,
  user_id        UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  start_seconds  INTEGER NOT NULL CHECK (start_seconds >= 0),
  -- A sky event from our own tables (lib/sky-cycles), or a month the video
  -- talks about, or neither for a moment the member marked themselves.
  cycle_id       TEXT,
  month          SMALLINT CHECK (month BETWEEN 1 AND 12),
  -- Our label for the moment ("Jupiter enters Virgo"), or the member's own.
  title          TEXT NOT NULL,
  period_start   DATE NOT NULL,
  period_end     DATE NOT NULL,
  source         TEXT NOT NULL CHECK (source IN ('reading', 'member')),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT forecast_moments_period_order CHECK (period_end >= period_start)
);

CREATE INDEX idx_forecast_moments_forecast ON public.forecast_moments (forecast_id, start_seconds);
CREATE INDEX idx_forecast_moments_user_period ON public.forecast_moments (user_id, period_start, period_end);

COMMENT ON TABLE public.forecast_moments IS
  'Timestamps in a followed forecast, pinned to the dates of the sky event discussed there.';

CREATE OR REPLACE FUNCTION public.set_followed_forecasts_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER followed_forecasts_set_updated_at
  BEFORE UPDATE ON public.followed_forecasts
  FOR EACH ROW
  EXECUTE FUNCTION public.set_followed_forecasts_updated_at();

ALTER TABLE public.followed_forecasts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.forecast_moments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "own_followed_forecasts" ON public.followed_forecasts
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

CREATE POLICY "own_forecast_moments" ON public.forecast_moments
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
-- DROP POLICY IF EXISTS "own_forecast_moments" ON public.forecast_moments;
-- DROP POLICY IF EXISTS "own_followed_forecasts" ON public.followed_forecasts;
-- DROP TRIGGER IF EXISTS followed_forecasts_set_updated_at ON public.followed_forecasts;
-- DROP FUNCTION IF EXISTS public.set_followed_forecasts_updated_at();
-- DROP TABLE IF EXISTS public.forecast_moments;
-- DROP TABLE IF EXISTS public.followed_forecasts;
-- COMMIT;
