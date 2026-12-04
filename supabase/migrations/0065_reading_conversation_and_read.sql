-- ============================================================
-- 0065_reading_conversation_and_read.sql
--
-- Bring in a reading, second shape. The conversation is kept as it
-- happened, cleaned of the other app's interface text and split into
-- turns, but never reworded. Kairos then gives its own read of the
-- moment (the cards against the member's chart, that day's sky and
-- their Blueprint week).
--
-- * imported_conversation: [{ "role": "member" | "other" | "unknown",
--   "text": "..." }], the cleaned turns. imported_transcript keeps
--   the original paste.
-- * kairos_read: Kairos's read, in Kairos's voice. Null until made.
-- * imported_reading (0064) is no longer written; it stays for any
--   row that has it.
-- ============================================================

ALTER TABLE public.journal_entries
  ADD COLUMN IF NOT EXISTS imported_conversation JSONB,
  ADD COLUMN IF NOT EXISTS kairos_read TEXT,
  ADD COLUMN IF NOT EXISTS kairos_read_at TIMESTAMPTZ;

ALTER TABLE public.journal_entries
  DROP CONSTRAINT IF EXISTS journal_entries_imported_conversation_array,
  ADD CONSTRAINT journal_entries_imported_conversation_array
    CHECK (imported_conversation IS NULL OR jsonb_typeof(imported_conversation) = 'array'),
  DROP CONSTRAINT IF EXISTS journal_entries_kairos_read_length,
  ADD CONSTRAINT journal_entries_kairos_read_length
    CHECK (kairos_read IS NULL OR char_length(kairos_read) <= 6000);
