/**
 * Which patterns show as new.
 * Run: npx tsx --test lib/insights/__tests__/pattern-opens.test.ts
 */

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { newPatterns, skyKey } from '../pattern-opens'

const p = (id: string, key: string, sample_size: number) => ({ id, pattern_type: 'lunar_sign', pattern_key: key, sample_size })

describe('newPatterns', () => {
  it('is the established patterns whose sky has not been opened', () => {
    const rows = [p('a', 'Leo', 5), p('b', 'Virgo', 4), p('c', 'Libra', 3)]
    const opened = new Set([skyKey('lunar_sign', 'Leo')])
    assert.deepEqual(newPatterns(rows, opened).map((r) => r.id), ['b'])
  })

  it('calls nothing new when the opened set could not be read', () => {
    assert.deepEqual(newPatterns([p('a', 'Leo', 9)], null), [])
  })

  it('survives a rebuilt row: the sky, not the row id, is what was opened', () => {
    const opened = new Set([skyKey('lunar_sign', 'Leo')])
    assert.deepEqual(newPatterns([p('rebuilt-id', 'Leo', 6)], opened), [])
  })
})
