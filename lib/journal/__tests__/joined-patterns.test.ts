/**
 * What the composer says an entry joined.
 * Run: npx tsx --test lib/journal/__tests__/joined-patterns.test.ts
 */

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import type { SplittableRow } from '../../insights/backdrop'
import { joinedPatterns } from '../joined-patterns'

const row = (id: string, type: string, key: string, sample_size: number): SplittableRow => ({
  id, pattern_type: type, pattern_key: key, sample_size,
})

describe('joinedPatterns', () => {
  it('marks the pattern this entry made, those it joined, and those still forming', () => {
    const result = joinedPatterns(
      [
        row('a', 'lunar_sign', 'Scorpio', 2),
        row('b', 'lunar_phase', 'Waning Crescent', 9),
        row('c', 'retrograde', 'Mercury', 4),
      ],
      new Set(),
    )
    assert.deepEqual(result.map((p) => [p.id, p.status, p.count]), [
      ['c', 'surfaced', 4],
      ['b', 'established', 9],
      ['a', 'forming', 2],
    ])
    assert.equal(result[0].label, 'Mercury retrograde')
  })

  it('leaves out a sky with only this entry under it', () => {
    assert.deepEqual(joinedPatterns([row('a', 'lunar_sign', 'Leo', 1)], new Set()), [])
  })

  it('counts a slow transit only when the entry was written near exact', () => {
    const rows = [row('s', 'aspect', 'Saturn:square:Sun', 5)]
    assert.deepEqual(joinedPatterns(rows, new Set()), [])
    assert.equal(joinedPatterns(rows, new Set(['Saturn:square:Sun'])).length, 1)
  })
})
