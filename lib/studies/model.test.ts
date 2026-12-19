import test from 'node:test'
import assert from 'node:assert/strict'
import { dateSeries, options, summarize, validCondition, type Study, type Observation } from './model'
import { conditionFor } from './sky'
import { getDailyLongitudesForDate } from '../ephemeris/astronomia-adapter'

const days = dateSeries('2026-01-01', '2026-01-10')
const study: Study = {
  id: 'test',
  title: 'Did I write?',
  condition_type: 'lunar_sign',
  condition_key: 'Scorpio',
  direction: 'more',
  started: days[0],
  finished: null,
}
const answers: Observation['outcome'][] = ['yes', 'yes', 'no', 'no', 'yes', 'no', 'unsure']
const entries = answers.map((outcome, i) => ({
  day: days[i],
  matched: [0, 1, 4].includes(i),
  note: '',
  outcome,
}))
const matches = entries.filter((r) => r.matched).map((r) => r.day)
test('missing days and unsure answers stay separate from negative answers', () => {
  const stats = summarize(study, entries, days[8], matches)
  assert.equal(stats.missing, 2)
  assert.equal(stats.outside.unsure, 1)
  assert.equal(stats.outside.known, 3)
  assert.equal(stats.delta, 1)
  assert.equal(stats.direction, 'In the expected direction')
  assert.equal(
    summarize({ ...study, direction: 'less' }, entries, days[8], matches).direction,
    'In the opposite direction',
  )
})
test('a single long transit, future periods or a closed study do not inflate evidence', () => {
  const single = entries.map((o, i) => ({ ...o, matched: i < 3 }))
  assert.equal(summarize(study, single, days[7], [...days.slice(0, 3), days[9]]).direction, 'Keep observing')
  const early = summarize({ ...study, finished: days[1] }, entries, days[9], matches)
  assert.equal(early.delta, null)
  assert.equal(early.days, 2)
  assert.equal(early.windows.length, 1)
})
test('sky options cover exactly one phase and sign per sample date', () => {
  for (const condition_type of ['lunar_sign', 'lunar_phase'] as const) {
    const checks = options[condition_type].map((condition_key) =>
      conditionFor({ condition_type, condition_key }),
    )
    for (const day of days) assert.equal(checks.filter((match) => match(day)).length, 1)
  }
  assert.equal(validCondition('constructor', 'x'), false)
  assert.equal(validCondition('retrograde', 'Sun'), false)
})
test('natal transits compare to the saved natal longitude and require a valid rule', () => {
  const venus = getDailyLongitudesForDate(days[0]).venus
  const transit = { condition_type: 'aspect' as const, condition_key: 'Venus:conjunction:Moon' }
  assert.equal(conditionFor({ ...transit, natal_degrees: venus })(days[0]), true)
  assert.equal(conditionFor({ ...transit, natal_degrees: (venus + 180) % 360 })(days[0]), false)
  assert.throws(() => conditionFor(transit)(days[0]))
  assert.throws(() => conditionFor({ ...transit, condition_key: 'Venus:unknown:Moon' }))
})
