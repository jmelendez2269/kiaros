/**
 * Which established patterns are new to the member: not yet opened on any
 * device (see user_pattern_opens). Pure helpers plus one read; the read
 * fails soft, so if the table is missing or unreadable nothing shows as new.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { ESTABLISHED_PATTERN_MIN_SAMPLE } from '@/lib/journal/pattern-discoveries'
import { patternTitle } from './pattern-sky'
import type { NewPatternCandidate } from './opened-patterns'
import type { Database } from '@/types/database'

export const skyKey = (type: string, key: string) => `${type}|${key}`

interface PatternLike {
  id: string
  pattern_type: string
  pattern_key: string
  sample_size: number
}

/** The sky keys the member has opened, or null if they could not be read. */
export async function loadOpenedSkies(
  supabase: SupabaseClient<Database>,
  profileId: string | null | undefined,
): Promise<Set<string> | null> {
  if (!profileId) return null
  const { data, error } = await supabase
    .from('user_pattern_opens')
    .select('pattern_type, pattern_key')
    .eq('user_id', profileId)
  if (error) {
    console.error('[pattern-opens] Could not read opened patterns:', error.message)
    return null
  }
  return new Set((data ?? []).map((row) => skyKey(row.pattern_type, row.pattern_key)))
}

/** Established patterns not yet opened. With no opened set, none are new. */
export function newPatterns<T extends PatternLike>(patterns: T[], opened: Set<string> | null): T[] {
  if (!opened) return []
  return patterns.filter(
    (p) => p.sample_size >= ESTABLISHED_PATTERN_MIN_SAMPLE && !opened.has(skyKey(p.pattern_type, p.pattern_key)),
  )
}

/** The new patterns as the "new patterns" list shows them: names and counts only. */
export function newPatternCandidates(patterns: PatternLike[], opened: Set<string> | null): NewPatternCandidate[] {
  return newPatterns(patterns, opened).map((p) => ({
    id: p.id,
    label: patternTitle(p.pattern_type, p.pattern_key),
    count: p.sample_size,
  }))
}
