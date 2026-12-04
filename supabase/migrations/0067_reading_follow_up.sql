-- A reading the member is waiting on: what they expect to hear about, and
-- roughly when. Today asks on that day how it went; the answer is kept with
-- the reading in the member's own words.

ALTER TABLE public.journal_entries
  ADD COLUMN IF NOT EXISTS follow_up_about TEXT
    CHECK (follow_up_about IS NULL OR char_length(follow_up_about) <= 200),
  ADD COLUMN IF NOT EXISTS follow_up_on DATE,
  ADD COLUMN IF NOT EXISTS follow_up_outcome TEXT
    CHECK (follow_up_outcome IS NULL OR char_length(follow_up_outcome) <= 4000),
  ADD COLUMN IF NOT EXISTS follow_up_closed_at TIMESTAMPTZ;

-- Today looks for open follow-ups that are due.
CREATE INDEX IF NOT EXISTS journal_entries_open_follow_up_idx
  ON public.journal_entries (user_id, follow_up_on)
  WHERE follow_up_on IS NOT NULL AND follow_up_closed_at IS NULL;
