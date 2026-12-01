import 'server-only'

import type { SupabaseClient } from '@supabase/supabase-js'
import { isSlowAspect, NEAR_EXACT_ORB, splitBackdrop, type BackdropSky, type NearExactEntry, type SplittableRow } from './backdrop'

/**
 * Splits the member's pattern rows into patterns and the long sky behind
 * them (see ./backdrop). Reads which entries allow Insights use and, for slow
 * transits, which of those were written near exact. If either read fails the
 * rows come back unchanged, as before this split existed.
 */
export async function separateBackdrop<T extends SplittableRow>(
  supabase: SupabaseClient,
  profileId: string | null | undefined,
  rows: T[],
): Promise<{ patterns: T[]; backdrop: BackdropSky[] }> {
  if (!profileId || rows.length === 0) return { patterns: rows, backdrop: [] }

  const slowKeys = [...new Set(rows.filter((r) => isSlowAspect(r.pattern_type, r.pattern_key)).map((r) => r.pattern_key))]

  const [countRes, nearRes] = await Promise.all([
    supabase
      .from('journal_entries')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', profileId)
      .eq('include_in_insights', true),
    slowKeys.length
      ? supabase
          .from('journal_entry_aspects')
          .select('aspect_key, journal_entry_id, entry_date, journal_entries!inner(title, include_in_insights)')
          .eq('user_id', profileId)
          .in('aspect_key', slowKeys)
          .lte('orb', NEAR_EXACT_ORB)
          .eq('journal_entries.include_in_insights', true)
      : Promise.resolve({ data: [], error: null }),
  ])

  if (countRes.error || nearRes.error) return { patterns: rows, backdrop: [] }

  const nearExact = new Map<string, NearExactEntry[]>()
  const seen = new Set<string>()
  for (const raw of (nearRes.data ?? []) as Array<Record<string, unknown>>) {
    const key = typeof raw.aspect_key === 'string' ? raw.aspect_key : null
    const entryId = typeof raw.journal_entry_id === 'string' ? raw.journal_entry_id : null
    const entryDate = typeof raw.entry_date === 'string' ? raw.entry_date : null
    if (!key || !entryId || !entryDate || seen.has(`${key}|${entryId}`)) continue
    seen.add(`${key}|${entryId}`)
    const joined = raw.journal_entries as { title?: unknown } | Array<{ title?: unknown }> | null
    const title = (Array.isArray(joined) ? joined[0]?.title : joined?.title) ?? null
    const list = nearExact.get(key) ?? []
    list.push({ entry_id: entryId, entry_date: entryDate, title: typeof title === 'string' ? title : null })
    nearExact.set(key, list)
  }

  return splitBackdrop(rows, { includedEntries: countRes.count ?? 0, nearExact })
}
