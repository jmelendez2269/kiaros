-- Year Unwrapped answers: what a member tells their year in a few taps.
--
-- Members who kept little record in the app get a sky-led Yearly Unwrapped
-- that asks them to fill in the rest: the month that felt best, the one that
-- felt hardest, three words for the year, and whether the theme of their
-- biggest personal transit rang true. One row per user per year (the year
-- being unwrapped). The next year's Blueprint reads it as context.
--
-- Writes go through /api/reflections/wrapped/answers (service role).

BEGIN;

CREATE TABLE public.year_unwrapped_answers (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id            UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  year               SMALLINT NOT NULL CHECK (year BETWEEN 2000 AND 2100),
  best_month         TEXT CHECK (best_month ~ '^[0-9]{4}-[0-9]{2}$'),
  hardest_month      TEXT CHECK (hardest_month ~ '^[0-9]{4}-[0-9]{2}$'),
  words              TEXT[] NOT NULL DEFAULT '{}' CHECK (cardinality(words) <= 3),
  transit_id         TEXT,
  transit_title      TEXT,
  transit_resonance  TEXT CHECK (transit_resonance IN ('yes', 'not_really', 'not_sure')),
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT year_unwrapped_answers_user_year_unique UNIQUE (user_id, year)
);

COMMENT ON TABLE public.year_unwrapped_answers IS
  'A member''s own taps on their Yearly Unwrapped: best and hardest month, three words, and whether their biggest transit rang true.';

CREATE OR REPLACE FUNCTION public.set_year_unwrapped_answers_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER year_unwrapped_answers_set_updated_at
  BEFORE UPDATE ON public.year_unwrapped_answers
  FOR EACH ROW
  EXECUTE FUNCTION public.set_year_unwrapped_answers_updated_at();

ALTER TABLE public.year_unwrapped_answers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "own_year_unwrapped_answers" ON public.year_unwrapped_answers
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
-- DROP TRIGGER IF EXISTS year_unwrapped_answers_set_updated_at ON public.year_unwrapped_answers;
-- DROP FUNCTION IF EXISTS public.set_year_unwrapped_answers_updated_at();
-- DROP POLICY IF EXISTS "own_year_unwrapped_answers" ON public.year_unwrapped_answers;
-- DROP TABLE IF EXISTS public.year_unwrapped_answers;
-- COMMIT;
