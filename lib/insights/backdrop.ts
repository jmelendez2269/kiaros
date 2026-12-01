/**
 * Separates the long sky from the patterns. Slow planets stay in orb of a
 * natal point for months, so every entry in that stretch is "written under"
 * them; and any sky present on (nearly) every entry says nothing about when
 * the member writes. Those become the backdrop; the patterns keep only skies
 * that come and go. Pure, so it is unit-testable.
 */

/** Transiting bodies that hold an aspect to a natal point for weeks to months. */
export const SLOW_PLANETS: ReadonlySet<string> = new Set(['Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto', 'Chiron', 'NorthNode'])

/** A slow transit counts an entry only when it was written this close to exact (degrees). */
export const NEAR_EXACT_ORB = 1

/** Entries near exact before a slow transit is called a pattern. */
export const MIN_NEAR_EXACT_ENTRIES = 2

/** A sky on this share of the member's entries or more is the backdrop, not a pattern. */
export const BACKDROP_SHARE = 0.9

/** Below this many entries the share rule stays off: two entries under one moon are not a backdrop. */
export const BACKDROP_MIN_ENTRIES = 5

/** How many evidence entries a pattern row carries (matches refresh_user_pattern_insight). */
const EVIDENCE_LIMIT = 3

export interface NearExactEntry {
  entry_id: string
  entry_date: string
  title: string | null
}

export interface SplittableRow {
  id: string
  pattern_type: string
  pattern_key: string
  sample_size: number
  evidence?: unknown
  first_seen?: string | null
  last_seen?: string | null
}

export interface BackdropSky {
  id: string
  type: string
  key: string
  /** Entries written while this sky was overhead. */
  count: number
  /** Entries that allow Insights use: what `count` is out of. */
  of: number
  /** For slow transits: entries written within NEAR_EXACT_ORB of exact. */
  nearExact: number | null
}

export function isSlowAspect(type: string, key: string): boolean {
  return type === 'aspect' && SLOW_PLANETS.has(key.split(':')[0] ?? '')
}

function isBackdropShare(count: number, of: number): boolean {
  return of >= BACKDROP_MIN_ENTRIES && count / of >= BACKDROP_SHARE
}

const byStrength = (a: SplittableRow, b: SplittableRow) =>
  b.sample_size - a.sample_size || (b.last_seen ?? '').localeCompare(a.last_seen ?? '') || a.pattern_key.localeCompare(b.pattern_key)

/**
 * `includedEntries` is the member's entries that allow Insights use (what
 * sample sizes are counted from). `nearExact` holds, per slow aspect key,
 * the entries written within NEAR_EXACT_ORB of exact.
 *
 * A slow transit with enough near-exact entries stays a pattern, counted
 * and evidenced by those entries only. Patterns come back strongest first.
 */
export function splitBackdrop<T extends SplittableRow>(
  rows: T[],
  ctx: { includedEntries: number; nearExact: Map<string, NearExactEntry[]> },
): { patterns: T[]; backdrop: BackdropSky[] } {
  const patterns: T[] = []
  const backdrop: BackdropSky[] = []
  const of = ctx.includedEntries

  for (const row of rows) {
    const toBackdrop = (nearExact: number | null) =>
      backdrop.push({ id: row.id, type: row.pattern_type, key: row.pattern_key, count: row.sample_size, of, nearExact })

    if (isSlowAspect(row.pattern_type, row.pattern_key)) {
      const near = [...(ctx.nearExact.get(row.pattern_key) ?? [])].sort((a, b) => b.entry_date.localeCompare(a.entry_date))
      if (near.length < MIN_NEAR_EXACT_ENTRIES || isBackdropShare(near.length, of)) {
        toBackdrop(near.length)
        continue
      }
      patterns.push({
        ...row,
        sample_size: near.length,
        evidence: near.slice(0, EVIDENCE_LIMIT),
        first_seen: near[near.length - 1].entry_date,
        last_seen: near[0].entry_date,
      } as T)
      continue
    }

    if (isBackdropShare(row.sample_size, of)) {
      toBackdrop(null)
      continue
    }
    patterns.push(row)
  }

  patterns.sort(byStrength)
  backdrop.sort((a, b) => b.count - a.count || a.key.localeCompare(b.key))
  return { patterns, backdrop }
}
