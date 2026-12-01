-- Year thresholds: a member's crossing from one planner year into the next.
--
-- One row per user per plan_year (the year being entered). Written when the
-- member finishes the /threshold flow (or chooses "just build it"). It keeps
-- the intentions they left behind alongside the new ones, so the profile's
-- single word_of_year / year_vision / what_to_release no longer erase last
-- year's when they are rewritten.
--
-- blueprint_action records what the member chose for the new year's blueprint:
--   generated - first blueprint for the year was built from these intentions
--   rebuilt   - an existing blueprint was rebuilt as a new version (once a year)
--   kept      - an existing blueprint was kept as it is

BEGIN;

CREATE TABLE public.year_thresholds (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  plan_year         SMALLINT NOT NULL CHECK (plan_year BETWEEN 2000 AND 2100),
  prior_word        TEXT,
  prior_vision      TEXT,
  prior_release     TEXT,
  word_of_year      TEXT,
  year_vision       TEXT,
  what_to_release   TEXT,
  carried           JSONB NOT NULL DEFAULT '{}'::jsonb,
  blueprint_action  TEXT NOT NULL CHECK (blueprint_action IN ('generated', 'rebuilt', 'kept')),
  completed_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT year_thresholds_user_year_unique UNIQUE (user_id, plan_year)
);

COMMENT ON TABLE public.year_thresholds IS
  'A member crossing into a new planner year: prior and new intentions, and what they chose for the blueprint.';

CREATE OR REPLACE FUNCTION public.set_year_thresholds_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER year_thresholds_set_updated_at
  BEFORE UPDATE ON public.year_thresholds
  FOR EACH ROW
  EXECUTE FUNCTION public.set_year_thresholds_updated_at();

ALTER TABLE public.year_thresholds ENABLE ROW LEVEL SECURITY;

CREATE POLICY "own_year_thresholds" ON public.year_thresholds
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
-- DROP TRIGGER IF EXISTS year_thresholds_set_updated_at ON public.year_thresholds;
-- DROP FUNCTION IF EXISTS public.set_year_thresholds_updated_at();
-- DROP POLICY IF EXISTS "own_year_thresholds" ON public.year_thresholds;
-- DROP TABLE IF EXISTS public.year_thresholds;
-- COMMIT;
