import test from 'node:test'
import assert from 'node:assert/strict'
import { openingWeek, weekQuarter } from './week-navigation'

const weeks = ['2027-01-07', '2027-01-14', '2027-01-21'].map(endDate => ({endDate}))

test('December preview starts next year in January', () => {
  assert.equal(openingWeek(weeks, '2026-12-18'), 0)
  assert.equal(weekQuarter('2026-12-28', 2027), 1)
})

test('selects the active week and respects projected dates', () => {
  assert.equal(openingWeek(weeks, '2027-01-07'), 0)
  assert.equal(openingWeek(weeks, '2027-01-08'), 1)
  assert.equal(openingWeek(weeks, '2028-01-01'), 2)
  assert.equal(openingWeek([], '2027-01-07'), -1)
  assert.equal(weekQuarter('2027-04-01', 2027), 2)
  assert.equal(weekQuarter('2027-12-31', 2027), 4)
})
