/**
 * Correspondence feed contract: Prismarium → Kairos.
 *
 * Prismarium is the source of truth for correspondences. Kairos pulls a daily,
 * incremental feed of approved entries and shows only a name, a short teaser and
 * any cautions, then links to the full entry in Prismarium (a paid feature).
 *
 * Prismarium's endpoint (GET /api/feeds/correspondences) copies these types in
 * Phase 1b. Bump CORRESPONDENCE_FEED_VERSION on any breaking change and have the
 * Kairos sync job refuse a response whose `version` it doesn't know.
 *
 * Plan: docs/planning/sky-timing-almanac-plan.md (Phase 1b).
 */

export const CORRESPONDENCE_FEED_VERSION = 1 as const

/** Request header carrying the shared secret (env PRISMARIUM_FEED_SECRET on both sides). */
export const CORRESPONDENCE_FEED_SECRET_HEADER = 'x-prismarium-feed-secret' as const

/** Max items per page. Prismarium may return fewer. */
export const CORRESPONDENCE_FEED_PAGE_LIMIT = 500 as const

/** Teaser cap in characters (decision 11). Prismarium trims at a sentence or word boundary. */
export const CORRESPONDENCE_FEED_TEASER_MAX = 140 as const

/**
 * Prismarium `correspondences.category` values included in the feed (decision 12).
 * Deities and beings stay in Prismarium only.
 */
export const CORRESPONDENCE_FEED_CATEGORIES = [
  'stone',
  'herb_garden',
  'plant_misc',
  'tree',
  'metal',
  'color',
  'celebration',
] as const
export type CorrespondenceFeedCategory = (typeof CORRESPONDENCE_FEED_CATEGORIES)[number]

/** How Kairos groups categories for display (one pick per bucket on Today). */
export type CorrespondenceBucket = 'colour' | 'stone' | 'herb' | 'metal' | 'celebration'

export const CORRESPONDENCE_BUCKET_BY_CATEGORY: Record<CorrespondenceFeedCategory, CorrespondenceBucket> = {
  stone: 'stone',
  herb_garden: 'herb',
  plant_misc: 'herb',
  tree: 'herb',
  metal: 'metal',
  color: 'colour',
  celebration: 'celebration',
}

export type FeedPlanet =
  | 'Sun' | 'Moon' | 'Mercury' | 'Venus' | 'Mars' | 'Jupiter' | 'Saturn'
  | 'Uranus' | 'Neptune' | 'Pluto'

export type FeedSign =
  | 'Aries' | 'Taurus' | 'Gemini' | 'Cancer' | 'Leo' | 'Virgo'
  | 'Libra' | 'Scorpio' | 'Sagittarius' | 'Capricorn' | 'Aquarius' | 'Pisces'

export type FeedElement = 'Fire' | 'Earth' | 'Air' | 'Water' | 'Spirit'

/** Safety cautions Kairos must show next to an item, never hide. */
export type FeedCautionKind =
  | 'toxic_ingested'   // not to be eaten or drunk
  | 'pregnancy'        // avoid during pregnancy or breastfeeding
  | 'skin_contact'     // irritant, phototoxic, or dilute before skin use
  | 'smoke'            // burning or smudging needs airflow; respiratory caution
  | 'pets'             // harmful to cats, dogs or other animals
  | 'fire'             // open flame
  | 'protected_species'// endangered, CITES-listed, or ethically sourced only
  | 'other'

export interface FeedCaution {
  kind: FeedCautionKind
  /** One plain sentence shown as-is, e.g. "Avoid during pregnancy." */
  text: string
}

export interface CorrespondenceFeedItem {
  /** Prismarium `correspondences.id` (uuid). Stable across renames. */
  id: string
  slug: string
  name: string
  category: CorrespondenceFeedCategory
  /** Prismarium entity type label, if any (e.g. "Quartz"). */
  typeLabel: string | null
  /**
   * First sentence of the approved description, at most CORRESPONDENCE_FEED_TEASER_MAX
   * characters. The only descriptive text Kairos shows; the narrative stays in Prismarium.
   */
  teaser: string
  cautions: FeedCaution[]
  /** From direct links and one-hop `correspondence_relationships`. Empty if none. */
  planets: FeedPlanet[]
  signs: FeedSign[]
  elements: FeedElement[]
  /** Canonical Prismarium `intentions.slug` values via `entity_intentions`. */
  intentions: string[]
  /** For celebrations: the festival's name as Kairos's wheel-of-year uses it (e.g. "Yule"). */
  festival: string | null
  /** Absolute URL of the entry, e.g. https://…/graph?type=correspondences&focus=<id>. */
  entryUrl: string
  /** ISO-8601. The cursor field. */
  updatedAt: string
  /** True when the entry was unapproved, merged or deleted; Kairos removes it. */
  removed: boolean
}

export interface CorrespondenceFeedQuery {
  /** ISO-8601; return items with updatedAt strictly after this. Omit for a full sync. */
  since?: string
  /** Opaque cursor from the previous page. */
  cursor?: string
  limit?: number
}

export interface CorrespondenceFeedPage {
  version: typeof CORRESPONDENCE_FEED_VERSION
  items: CorrespondenceFeedItem[]
  /** Present while more pages remain for this sync. */
  nextCursor: string | null
  /** Highest updatedAt in this sync; Kairos stores it as the next `since`. */
  syncedThrough: string | null
}
