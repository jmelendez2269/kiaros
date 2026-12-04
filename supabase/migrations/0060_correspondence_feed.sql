-- ============================================================
-- 0060_correspondence_feed.sql
--
-- Kairos's copy of the approved Prismarium correspondences it can
-- show (colour, stone, herb, metal, celebration), refreshed by the
-- daily sync job (/api/cron/correspondences) from Prismarium's
-- feed (GET /api/feeds/correspondences). Prismarium stays the
-- source of truth; Kairos shows only a name, a short teaser and
-- cautions, and links to the full entry in Prismarium.
--
-- Not user data. Written and read only through the service role
-- (the sync job and server loaders), so RLS is on with no policies.
-- Plan: docs/planning/sky-timing-almanac-plan.md (Phase 1b).
-- ============================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.correspondence_feed (
  id                 UUID PRIMARY KEY,               -- Prismarium correspondences.id
  slug               TEXT NOT NULL,
  name               TEXT NOT NULL,
  category           TEXT NOT NULL,                  -- Prismarium category (stone, herb_garden, ...)
  bucket             TEXT NOT NULL
                       CHECK (bucket IN ('colour', 'stone', 'herb', 'metal', 'celebration')),
  type_label         TEXT,
  teaser             TEXT NOT NULL DEFAULT ''
                       CHECK (char_length(teaser) <= 160),
  cautions           JSONB NOT NULL DEFAULT '[]'::JSONB,  -- [{ kind, text }]
  planets            TEXT[] NOT NULL DEFAULT '{}',
  signs              TEXT[] NOT NULL DEFAULT '{}',
  elements           TEXT[] NOT NULL DEFAULT '{}',
  intentions         TEXT[] NOT NULL DEFAULT '{}',   -- Prismarium intention slugs
  festival           TEXT,                           -- sabbat name for celebrations
  entry_url          TEXT NOT NULL,
  source_updated_at  TIMESTAMPTZ NOT NULL,           -- Prismarium updated_at (feed cursor)
  synced_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_correspondence_feed_bucket ON public.correspondence_feed (bucket);
CREATE INDEX IF NOT EXISTS idx_correspondence_feed_planets ON public.correspondence_feed USING GIN (planets);
CREATE INDEX IF NOT EXISTS idx_correspondence_feed_signs ON public.correspondence_feed USING GIN (signs);
CREATE INDEX IF NOT EXISTS idx_correspondence_feed_intentions ON public.correspondence_feed USING GIN (intentions);
CREATE INDEX IF NOT EXISTS idx_correspondence_feed_festival ON public.correspondence_feed (festival) WHERE festival IS NOT NULL;

ALTER TABLE public.correspondence_feed ENABLE ROW LEVEL SECURITY;

-- One row: where the incremental sync got to, and how the last run went.
CREATE TABLE IF NOT EXISTS public.correspondence_feed_sync (
  id                 SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  synced_through     TIMESTAMPTZ,                    -- next run's `since`
  last_full_sync_at  TIMESTAMPTZ,                    -- last run that swept removed entries
  last_success_at    TIMESTAMPTZ,
  last_error         TEXT,
  last_error_at      TIMESTAMPTZ,
  last_item_count    INTEGER,
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.correspondence_feed_sync ENABLE ROW LEVEL SECURITY;

INSERT INTO public.correspondence_feed_sync (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

COMMIT;
