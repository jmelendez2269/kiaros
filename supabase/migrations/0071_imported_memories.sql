-- ============================================================
-- 0071_imported_memories.sql
--
-- Memories a member brings over from ChatGPT (paste-in import).
--
-- * Kept apart from journal_entries on purpose: imported facts have no
--   sky stamp or mood, and must not trigger reflection invalidation or
--   journal pattern synthesis.
-- * The pasted text itself is never stored. Only facts the member keeps
--   after review are written.
-- * Stelloquy reads a fact only while include_in_stelloquy = true.
-- * Writes go through API routes (service role) after Clerk auth. Browser
--   roles can only read their own rows.
-- * `chatgpt_export` and the dated columns are reserved for the later
--   deep import; paste-in leaves them null.
-- ============================================================

CREATE TABLE public.memory_imports (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  source      TEXT NOT NULL CHECK (source IN ('chatgpt_paste', 'chatgpt_export')),
  item_count  INT  NOT NULL DEFAULT 0 CHECK (item_count >= 0),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_memory_imports_user ON public.memory_imports (user_id, created_at DESC);

CREATE TABLE public.imported_memories (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id               UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  import_id             UUID NOT NULL REFERENCES public.memory_imports(id) ON DELETE CASCADE,
  body                  TEXT NOT NULL CHECK (char_length(btrim(body)) BETWEEN 1 AND 600),
  category              TEXT NOT NULL CHECK (category IN
                          ('identity','relationships','work','health','goals','preferences','spiritual','other')),
  sensitive             BOOLEAN NOT NULL DEFAULT false,
  occurred_on           DATE,
  date_precision        TEXT CHECK (date_precision IN ('day','month','year')),
  include_in_stelloquy  BOOLEAN NOT NULL DEFAULT false,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT imported_memories_date_pair
    CHECK ((occurred_on IS NULL) = (date_precision IS NULL))
);

CREATE INDEX idx_imported_memories_user ON public.imported_memories (user_id, created_at DESC);

-- Full-text index limited to facts the member has included for Stelloquy.
CREATE INDEX imported_memories_recall_search
  ON public.imported_memories
  USING GIN (to_tsvector('english', body))
  WHERE include_in_stelloquy = true;

-- RLS: own-row reads for browser roles; all writes through the service role.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['memory_imports','imported_memories'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon, authenticated', t);
    EXECUTE format('GRANT ALL ON public.%I TO service_role', t);
    EXECUTE format('GRANT SELECT ON public.%I TO authenticated', t);
    EXECUTE format(
      'CREATE POLICY own_read ON public.%I FOR SELECT TO authenticated USING (user_id IN (SELECT id FROM public.user_profiles WHERE clerk_user_id = public.app_current_clerk_user_id()))',
      t
    );
  END LOOP;
END $$;

-- Recall for Stelloquy, same ranking shape as recall_journal_memories (0047).
CREATE OR REPLACE FUNCTION public.recall_imported_memories(p_user_id uuid, p_query text)
RETURNS TABLE(id uuid, body text, category text, occurred_on date, created_at timestamptz, score real)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT m.id, m.body, m.category, m.occurred_on, m.created_at,
    ts_rank_cd(to_tsvector('english', m.body), websearch_to_tsquery('english', left(p_query, 1000)))::real
  FROM imported_memories m
  WHERE m.user_id = p_user_id
    AND m.include_in_stelloquy = true
    AND to_tsvector('english', m.body) @@ websearch_to_tsquery('english', left(p_query, 1000))
  ORDER BY 6 DESC, m.created_at DESC, m.id
  LIMIT 6;
$$;

-- See 0050: REVOKE FROM PUBLIC alone leaves anon/authenticated EXECUTE in place.
REVOKE ALL ON FUNCTION public.recall_imported_memories(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.recall_imported_memories(uuid, text) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.recall_imported_memories(uuid, text) TO service_role;
