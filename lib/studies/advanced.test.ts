import test from 'node:test'
import assert from 'node:assert/strict'
import { around, rate, shadowStages, transitStage } from './advanced'
import type { Observation } from './model'

test('assign days to the nearest sample window only once', () => {
  const set = new Set(['2026-01-03', '2026-01-07'])
  assert.equal(around('2026-01-05', set, 3), 'Between')
  assert.equal(around('2026-01-05', set, 1), 'Outside')
  assert.equal(around('2026-01-04', set, 3), 'After')
  assert.equal(around('2026-01-06', set, 3), 'Before')
  assert.equal(around('2026-01-07', set, 3), 'During')
})
test('Wilson intervals exclude unsure entries and show uncertainty for small groups', () => {
  const sample: Observation = { day: '2026-01-01', outcome: 'unsure', note: '', matched: true }
  assert.equal(rate([sample]).percent, null)
  assert.deepEqual(rate([sample, { ...sample, outcome: 'yes' }]), {
    yes: 1,
    known: 1,
    unsure: 1,
    percent: 100,
    interval: '21–100%',
  })
})
test('shadow boundaries follow station degrees through zero Aries', () => {
  assert.deepEqual(shadowStages([357, 358, 359, 1, 2, 1, 359, 358, 359, 1, 2, 3]), [
    'Direct',
    'Pre-shadow',
    'Pre-shadow',
    'Pre-shadow',
    'Pre-shadow',
    'Retrograde',
    'Retrograde',
    'Retrograde',
    'Post-shadow',
    'Post-shadow',
    'Post-shadow',
    'Direct',
  ])
})
test('transit stages use daily angular distance including zodiac wrap', () => {
  assert.equal(transitStage(359, 358, 1, 0, 2), 'Applying')
  assert.equal(transitStage(359, 358, 1, 0, 1), 'Outside orb')
  assert.equal(transitStage(91, 90, 0, 90, 5), 'Separating')
  assert.equal(transitStage(240, 241, 0, 120, 1), 'Exact')
})
