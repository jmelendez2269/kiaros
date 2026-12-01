/**
 * Approved courses that run into a plan year, for the Blueprint prompt.
 * Run: npx tsx --test lib/blueprint/__tests__/courses-for-year.test.ts
 */

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { coursesForPlanYear, coursesToPromptText } from '../courses-for-year'

const row = (title: string, start_date: string | null, duration_weeks: number, status = 'approved') => ({ title, topic: 'Topic', start_date, duration_weeks, weekly_hours: 4, status })

describe('coursesForPlanYear', () => {
  it('keeps courses that overlap the year, in date order, with their end dates', () => {
    const got = coursesForPlanYear([
      row('Spring', '2027-03-01', 8),
      row('Carried over', '2026-11-30', 8),
      row('Ended', '2026-06-01', 4),
      row('Unscheduled', null, 6),
      row('Draft', '2027-02-01', 4, 'draft'),
      row('Resting', '2027-05-03', 4, 'paused'),
    ], 2027)
    assert.deepEqual(got.map((c) => [c.title, c.from, c.to, c.paused]), [
      ['Carried over', '2026-11-30', '2027-01-24', false],
      ['Spring', '2027-03-01', '2027-04-25', false],
      ['Resting', '2027-05-03', '2027-05-30', true],
    ])
  })

  it('writes nothing when there are no courses', () => {
    assert.equal(coursesToPromptText([]), null)
    assert.match(coursesToPromptText(coursesForPlanYear([row('Spring', '2027-03-01', 8)], 2027))!, /"Spring" \(Topic\): 2027-03-01 to 2027-04-25, about 4 h a week/)
  })
})
