import test from 'node:test'
import assert from 'node:assert/strict'
import { compareDay, type Source } from './compare'
import { perspectiveGraph } from './perspective-graph'

const day = '2026-12-14'
const source: Source = {
  id: 'kit',
  title: 'Take a pause',
  astrologer: 'Kit',
  cadence: 'Week',
  starts: day,
  ends: '2026-12-20',
  note: '#work sleep on it\n#Work ask for a contract',
  reflection: '#private',
  video: '',
  seconds: 0,
  channel: null,
}
const others: Source[] = [
  source,
  {
    ...source,
    id: 'sol',
    title: 'Time for art',
    astrologer: 'Sol',
    note: '#work protect Friday\n#art new projects',
  },
]
const memory = { key: 'moment:art', label: 'Negotiated Fridays', day, detail: 'Milestone' }
const pattern = { key: 'pattern:sky', label: 'Pisces', day, detail: 'lunar_sign' }
const edges = [
  { id: '1', a: memory.key, b: 'forecast:kit' },
  { id: '2', b: memory.key, a: 'forecast:sol' },
  { id: '3', a: 'forecast:sol', b: pattern.key },
]

test('one passage per forecast in a theme, with reversible links to authorized records', () => {
  const result = compareDay(day, day, others, [memory, pattern], edges, true)
  const { points, topics } = perspectiveGraph(result.cards, [
    { item: memory, ids: ['kit', 'sol', 'unknown'] },
  ])
  assert.deepEqual(
    topics.map((t) => [t.tag, t.links.size]),
    [
      ['work', 2],
      ['art', 1],
    ],
  )
  assert.equal(points.get('memory:moment:art')?.links.size, 2)
  assert.equal(points.get('memory:pattern:sky')?.label, 'Moon in Pisces')
  for (const point of points.values())
    for (const other of point.links) assert.ok(points.get(other)?.links.has(point.key))
})
test('no private review text, excluded forecasts, suggestions or restricted patterns in the graph', () => {
  const result = compareDay(
    day,
    day,
    others,
    [memory, pattern, { ...memory, key: 'moment:unlinked', label: 'work' }],
    edges,
    false,
    'Day',
    'sol',
  )
  const { points } = perspectiveGraph(result.cards, [])
  assert.deepEqual([...points.keys()], ['source:sol', 'tag:work', 'tag:art', 'memory:moment:art'])
})
