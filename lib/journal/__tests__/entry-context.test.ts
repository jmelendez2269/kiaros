/**
 * The context a journal entry was written in, read back from transit_context.
 * Run: npx tsx --test lib/journal/__tests__/entry-context.test.ts
 */

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { countByArea, entryContext, entryContextLabel } from '../entry-context'

describe('entryContext', () => {
  it('reads the area, week and theme the composer saved, beside the sky', () => {
    const saved = { area: 'Career', week: 12, theme: 'Plant the flag', prompt: 'What is ready?', date: '2026-03-20', moon: { sign: 'Leo' } }
    assert.deepEqual(entryContext(saved), { area: 'Career', week: 12, theme: 'Plant the flag' })
  })

  it('reads nothing from an entry written without context, or from anything unexpected', () => {
    for (const raw of [null, undefined, 'x', 3, [], { date: '2026-03-20', moon: {} }, { area: '   ', week: 0 }, { week: 1.5 }]) {
      assert.deepEqual(entryContext(raw), { area: null, week: null, theme: null })
    }
  })
})

describe('entryContextLabel', () => {
  it('names the area and week when there are both', () => {
    assert.equal(entryContextLabel({ area: 'Study', week: 4, theme: null }), 'Study · week 4')
    assert.equal(entryContextLabel({ area: 'Study', week: null, theme: 'x' }), 'Study')
    assert.equal(entryContextLabel({ area: null, week: 9, theme: null }), 'Week 9')
    assert.equal(entryContextLabel({ area: null, week: null, theme: 'x' }), null)
  })
})

describe('countByArea', () => {
  it('counts entries per area, most first, leaving out entries with none', () => {
    const rows = [{ area: 'Career' }, { area: 'Study' }, { area: 'Career' }, null, { date: '2026-01-01' }, { area: 'Body' }]
    assert.deepEqual(countByArea(rows), [{ area: 'Career', count: 2 }, { area: 'Body', count: 1 }, { area: 'Study', count: 1 }])
  })
})
