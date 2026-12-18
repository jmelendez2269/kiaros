import { test } from 'node:test'
import assert from 'node:assert/strict'
import { memoryPatterns } from '../memories'
import { rankedThemes } from '../home'
import { skyFinding, threads } from '../../connections/discoveries'
const today = '2026-12-15'
const sky = {
  id: 'a',
  entry_date: today,
  lunar_sign: 'Pisces',
  lunar_phase: 'New',
  aspects: ['Mars:trine:Sun'],
}
const entries = Array.from({ length: 12 }, (_, i) => ({
  ...sky,
  id: String(i),
  entry_date: '2026-12-' + String(i + 1).padStart(2, '0'),
}))
test('a frequent transit is insufficient and matching days are unique and limited', () => {
  assert.equal(skyFinding({ ...sky, lunar_phase: 'Full' }, entries), null)
  assert.deepEqual(
    skyFinding(sky, [...entries, entries[11]])?.evidence.map((e) => e.day),
    ['2026-12-12', '2026-12-11', '2026-12-10'],
  )
})
test('match journal identities and skip missing or future records', () => {
  const patterns = [{ id: 'p', type: 'lunar_sign', key: 'Pisces', dates: [], count: 12, forming: false }]
  const items = ['0', '1', 'future'].map((id) => ({ key: 'entry:' + id, day: null, label: id, detail: null }))
  const [result] = memoryPatterns(
    patterns,
    [...entries, { ...sky, id: 'future', entry_date: '2027-01-01' }],
    items,
    today,
    {},
    ['p'],
  )
  assert.deepEqual(
    result.memories.map((m) => m.id),
    ['1', '0'],
  )
  assert.ok(result.activeToday)
})
test('a shared memory can have personal and forecast findings', () => {
  const items = ['moment:1', 'entry:a', 'entry:b', 'entry:c', 'forecast:1', 'forecast:2'].map((key, i) => ({
    key,
    label: key,
    day: entries[i].entry_date,
    detail: null,
  }))
  const edges = items.slice(1).map((item) => ({ id: item.key, a: items[0].key, b: item.key }))
  assert.deepEqual(
    threads(items, edges, today)
      .map((f) => f.category)
      .sort(),
    ['Forecast connections', 'Recurring thread'],
  )
})
test('rank themes by separate captures', () => {
  const topic = { capture_id: 'a', kind: 'theme', label: 'work' }
  assert.deepEqual(rankedThemes([topic, topic, { ...topic, label: 'home' }, { ...topic, capture_id: 'b' }]), [
    { label: 'work', count: 2, of: 2 },
    { label: 'home', count: 1, of: 2 },
  ])
})
