import test from 'node:test'
import assert from 'node:assert/strict'
import { summarize, type Study, type Observation } from '../../lib/studies/model'
import { filterLog, headline } from './evidence'
const study: Study = {
  id: 'test',
  title: 'Did I write?',
  started: '2026-12-01',
  finished: null,
  condition_type: 'lunar_sign',
  condition_key: 'Pisces',
  direction: 'less',
}
const rows: Observation[] = Array.from({ length: 7 }, (_, i) => ({
  day: '2026-12-0' + (i + 1),
  outcome: i === 6 ? 'unsure' : i % 2 ? 'yes' : 'no',
  matched: i % 2 === 0,
  note: i === 1 ? 'At the press' : '',
}))
test('private notes and dates can narrow either group with any answer', () => {
  assert.deepEqual(filterLog(rows, 'Other days', 'Yes', ' PRESS '), [rows[1]])
  assert.deepEqual(filterLog(rows, 'All days', 'Unsure', '2026-12'), [rows[6]])
  assert.equal(filterLog(rows, 'Matching days', 'Yes', '').length, 0)
})
test('direction is only shown with adequate evidence and follows the recorded answers', () => {
  const stats = summarize(
    study,
    rows,
    '2026-12-07',
    rows.filter((r) => r.matched).map((r) => r.day),
  )
  assert.match(headline(stats, false), /less often/)
  const early = summarize(
    study,
    rows,
    '2026-12-07',
    rows.map((r) => r.day),
  )
  assert.equal(headline(early, true), 'Too few answers to compare')
  assert.equal(headline(early, false), 'Still gathering answers')
})
