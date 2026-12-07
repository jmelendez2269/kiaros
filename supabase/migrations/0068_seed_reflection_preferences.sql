-- 0068_seed_reflection_preferences.sql
--
-- Blueprint generation used to read reflection_preferences and then call
-- save_reflection_preferences with what it read. A member who saved new choices
-- in Reflections between those two steps could have their older choices put
-- back (and their prepared reflections invalidated).
--
-- seed_reflection_preferences does the check and the write under one row lock.
-- It only fills in defaults for a member with no timezone yet (a first-time
-- seed): the given timezone, automatic on, goals included. A member who already
-- has a timezone is left exactly as they are. Members' own saves still go
-- through save_reflection_preferences.

BEGIN;

CREATE OR REPLACE FUNCTION public.seed_reflection_preferences(p_user_id uuid, p_timezone text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE pref reflection_preferences;
BEGIN
  IF NOT EXISTS(SELECT 1 FROM pg_timezone_names WHERE name=p_timezone) THEN RAISE EXCEPTION 'invalid_timezone'; END IF;
  INSERT INTO reflection_preferences(user_id) VALUES(p_user_id) ON CONFLICT DO NOTHING;
  SELECT * INTO pref FROM reflection_preferences WHERE user_id=p_user_id FOR UPDATE;
  IF pref.timezone IS NOT NULL AND pref.timezone <> '' THEN RETURN; END IF;
  -- Same rule as save_reflection_preferences: a timezone or goals change invalidates.
  PERFORM invalidate_reflections(p_user_id);
  UPDATE reflection_preferences SET timezone=p_timezone,automatic=true,include_goals=true WHERE user_id=p_user_id;
END $$;

-- Service role only (see 0050: REVOKE FROM PUBLIC alone leaves anon/authenticated grants).
REVOKE EXECUTE ON FUNCTION public.seed_reflection_preferences(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.seed_reflection_preferences(uuid, text) TO service_role;

COMMIT;
