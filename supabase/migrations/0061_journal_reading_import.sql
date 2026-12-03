-- ============================================================
-- 0061_journal_reading_import.sql
--
-- "Bring in a reading": a member pastes a conversation they had
-- elsewhere (ChatGPT, another AI, a human reader) and adds a photo
-- of the spread. It becomes a journal entry like any other.
--
-- The entry body holds only the member's own words (the question,
-- the cards, what they felt, what they decided). What the other
-- source said is kept apart in imported_reading, and the full
-- conversation in imported_transcript, so reflections, patterns and
-- Stelloquy never read another voice as the member's own. Nothing
-- reads these two columns into a prompt.
--
-- Photos go in a private bucket under <clerk user id>/..., readable
-- and writable only by their owner. The Clerk user.deleted webhook
-- removes a member's folder.
-- ============================================================

ALTER TABLE public.journal_entries
  ADD COLUMN IF NOT EXISTS entry_source TEXT NOT NULL DEFAULT 'written',
  ADD COLUMN IF NOT EXISTS imported_from TEXT,
  ADD COLUMN IF NOT EXISTS imported_reading TEXT,
  ADD COLUMN IF NOT EXISTS imported_transcript TEXT,
  ADD COLUMN IF NOT EXISTS tarot_cards JSONB;

ALTER TABLE public.journal_entries
  DROP CONSTRAINT IF EXISTS journal_entries_entry_source_check,
  ADD CONSTRAINT journal_entries_entry_source_check
    CHECK (entry_source IN ('written', 'reading_import')),
  DROP CONSTRAINT IF EXISTS journal_entries_imported_from_check,
  ADD CONSTRAINT journal_entries_imported_from_check
    CHECK (imported_from IS NULL OR imported_from IN ('chatgpt', 'other_ai', 'reader', 'other')),
  DROP CONSTRAINT IF EXISTS journal_entries_imported_reading_length,
  ADD CONSTRAINT journal_entries_imported_reading_length
    CHECK (imported_reading IS NULL OR char_length(imported_reading) <= 4000),
  DROP CONSTRAINT IF EXISTS journal_entries_imported_transcript_length,
  ADD CONSTRAINT journal_entries_imported_transcript_length
    CHECK (imported_transcript IS NULL OR char_length(imported_transcript) <= 60000),
  DROP CONSTRAINT IF EXISTS journal_entries_tarot_cards_array,
  ADD CONSTRAINT journal_entries_tarot_cards_array
    CHECK (tarot_cards IS NULL OR jsonb_typeof(tarot_cards) = 'array');

-- ------------------------------------------------------------
-- Photos attached to a journal entry
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.journal_entry_attachments (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  journal_entry_id UUID NOT NULL REFERENCES public.journal_entries(id) ON DELETE CASCADE,
  storage_path     TEXT NOT NULL UNIQUE,
  mime_type        TEXT NOT NULL CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp')),
  byte_size        INTEGER NOT NULL CHECK (byte_size > 0 AND byte_size <= 5242880),
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_journal_entry_attachments_entry
  ON public.journal_entry_attachments (journal_entry_id);

ALTER TABLE public.journal_entry_attachments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "own_journal_attachments" ON public.journal_entry_attachments;
CREATE POLICY "own_journal_attachments" ON public.journal_entry_attachments FOR ALL
  USING (user_id = (
    SELECT id FROM public.user_profiles
    WHERE clerk_user_id = public.app_current_clerk_user_id()
  ))
  WITH CHECK (
    user_id = (
      SELECT id FROM public.user_profiles
      WHERE clerk_user_id = public.app_current_clerk_user_id()
    )
    AND journal_entry_id IN (
      SELECT je.id FROM public.journal_entries je WHERE je.user_id = journal_entry_attachments.user_id
    )
  );

-- ------------------------------------------------------------
-- Private bucket: <clerk user id>/<entry id>/<file>
-- ------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'journal-photos',
  'journal-photos',
  false,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp']::text[]
)
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "journal_photos_owner_select" ON storage.objects;
CREATE POLICY "journal_photos_owner_select" ON storage.objects FOR SELECT
  USING (
    bucket_id = 'journal-photos'
    AND (storage.foldername(name))[1] = public.app_current_clerk_user_id()
  );

DROP POLICY IF EXISTS "journal_photos_owner_insert" ON storage.objects;
CREATE POLICY "journal_photos_owner_insert" ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'journal-photos'
    AND (storage.foldername(name))[1] = public.app_current_clerk_user_id()
  );

DROP POLICY IF EXISTS "journal_photos_owner_delete" ON storage.objects;
CREATE POLICY "journal_photos_owner_delete" ON storage.objects FOR DELETE
  USING (
    bucket_id = 'journal-photos'
    AND (storage.foldername(name))[1] = public.app_current_clerk_user_id()
  );
