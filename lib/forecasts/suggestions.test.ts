import assert from 'node:assert/strict'
import test from 'node:test'
import { compareDay, type Source } from './compare'
const day = '2026-12-15'
const source: Source = {
  id: 'a',
  title: 'Negotiating a studio contract',
  astrologer: 'Demo',
  starts: '2026-12-14',
  ends: '2026-12-20',
  cadence: 'Week',
  note: '#work',
  video: '',
  seconds: 0,
  channel: null,
  reflection: '#sleep',
}
const item = (key: string, label: string, date = day) => ({ key, label, detail: null, day: date })
const pattern = { ...item('pattern:p', 'Pisces'), detail: 'lunar_sign' }
const anchor = item('moment:a', 'New client')
const candidate = item('entry:b', 'The call')
const second = item('entry:c', 'Work')
const edges = [
  { id: '1', a: 'forecast:a', b: pattern.key },
  { id: '2', a: pattern.key, b: candidate.key },
  { id: '3', a: anchor.key, b: 'forecast:a' },
  { id: '4', a: candidate.key, b: anchor.key },
]
test('ranks shared chart and visible graph links first, followed by tags with same-day evidence', () => {
  const result = compareDay(day, day, [source], [second, pattern, anchor, candidate], edges, true).cards[0]
  assert.deepEqual(
    result.suggestions.map((s) => s.item.key),
    [candidate.key, second.key],
  )
  assert.match(result.suggestions[0].reason, /Moon in Pisces/)
  assert.match(result.suggestions[0].reason, /New client/)
  assert.match(result.suggestions[1].reason, /#work.*Same day/)
})
test('does not infer links through unavailable records, reviews, date coincidence or generic stop words', () => {
  const items = [pattern, candidate, item('entry:x', 'Sleep'), item('entry:z', 'Weekly moon forecast')]
  const result = compareDay(day, day, [source], items, edges, false).cards[0]
  assert.deepEqual(result.suggestions, [])
})
test('matches exact title words and imported themes within visible date coverage only', () => {
  const items = [
    item('entry:z', 'Studio contract accepted'),
    item('entry:b', 'Work'),
    item('entry:c', 'Work', '2026-12-13'),
    item('entry:d', 'Work', '2026-12-16'),
  ]
  const forecast = { ...source, origin: 'import' as const, note: 'A job opportunity' }
  const result = compareDay(day, day, [forecast], items, [], true, 'Month').cards[0]
  assert.equal(result.suggestions.length, 2)
  assert.match(result.suggestions.find((s) => s.item.key === 'entry:z')!.reason, /studio, contract/)
  assert.match(result.suggestions.find((s) => s.item.key === 'entry:b')!.reason, /Forecast theme/)
})
