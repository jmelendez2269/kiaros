/**
 * Last year as the member told it, for the Blueprint prompt.
 * Run: npx tsx --test lib/ai/__tests__/blueprint-prior-year.test.ts
 */
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { priorYearAnswersToText } from '../blueprint-system-prompt'

describe('priorYearAnswersToText', () => {
  it('names months and words in their own terms', () => {
    const text = priorYearAnswersToText({ year: 2026, bestMonth: '2026-06', hardestMonth: '2026-02', words: ['Rest', 'Home'], transitTitle: 'Pluto squares your Moon', resonance: 'not_sure' })!
    assert.match(text, /Three words for 2026: Rest, Home/)
    assert.match(text, /felt best: June/)
    assert.match(text, /felt hardest: February/)
    assert.match(text, /Pluto squares your Moon rang true for them: not sure/)
  })
  it('says nothing when nothing was told', () => {
    assert.equal(priorYearAnswersToText({ year: 2026, bestMonth: null, hardestMonth: null, words: [], transitTitle: null, resonance: null }), null)
  })
})
