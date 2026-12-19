import { test } from 'node:test'
import assert from 'node:assert/strict'
import { discoveries, suggestions, selectSkies, title } from './explorer'
const today = '2026-12-15'
const items = ['forecast:a', 'entry:b', 'moment:c', 'entry:d'].map((key, i) => ({
  key,
  day: i === 0 ? '2026-12-28' : today,
  label: 'The Thursday call',
  detail: null,
}))
test('personal landing excludes forecasts, future and inaccessible neighbors', () => {
  const edges = [
    { id: '1', a: 'entry:b', b: 'forecast:a' },
    { id: '2', a: 'entry:d', b: 'moment:c' },
  ]
  assert.deepEqual(
    discoveries(items, edges, today).map((r) => r.item.key),
    ['entry:d'],
  )
  assert.deepEqual(discoveries(items.slice(0, 2), edges, today), [])
  assert.equal(suggestions(items[1], [items[0], items[2]]).length, 1)
  assert.equal(
    title({
      key: 'topic:transit_aspect:Sun:trine:Sun',
      label: 'Sun:trine:Sun',
      day: today,
      detail: 'transit_aspect',
    }),
    'Sun trine your Sun',
  )
})
test('comparison includes older dates and deduplicates days and contacts', () => {
  const sky = {
    id: 'now',
    entry_date: today,
    lunar_phase: null,
    lunar_sign: null,
    aspects: ['Sun:trine:Sun', 'Sun:trine:Sun'],
  }
  const data = Array.from({ length: 12 }, (_, i) => ({
    ...sky,
    id: String(i),
    entry_date: '2026-12-' + String(14 - i).padStart(2, '0'),
  }))
  const out = selectSkies(sky, [sky, ...data, ...data, { ...sky, id: 'then', entry_date: '2026-01-01' }])
  assert.equal(out.length, 8)
  assert.equal(new Set(out.map((x) => x.days)).size, 8)
  assert.ok(out.some((x) => x.days >= 30))
  assert.ok(out.every((x) => x.days > 0 && x.aspects.length === 1))
})
