/**
 * Which patterns a just-saved entry joined. Pure, so it is unit-testable;
 * the reads live in entry-service.
 */

import { isSlowAspect, type SplittableRow } from '@/lib/insights/backdrop'
import { patternTitle } from '@/lib/insights/pattern-sky'
import { ESTABLISHED_PATTERN_MIN_SAMPLE, type JoinedPattern } from './pattern-discoveries'

const STATUS_ORDER: Record<JoinedPattern['status'], number> = { surfaced: 0, established: 1, forming: 2 }

/**
 * `rows` are the refreshed pattern rows for this entry's skies, already split
 * from the backdrop (so slow transits are counted by near-exact entries only).
 * `nearExactSlowKeys` are the slow aspects this entry was written near exact:
 * a slow transit the entry was not near exact for did not gain it as a star.
 * A sky with only this entry under it is not shown.
 */
export function joinedPatterns(rows: SplittableRow[], nearExactSlowKeys: ReadonlySet<string>): JoinedPattern[] {
  return rows
    .filter((row) => !isSlowAspect(row.pattern_type, row.pattern_key) || nearExactSlowKeys.has(row.pattern_key))
    .filter((row) => row.sample_size >= 2)
    .map((row): JoinedPattern => ({
      id: row.id,
      label: patternTitle(row.pattern_type, row.pattern_key),
      count: row.sample_size,
      status:
        row.sample_size === ESTABLISHED_PATTERN_MIN_SAMPLE
          ? 'surfaced'
          : row.sample_size > ESTABLISHED_PATTERN_MIN_SAMPLE
            ? 'established'
            : 'forming',
    }))
    .sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || b.count - a.count || a.label.localeCompare(b.label))
}
