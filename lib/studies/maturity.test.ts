import test from 'node:test'
import assert from 'node:assert/strict'
import { dateSeries, type Study, type Observation } from './model'
import { finding } from './maturity'

const days = dateSeries('2026-01-01', '2026-01-31')
const study: Study = {
  id: 'a',
  title: 'Did I spend half an hour making art?',
  condition_type: 'lunar_sign',
  condition_key: 'Pisces',
  started: days[0],
  finished: null,
  direction: 'more',
}
const observations: Observation[] = days.slice(0, 12).map((day, i) => ({
  day,
  note: 'never echo this',
  matched: i % 4 < 2,
  outcome: i % 4 < 2 ? 'yes' : 'no',
}))
const dates = observations.filter((o) => o.matched).map((o) => o.day)

test('narrates only the question, counts separate periods and flags sparse records', () => {
  const early = finding(study, observations, days[7], dates)
  assert.equal(early.stage, 'Early observation')
  assert.equal(early.headline, 'You spent half an hour making art more often when the Moon was in Pisces.')
  assert.doesNotMatch(JSON.stringify(early), /never echo this/)
  assert.equal(finding(study, observations, days[11], dates).stage, 'Repeated observation')
  const sparse = finding(study, observations, days[30], dates)
  assert.equal(sparse.stage, 'Limited coverage')
  assert.match(sparse.explanation, /19 of 31 days/)
})
test('repetition requires consistency, and an unknown expectation is never contradicted', () => {
  const inconsistent = observations.map((o, i) => (i === 8 || i === 9 ? { ...o, outcome: 'no' as const } : o))
  assert.equal(finding(study, inconsistent, days[11], dates).stage, 'Early observation')
  assert.equal(
    finding({ ...study, direction: 'less' }, inconsistent, days[11], dates).stage,
    'Unexpected result',
  )
  assert.equal(
    finding({ ...study, direction: 'unknown' }, inconsistent, days[11], dates).stage,
    'Early observation',
  )
  const metric = finding({ ...study, metric: 'count', threshold: 2 }, observations, days[11], dates)
  assert.match(metric.headline, /threshold/)
})
test('similar answers stay neutral and a single window cannot establish a comparison', () => {
  const rows = observations.map((o) => ({ ...o, outcome: 'no' as const }))
  assert.equal(finding(study, rows, days[11], dates).stage, 'No clear difference')
  assert.equal(finding(study, rows, days[11], days).stage, 'Getting started')
  assert.equal(finding({ ...study, finished: days[3] }, rows, days[11], dates).stage, 'Too few answers')
})
