-- ============================================================
-- 0069_forecast_moment_takes.sql
--
-- A followed forecast's moments now follow the astrologer's own topics,
-- each with a short note of their take (one or two sentences, credited
-- to them in the app and always beside the link back to the video).
-- The moment's title becomes the topic in their framing; cycle_id still
-- links a sky event from our own tables when the topic is about one.
--
-- Still private to the member, and still no transcripts are stored:
-- only these short takes.
-- ============================================================

BEGIN;

ALTER TABLE public.forecast_moments
  ADD COLUMN IF NOT EXISTS take TEXT CHECK (take IS NULL OR char_length(take) <= 600);

COMMENT ON COLUMN public.forecast_moments.take IS
  'A one-or-two-sentence gist of the astrologer''s take on this topic, from a transcript the member pasted. Null for moments the member marked.';

COMMIT;

-- =============================================================================
-- ROLLBACK (manual)
-- =============================================================================
-- ALTER TABLE public.forecast_moments DROP COLUMN IF EXISTS take;
