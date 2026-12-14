-- ============================================================
-- 0069_year_threshold_look_back.sql
--
-- The threshold's look back: before setting new intentions, a member
-- looks at what they set for the closing year (word, vision, release
-- and goals), reads what each one looked like in their year, and
-- answers in words that fit it.
--
-- 1. goal_year_choices gains 'complete' (it came true), next to
--    carry (still unfolding), reshape (changed shape) and release
--    (done its work).
--
-- 2. year_threshold_items keeps, per member, plan year and item:
--    - the member's answer for the word, vision and release
--      (goal answers stay in goal_year_choices);
--    - the words they wrote when the vision changed shape;
--    - the written look back for any item (goals included), with the
--      text it was written from, so a changed text is read again.
--
-- Writes go through the service role (API routes); members can read
-- their own rows.
-- ============================================================

BEGIN;

ALTER TABLE public.goal_year_choices DROP CONSTRAINT IF EXISTS goal_year_choices_choice_check;
ALTER TABLE public.goal_year_choices
  ADD CONSTRAINT goal_year_choices_choice_check
  CHECK (choice IN ('complete', 'carry', 'reshape', 'release'));

CREATE TABLE IF NOT EXISTS public.year_threshold_items (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id              UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  plan_year            SMALLINT NOT NULL CHECK (plan_year BETWEEN 2000 AND 2100),
  item_key             TEXT NOT NULL CHECK (item_key ~ '^(word|vision|release|goal:[0-9a-f-]{36})$'),
  -- The closing year's text, as it was when the member answered or it was read.
  item_text            TEXT CHECK (item_text IS NULL OR char_length(item_text) <= 2000),
  choice               TEXT CHECK (choice IS NULL OR choice IN (
                         'keep', 'rest', 'new',                        -- word
                         'came_true', 'unfolding', 'changed', 'done',  -- vision
                         'set_down', 'loosening', 'kept'               -- release
                       )),
  new_text             TEXT CHECK (new_text IS NULL OR char_length(new_text) <= 2000),
  reading              JSONB,
  reading_source       TEXT,
  reading_generated_at TIMESTAMPTZ,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT year_threshold_items_one_per_item UNIQUE (user_id, plan_year, item_key)
);

COMMENT ON TABLE public.year_threshold_items IS
  'The threshold look back: answers for last year''s word, vision and release, and the written look back for each item (goals included).';

CREATE INDEX IF NOT EXISTS idx_year_threshold_items_user_year
  ON public.year_threshold_items (user_id, plan_year);

ALTER TABLE public.year_threshold_items ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.year_threshold_items FROM anon, authenticated;
GRANT ALL ON public.year_threshold_items TO service_role;
GRANT SELECT ON public.year_threshold_items TO authenticated;

DROP POLICY IF EXISTS own_read ON public.year_threshold_items;
CREATE POLICY own_read ON public.year_threshold_items FOR SELECT TO authenticated
  USING (user_id IN (
    SELECT id FROM public.user_profiles
    WHERE clerk_user_id = public.app_current_clerk_user_id()
  ));

DROP TRIGGER IF EXISTS trg_year_threshold_items_updated_at ON public.year_threshold_items;
CREATE TRIGGER trg_year_threshold_items_updated_at
  BEFORE UPDATE ON public.year_threshold_items
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

COMMIT;

-- =============================================================================
-- ROLLBACK (manual)
-- =============================================================================
-- BEGIN;
-- DROP TABLE IF EXISTS public.year_threshold_items;
-- UPDATE public.goal_year_choices SET choice = 'release' WHERE choice = 'complete';
-- ALTER TABLE public.goal_year_choices DROP CONSTRAINT IF EXISTS goal_year_choices_choice_check;
-- ALTER TABLE public.goal_year_choices
--   ADD CONSTRAINT goal_year_choices_choice_check CHECK (choice IN ('carry', 'reshape', 'release'));
-- COMMIT;
