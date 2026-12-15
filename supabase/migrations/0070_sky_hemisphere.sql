-- ============================================================
-- 0070_sky_hemisphere.sql
--
-- Which hemisphere's seasons tint the sky banner on Today, kept on
-- the account so it follows the member across devices.
--
--   'north' / 'south' : the member chose.
--   NULL              : not chosen; Today follows the planner
--                       location's latitude (planner, else birth).
--
-- Written through the service role (/api/profile/sky-hemisphere).
-- ============================================================

BEGIN;

ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS sky_hemisphere text;

ALTER TABLE public.user_profiles DROP CONSTRAINT IF EXISTS user_profiles_sky_hemisphere_check;
ALTER TABLE public.user_profiles
  ADD CONSTRAINT user_profiles_sky_hemisphere_check
  CHECK (sky_hemisphere IS NULL OR sky_hemisphere IN ('north', 'south'));

COMMENT ON COLUMN public.user_profiles.sky_hemisphere IS
  'Seasons for the Today sky banner: north, south, or NULL to follow the planner location''s latitude.';

COMMIT;
