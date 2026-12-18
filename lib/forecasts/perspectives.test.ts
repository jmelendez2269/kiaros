import test from 'node:test'
import assert from 'node:assert/strict'
import { compareDay, type Source } from './compare'
import { linkedMemories, memoryName, sourceMatches, themeGroup } from './perspectives'
const day = '2026-12-15'
const forecast: Source = {
  id: 'f',
  title: 'An opening',
  astrologer: 'Jane Doe',
  video: 'Test741AAAA',
  seconds: 1,
  channel: null,
  cadence: 'Month',
  starts: '2026-12-01',
  ends: '2026-12-31',
  note: '#work private',
  reflection: 'review',
}
const entry = { key: 'entry:e', label: 'The offer', day, detail: null }
const capture = { ...entry, key: 'capture:c', label: 'Saved conversation' }
const links = [
  { id: '1', a: entry.key, b: capture.key },
  { id: '2', a: 'forecast:f', b: entry.key },
]
test('only directly linked, eligible period records receive forecast badges', () => {
  const { cards, records } = compareDay(day, day, [forecast], [entry, capture], links, true)
  assert.deepEqual([...linkedMemories(cards, records).keys()], [entry.key])
  assert.equal(linkedMemories(cards, []).size, 0)
  assert.equal(memoryName(capture, records, links), 'Conversation linked to The offer')
  assert.equal(memoryName(capture, [capture], links), capture.label)
  assert.equal(memoryName(capture, [capture, { ...entry, day: '2026-12-01' }], links), capture.label)
})
test('search never uses private notes or reviews and tag selection only includes its sources', () => {
  assert.equal(sourceMatches(forecast, 'JANE month opening'), true)
  assert.equal(sourceMatches(forecast, 'private'), false)
  assert.equal(sourceMatches(forecast, 'review'), false)
  const other = { ...forecast, id: 'g', note: '#rest' }
  const { cards } = compareDay(day, day, [forecast, other], [], [], true)
  assert.deepEqual(
    themeGroup(cards, [other]).map((r) => r.source.id),
    ['g'],
  )
})
