import { comparisonDetails, passage } from './selection'
import { buildDeck, groupPassages } from './deck'
import test from 'node:test'
import assert from 'node:assert/strict'
import { discover } from './discover'
import type { Reading } from './perspectives'

const today = '2026-12-16'
function reading(id: string, note: string, starts = '2026-12-01'): Reading {
  return {
    source: {
      id,
      astrologer: id,
      title: id,
      starts,
      ends: starts === '2026-12-01' ? '2026-12-31' : '2026-12-20',
      cadence: starts === '2026-12-01' ? 'Month' : 'Week',
      note,
      channel: null,
      seconds: 0,
      video: '',
      reflection: '#money',
    },
    linked: [],
    suggestions: [],
  }
}
const item = {
  key: 'moment:a',
  label: 'I countered with a three-day contract',
  day: '2026-12-14',
  detail: 'Milestone',
}
const links = [{ item, ids: ['Kit', 'Mina', 'Sol'] }]
const rows = [
  reading('Kit', '#work Ask for written terms.', '2026-12-14'),
  reading('Mina', '#work Take the steady offer.\n#boundaries Pause.'),
  reading('Sol', '#work Counter with fewer days.\n#boundaries Pause.'),
]

test('highlights a linked milestone, pairing two creators over the same window', () => {
  const result = discover(rows, [item], links, today)
  assert.equal(result.tag, 'work')
  assert.equal(result.memory, item)
  assert.deepEqual(
    result.cards.map((c) => c.source.id),
    ['Mina', 'Sol'],
  )
  assert.equal(result.cards[0].excerpt, 'Take the steady offer.')
  assert.equal(result.topics.length, 2)
})
test('unlinked, future or filtered memories stay out of the story', () => {
  assert.equal(discover(rows, [], links, today).memory, undefined)
  assert.equal(discover(rows, [item], links, '2026-12-13').memory, undefined)
  assert.equal(discover(rows, [item], [], today).memory, undefined)
  assert.equal(discover([], [], [], today).cards.length, 0)
})
test('shows matching text in imports, excludes private reflections', () => {
  const docs = [reading('A', 'Take it easy. Start a business.'), reading('B', 'A new contract arrives.')]
  docs.forEach((d) => (d.source.origin = 'import'))
  const result = discover(docs, [], [], today)
  assert.equal(result.cards[0].excerpt, 'Start a business.')
  assert.deepEqual(
    result.topics.map(([tag]) => tag),
    ['work'],
  )
})
test('groups matching passages without losing attribution', () => {
  assert.deepEqual(
    groupPassages(
      rows.slice(1).map((r) => r.source),
      'boundaries',
    ),
    [{ text: 'Pause.', ids: ['Mina', 'Sol'] }],
  )
})
test('periods lead with different records and follow-ups require a real link', () => {
  const next = { ...item, key: 'moment:b', day: '2026-12-15', label: 'Friday is mine' }
  const chapter = { key: 'moment:c', day: null, detail: 'Chapter', label: 'New role' }
  const topic = { key: 'topic:a', day: null, detail: null, label: 'Work' }
  const records = [item, next]
  const edges = [item, next].map((i) => ({ a: i.key, b: chapter.key, id: i.key }))
  const deck = (span: 'Week' | 'Day' | 'Month' | 'Year', linked = true) =>
    buildDeck(
      {
        today,
        start: span === 'Year' ? '2026-01-01' : item.day,
        end: span === 'Day' ? item.day : '2026-12-31',
        span,
        picks: [],
      },
      rows,
      records,
      links,
      [...records, chapter, topic],
      [...(linked ? edges : []), { id: 't', a: item.key, b: topic.key }],
      false,
      new Set(),
      new Set(),
    )
  assert.equal(deck('Week').cards[0].follow, next)
  assert.equal(deck('Week', false).cards[0].follow, undefined)
  assert.deepEqual(deck('Week').related, [chapter])
  assert.equal(deck('Day').cards[0].type, 'memory')
  assert.equal(deck('Month').cards[0].type, 'overview')
  assert.equal(deck('Year').topics[0].months[11], 3)
  assert.equal(deck('Year').topics[0].months[0], 0)
})
test('selected sources show their own words, shared links first and no private or future material', () => {
  const later = { ...item, key: 'moment:later', day: '2026-12-30' }
  const solo = { ...item, key: 'moment:solo', day: '2026-12-15' }
  const group = [
    { ...rows[1], linked: [solo, item, later] },
    { ...rows[2], linked: [item] },
  ]
  const result = comparisonDetails(group, today)
  assert.deepEqual(
    result.memories.map((m) => m.item.key),
    [item.key, solo.key],
  )
  assert.equal(result.memories[0].ids.size, 2)
  assert.deepEqual(result.topics, [
    ['work', 2],
    ['boundaries', 2],
  ])
  assert.equal(passage(rows[1].source, 'work'), 'Take the steady offer.')
  assert.equal(passage(rows[2].source, 'work'), 'Counter with fewer days.')
  assert.equal(passage(rows[2].source, 'money'), '')
})
