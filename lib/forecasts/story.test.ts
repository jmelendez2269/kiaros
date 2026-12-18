import test from 'node:test'
import assert from 'node:assert/strict'
import { storyGroups, storySources, yearStrip } from './story'
import type { Reading } from './perspectives'
const day = '2026-12-15'
const entry = { key: 'entry:e', day, label: 'The call', detail: null }
const conversation = { ...entry, key: 'capture:c' }
const observation = { ...entry, key: 'moment:m', detail: 'Observation' }
const earlier = { ...entry, key: 'moment:n', day: '2026-12-14' }
const other = { ...entry, key: 'entry:q' }
const row: Reading = {
  source: {
    id: 'a',
    title: 'A forecast',
    video: '',
    channel: null,
    astrologer: 'Creator',
    cadence: 'Week',
    starts: '2026-12-14',
    ends: '2026-12-20',
    seconds: 0,
    note: '',
    reflection: '',
  },
  linked: [observation],
  suggestions: [],
}
test('only group the same day records linked through other visible records', () => {
  const groups = storyGroups(
    [observation, conversation, entry, other, earlier],
    [
      { a: observation.key, b: conversation.key },
      { a: conversation.key, b: entry.key },
      { a: entry.key, b: earlier.key },
      { a: entry.key, b: 'hidden' },
      { a: 'hidden', b: other.key },
    ],
  )
  assert.equal(groups.length, 3)
  assert.deepEqual(groups[0], [entry, observation, conversation])
})
test('direct links precede date overlaps and never leak outside the selected day', () => {
  const second = { ...row, source: { ...row.source, id: 'b' }, linked: [] }
  assert.deepEqual(
    storySources([second, row], [observation], day).map((r) => [r.source.id, r.linked]),
    [
      ['a', true],
      ['b', false],
    ],
  )
  assert.deepEqual(
    storySources([row], [observation], earlier.day).map((r) => r.linked),
    [false],
  )
  assert.equal(storySources([row], [observation], '2026-12-21').length, 0)
})
test('monthly counts include cross-month forecasts and only the requested year', () => {
  const cross = { ...row, source: { ...row.source, starts: '2026-11-29' } }
  const months = yearStrip('2026', [entry, { ...earlier, day: '2025-12-01' }], [cross])
  assert.equal(months.length, 12)
  assert.equal(months[10].forecasts, 1)
  assert.equal(months[11].forecasts, 1)
  assert.deepEqual(months[11].memories, [entry])
})
