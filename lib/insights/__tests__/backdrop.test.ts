/**
 * The long sky: slow transits and always-on skies are kept out of the patterns.
 * Run: npx tsx --test lib/insights/__tests__/backdrop.test.ts
 */

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { splitBackdrop, type NearExactEntry, type SplittableRow } from '../backdrop'

const row = (id: string, type: string, key: string, sample_size: number): SplittableRow => ({
  id, pattern_type: type, pattern_key: key, sample_size, evidence: [], first_seen: '2026-01-01', last_seen: '2026-03-01',
})
const near = (...dates: string[]): NearExactEntry[] => dates.map((d, i) => ({ entry_id: `e${i}`, entry_date: d, title: null }))

describe('splitBackdrop', () => {
  it('moves a slow transit with no near-exact entries to the backdrop', () => {
    const { patterns, backdrop } = splitBackdrop([row('a', 'aspect', 'Saturn:square:Neptune', 10)], { includedEntries: 10, nearExact: new Map() })
    assert.equal(patterns.length, 0)
    assert.deepEqual(backdrop, [{ id: 'a', type: 'aspect', key: 'Saturn:square:Neptune', count: 10, of: 10, nearExact: 0 }])
  })

  it('keeps a slow transit written under near exact more than once, counted by those entries only', () => {
    const nearExact = new Map([['Neptune:trine:Mars', near('2026-02-03', '2026-02-10', '2026-01-20')]])
    const { patterns, backdrop } = splitBackdrop([row('a', 'aspect', 'Neptune:trine:Mars', 10)], { includedEntries: 10, nearExact })
    assert.equal(backdrop.length, 0)
    assert.equal(patterns[0].sample_size, 3)
    assert.equal(patterns[0].first_seen, '2026-01-20')
    assert.equal(patterns[0].last_seen, '2026-02-10')
    assert.deepEqual((patterns[0].evidence as NearExactEntry[]).map((e) => e.entry_date), ['2026-02-10', '2026-02-03', '2026-01-20'])
  })

  it('moves a single near-exact slow transit to the backdrop', () => {
    const nearExact = new Map([['Pluto:opposition:Venus', near('2026-02-03')]])
    const { backdrop } = splitBackdrop([row('a', 'aspect', 'Pluto:opposition:Venus', 8)], { includedEntries: 10, nearExact })
    assert.equal(backdrop[0].nearExact, 1)
  })

  it('keeps fast transits and moon skies as patterns', () => {
    const rows = [row('a', 'aspect', 'Mars:square:Sun', 3), row('b', 'lunar_phase', 'Waning Gibbous', 4), row('c', 'lunar_sign', 'Leo', 2)]
    const { patterns, backdrop } = splitBackdrop(rows, { includedEntries: 10, nearExact: new Map() })
    assert.deepEqual(patterns.map((p) => p.id), ['b', 'a', 'c'])
    assert.equal(backdrop.length, 0)
  })

  it('moves any sky on nearly every entry to the backdrop', () => {
    const rows = [row('a', 'retrograde', 'Pluto', 9), row('b', 'retrograde', 'Mercury', 8)]
    const { patterns, backdrop } = splitBackdrop(rows, { includedEntries: 10, nearExact: new Map() })
    assert.deepEqual(backdrop.map((b) => [b.id, b.nearExact]), [['a', null]])
    assert.deepEqual(patterns.map((p) => p.id), ['b'])
  })

  it('leaves the share rule off for a short journal', () => {
    const { patterns } = splitBackdrop([row('a', 'lunar_phase', 'Full Moon', 3)], { includedEntries: 3, nearExact: new Map() })
    assert.equal(patterns.length, 1)
  })
})
