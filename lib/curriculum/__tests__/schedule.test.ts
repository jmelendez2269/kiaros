/**
 * Where a course's sessions land: by the Blueprint week's energy, reviews in
 * Mercury retrograde, a gentle daily cap, and re-flow.
 * Run: npx tsx --test lib/curriculum/__tests__/schedule.test.ts
 */

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { reflowCourse, scheduleCourse, type ScheduleSession } from '../schedule'

const s = (weekNumber: number, order: number, type: ScheduleSession['type'] = 'lesson', minutes = 45): ScheduleSession => ({ weekNumber, order, type, minutes })
const week = (n: number, energyType: 'push' | 'initiate' | 'reflect' | 'rest') => {
  const start = new Date(Date.UTC(2027, 0, 4 + (n - 1) * 7)).toISOString().slice(0, 10)
  const end = new Date(Date.UTC(2027, 0, 10 + (n - 1) * 7)).toISOString().slice(0, 10)
  return { startDate: start, endDate: end, energyType }
}
const dates = (slots: { date: string }[]) => slots.map((x) => x.date)

describe('scheduleCourse', () => {
  it('spreads a week over Monday to Friday when the Blueprint names no energy', () => {
    assert.deepEqual(dates(scheduleCourse({ sessions: [s(1, 1), s(1, 2), s(1, 3)], startDate: '2027-01-04', weeklyHours: 3 })), ['2027-01-04', '2027-01-06', '2027-01-08'])
  })

  it('gathers a push week into Monday to Thursday and spreads a rest week over all seven days', () => {
    const push = scheduleCourse({ sessions: [s(1, 1), s(1, 2), s(1, 3)], startDate: '2027-01-04', weeklyHours: 3, energyWeeks: [week(1, 'push')] })
    assert.deepEqual(dates(push), ['2027-01-04', '2027-01-06', '2027-01-07'])
    const rest = scheduleCourse({ sessions: [s(1, 1), s(1, 2), s(1, 3)], startDate: '2027-01-04', weeklyHours: 3, energyWeeks: [week(1, 'rest')] })
    assert.deepEqual(dates(rest), ['2027-01-04', '2027-01-07', '2027-01-10'])
  })

  it('moves a review onto a Mercury retrograde day without breaking the order', () => {
    const slots = scheduleCourse({ sessions: [s(1, 1), s(1, 2, 'review'), s(1, 3)], startDate: '2027-01-04', weeklyHours: 3, mercuryRetrograde: [{ start: '2027-01-07', end: '2027-01-20' }] })
    assert.deepEqual(dates(slots), ['2027-01-04', '2027-01-07', '2027-01-08'])
  })

  it('never lets a later session fall before an earlier one, even when there are more sessions than days', () => {
    const many = Array.from({ length: 6 }, (_, i) => s(1, i + 1, 'lesson', 20))
    const out = dates(scheduleCourse({ sessions: many, startDate: '2027-01-04', weeklyHours: 10, energyWeeks: [week(1, 'push')] }))
    assert.deepEqual(out, [...out].sort())
    assert.ok(out.every((d) => d >= '2027-01-04' && d <= '2027-01-10'))
  })

  it('keeps long sessions off the same day when the weekly hours leave room', () => {
    const out = dates(scheduleCourse({ sessions: [s(1, 1, 'lesson', 90), s(1, 2, 'lesson', 90), s(1, 3, 'lesson', 90), s(1, 4, 'lesson', 90), s(1, 5, 'lesson', 90), s(1, 6, 'lesson', 90)], startDate: '2027-01-04', weeklyHours: 4 }))
    assert.equal(new Set(out).size, out.length)
  })

  it('starts each course week a week apart', () => {
    const out = scheduleCourse({ sessions: [s(1, 1), s(2, 1), s(3, 1)], startDate: '2027-01-04', weeklyHours: 3 })
    assert.deepEqual(dates(out), ['2027-01-04', '2027-01-11', '2027-01-18'])
  })
})

describe('reflowCourse', () => {
  it('moves the unfinished sessions so the next is tomorrow, weeks a week apart', () => {
    const out = reflowCourse({ remaining: [s(3, 2), s(3, 3), s(4, 1)], from: '2027-02-10', weeklyHours: 3 })
    assert.deepEqual(out.map((x) => [x.weekNumber, x.order, x.date]), [[3, 2, '2027-02-10'], [3, 3, '2027-02-14'], [4, 1, '2027-02-17']])
  })
})
