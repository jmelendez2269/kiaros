/**
 * Run: npx tsx --test lib/forecasts/__tests__/today.test.ts
 */

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { momentsForDay, momentsForToday } from '../today'

const m = (id: string, period_start: string, period_end: string) => ({ id, period_start, period_end })

describe('momentsForToday', () => {
  it('puts what starts this week first, then what is under way', () => {
    const got = momentsForToday(
      [
        m('long-retrograde', '2027-01-11', '2027-04-02'),
        m('ingress-friday', '2027-02-05', '2027-02-05'),
        m('eclipse-saturday', '2027-02-06', '2027-02-20'),
        m('next-month', '2027-03-01', '2027-03-31'),
        m('ended', '2026-12-01', '2027-01-31'),
        m('ends-soon', '2027-01-20', '2027-02-03'),
        m('whole-year-theme', '2027-01-01', '2027-12-31'),
      ],
      '2027-02-01',
      '2027-02-07',
    )
    assert.deepEqual(got.map((x) => x.id), ['ingress-friday', 'eclipse-saturday', 'ends-soon'])
  })
})

describe('momentsForDay', () => {
  it('keeps topics that cover the day and leaves whole-year themes off', () => {
    const got = momentsForDay(
      [
        m('covers', '2027-01-20', '2027-02-03'),
        m('starts-today', '2027-02-01', '2027-02-01'),
        m('later', '2027-02-05', '2027-02-05'),
        m('whole-year-theme', '2027-01-01', '2027-12-31'),
      ],
      '2027-02-01',
    )
    assert.deepEqual(got.map((x) => x.id), ['covers', 'starts-today'])
  })
})
