import test from 'node:test'
import assert from 'node:assert/strict'
import { agenda, nextReview, reviewState } from './reviews'
import { compareRange, compareDay, perspective, type Source } from './compare'
const w = { starts: '2026-12-27', ends: '2027-01-02', revisit: null }
const today = '2027-01-03'
test('review dates respect inclusive coverage, explicit revisits and later check-ins', () => {
  assert.equal(nextReview(w), today)
  assert.equal(reviewState(w, today), 'Due today')
  assert.equal(reviewState({ ...w, reviewed_on: today }, today), 'Reviewed')
  assert.equal(nextReview({ ...w, reviewed_on: today, outcome: 'early' }), '2027-01-10')
  assert.equal(nextReview({ ...w, reviewed_on: today, revisit: '2027-01-15' }), '2027-01-15')
  assert.equal(nextReview({ ...w, revisit: w.starts, reviewed_on: w.starts }), today)
  const groups = agenda(
    [w, { ...w, starts: '2027-01-05', ends: '2027-01-12' }, { ...w, ends: '2027-01-07' }],
    '2027-01-04',
  )
  assert.deepEqual([groups.due.length, groups.active.length, groups.upcoming.length], [1, 1, 1])
})
test('period comparisons handle year boundaries and leap days', () => {
  assert.deepEqual(compareRange(w.starts, 'Week'), { starts: w.starts, ends: w.ends })
  assert.equal(compareRange('2024-02-17', 'Month').ends, '2024-02-29')
  assert.equal(compareRange(today, 'Year').starts, '2027-01-01')
})
test('explain only explicit matches, retain distinct perspectives, honor record and topic visibility', () => {
  const note = '#Work wait\n#rest recover'
  const source: Source = {
    ...w,
    note,
    astrologer: 'A',
    title: 'A',
    video: 'x',
    seconds: 0,
    channel: null,
    cadence: 'Week',
    id: 'a',
    reflection: '#rest',
  }
  assert.equal(perspective(note, 'work'), '#Work wait')
  const items = ['entry:a', 'entry:b', 'entry:c', 'topic:theme:work'].map((key, i) => ({
    key,
    detail: null,
    day: i === 0 ? '2027-01-03' : '2027-01-01',
    label: i === 2 ? 'Network' : 'Work',
  }))
  const compare = (oracle: boolean) => compareDay(today, today, [source], items, [], oracle, 'Year').cards[0]
  assert.deepEqual(
    compare(false).suggestions.map((s) => s.item.key),
    ['entry:b'],
  )
  assert.deepEqual(
    compare(true).suggestions.map((s) => s.item.key),
    ['entry:b', 'topic:theme:work'],
  )
  assert.equal(compare(true).choices.length, 2)
})
