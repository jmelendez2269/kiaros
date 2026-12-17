import type { Tables } from '@/types/database'

export const ESTABLISHED_PATTERN_MIN_SAMPLE = 4
export const PATTERN_DISCOVERY_CHECK_EVENT = 'kairos:check-pattern-discoveries'

export type PatternDiscovery = Pick<
  Tables<'user_pattern_insights'>,
  | 'id'
  | 'pattern_type'
  | 'pattern_key'
  | 'sample_size'
  | 'summary'
  | 'ai_summary'
  | 'updated_at'
>

export function formatPatternLabel(patternType: string, patternKey: string): string {
  if (patternType === 'aspect') return patternKey.split(':').join(' ')
  if (patternType === 'lunar_phase') return `${patternKey} Moon`
  if (patternType === 'lunar_sign') return `Moon in ${patternKey}`
  if (patternType === 'retrograde') return `${patternKey} retrograde`
  return patternKey
}

/** A sky pattern a just-saved entry was counted toward. */
export type TouchedPattern = {
  patternType: string
  patternKey: string
  label: string
  /** Entries in the pattern now, this one included. Null when the row could not be read back. */
  sampleSize: number | null
}

const NAMED_PATTERNS_IN_SUMMARY = 3

/**
 * One line for the save confirmation: how many sky patterns the entry joined,
 * the first few by name, and how many of them now have enough entries to read.
 * Returns null when the entry joined none (no sky for the date, or not
 * included in Insights).
 */
export function summarizeTouchedPatterns(patterns: TouchedPattern[]): string | null {
  if (patterns.length === 0) return null

  const named = patterns.slice(0, NAMED_PATTERNS_IN_SUMMARY).map((p) => p.label)
  const rest = patterns.length - named.length
  const list = rest > 0 ? `${named.join(', ')} and ${rest} more` : joinWithAnd(named)
  const noun = patterns.length === 1 ? 'sky pattern' : 'sky patterns'

  const established = patterns.filter(
    (p) => p.sampleSize !== null && p.sampleSize >= ESTABLISHED_PATTERN_MIN_SAMPLE,
  ).length
  let tail = ''
  if (established > 0 && established === patterns.length) {
    tail = patterns.length === 1 ? ' It has enough entries to read.' : ' All of them have enough entries to read.'
  } else if (established > 0) {
    tail = ` ${established} of them ${established === 1 ? 'has' : 'have'} enough entries to read.`
  }

  return `This entry joined ${patterns.length} ${noun}: ${list}.${tail}`
}

function joinWithAnd(items: string[]): string {
  if (items.length <= 1) return items.join('')
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`
}
