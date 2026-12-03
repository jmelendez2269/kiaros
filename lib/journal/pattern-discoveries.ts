export const ESTABLISHED_PATTERN_MIN_SAMPLE = 4

/**
 * A pattern a just-saved entry was written under, as the composer shows it.
 * Names and counts only, never readings, so it is safe for every member.
 */
export type JoinedPattern = {
  id: string
  label: string
  /** Entries under this sky now, the new one included. */
  count: number
  /** surfaced: this entry made it a pattern. established: it joined one. forming: not a pattern yet. */
  status: 'surfaced' | 'established' | 'forming'
}

export function formatPatternLabel(patternType: string, patternKey: string): string {
  if (patternType === 'aspect') return patternKey.split(':').join(' ')
  if (patternType === 'lunar_phase') return `${patternKey} Moon`
  if (patternType === 'lunar_sign') return `Moon in ${patternKey}`
  if (patternType === 'retrograde') return `${patternKey} retrograde`
  return patternKey
}
