import test from 'node:test'
import assert from 'node:assert/strict'
import {
  monday,
  tagsIn,
  perspective,
  compareDay,
  bookmarkHref,
  periodCells,
  stepPeriod,
  themes,
  type Source,
} from './compare'
import { daySky } from './day-sky'

const day = '2026-12-15'
const week: Source = {
  id: 'a',
  title: 'Week ahead',
  astrologer: 'A',
  video: 'Test741AAAA',
  seconds: 80,
  channel: null,
  cadence: 'Week',
  starts: day,
  ends: '2026-12-21',
  note: 'My #Work #work',
  reflection: '#travel',
}
const month: Source = {
  ...week,
  id: 'b',
  astrologer: 'B',
  cadence: 'Month',
  starts: '2026-12-01',
  ends: '2026-12-31',
  note: '#work #Travel',
}
const items = ['moment:1', 'entry:2', 'capture:3', 'topic:theme:work'].map((key) => ({
  key,
  label: key,
  day,
  detail: null,
}))
const edges = ['a', 'b'].map((id) => ({ id, a: 'forecast:' + id, b: 'moment:1' }))

test('date overlap includes endpoints, skips revisit-only forecasts and groups shorter windows first', () => {
  const past = { ...week, id: 'old', starts: '2026-12-01', ends: '2026-12-07', revisit: day }
  const sources = [month, past, week]
  const on = (d: string) => compareDay(d, day, sources, [], [], true).cards.map((c) => c.source.id)
  assert.deepEqual(on(day), ['a', 'b'])
  assert.deepEqual(on(week.ends), ['a', 'b'])
  assert.deepEqual(on('2026-12-22'), ['b'])
  assert.deepEqual(on('2027-01-01'), [])
  assert.equal(bookmarkHref(past), '/forecasts/compare?day=2026-12-01&span=Week&rolling=1#forecast-old')
  assert.equal(bookmarkHref(month), '/forecasts/compare?day=2026-12-01&span=Month#forecast-b')
})

test('coverage strip and navigation use the full selected period across calendar boundaries', () => {
  const cells = periodCells(day, 'Week', [week, month])
  assert.equal(cells.length, 7)
  assert.equal(cells[0].date, week.starts)
  assert.equal(cells[6].date, week.ends)
  assert.ok(cells.every((c) => c.count === 2))
  assert.equal(periodCells('2024-02-15', 'Month', []).length, 29)
  const yearly = periodCells(day, 'Year', [
    week,
    month,
    { ...week, starts: '2025-12-30', ends: '2026-01-05' },
  ])
  assert.equal(yearly.length, 12)
  assert.deepEqual(
    yearly.map((c) => c.count),
    [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2],
  )
  assert.equal(stepPeriod('2027-01-03', 'Week', -1), '2026-12-27')
  assert.equal(stepPeriod('2026-12-27', 'Week', 1), '2027-01-03')
  assert.equal(stepPeriod('2024-03-31', 'Month', -1), '2024-02-01')
  assert.equal(stepPeriod('2024-02-29', 'Year', 1), '2025-01-01')
})

test('shared tags count each forecast once and never read reflection tags', () => {
  assert.deepEqual(
    themes([week, month]).map(([tag, by]) => [tag, by.length]),
    [['work', 2]],
  )
  assert.deepEqual(themes([week]), [])
})
test('choosing chapters recomputes shared evidence and preserves the full period of life records', () => {
  const third = { ...month, id: 'c', note: '#different' }
  const focus = (pick: string | string[]) =>
    compareDay(day, day, [week, month, third], items, edges, false, 'Month', pick)
  const result = focus(['a', 'c', 'c', 'stale'])
  assert.equal(result.available.length, 3)
  assert.deepEqual(
    result.cards.map((c) => c.source.id),
    ['a', 'c'],
  )
  assert.equal(result.shared.length, 0)
  assert.equal(result.tags.length, 0)
  assert.equal(result.records.length, 2)
  assert.equal(focus('stale').cards.length, 0)
  assert.equal(focus(['a', 'b']).shared.length, 1)
})
test('only explicit visible connections are shared, no future evidence or duplicate suggestions', () => {
  const links = [
    ...edges,
    { id: 'hidden', a: 'capture:3', b: 'forecast:a' },
    { id: 'excluded', a: 'forecast:b', b: 'entry:missing' },
  ]
  const result = compareDay(day, day, [week, month], items, links, false)
  assert.deepEqual(
    result.shared.map((s) => s.item.key),
    ['moment:1'],
  )
  assert.deepEqual(
    result.cards[0].choices.map((i) => i.key),
    ['entry:2'],
  )
  assert.deepEqual(
    result.cards.flatMap((c) => c.linked.map((i) => i.key)),
    ['moment:1', 'moment:1'],
  )
  assert.equal(compareDay(day, '2026-12-14', [week], items, [], true).records.length, 0)
})
test('birth details can supply the comparison sky when there is no cached chart', () => {
  const profile = {
    id: 'demo',
    birth_date: '1990-04-12',
    birth_time: '14:30',
    birth_tz: 'America/Los_Angeles',
    birth_lat: 45.5152,
    birth_lng: -122.6784,
    house_system: null,
    birth_time_unknown: false,
    natal_chart: null,
  }
  const sky = daySky(profile, day)
  assert.ok(sky && sky.transits.length > 0)
  assert.equal(sky.date, day)
  assert.ok(sky.transits.every((t, i) => !i || sky.transits[i - 1].orb <= t.orb))
  assert.equal(daySky({ ...profile, birth_date: null }, day), null)
})
test('week alignment preserves the anchor and imported passages need no member tags', () => {
  assert.equal(monday('2026-12-15'), '2026-12-14')
  assert.equal(monday('2027-01-03'), '2026-12-28')
  const text = 'Rest this week. Consider a new contract. Keep painting.'
  assert.equal(perspective(text, 'work', true), 'Consider a new contract.')
  assert.equal(tagsIn(text).size, 0)
  assert.deepEqual([...tagsIn(text, true)], ['work', 'creativity', 'rest'])
})
