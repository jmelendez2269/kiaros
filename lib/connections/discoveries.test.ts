import { test } from 'node:test'
import assert from 'node:assert/strict'
import { arrange, skyFinding, compareSkies, threads, energyFindings } from './discoveries'
const today = '2026-12-15'
const sky = {
  id: 'now',
  entry_date: today,
  lunar_phase: 'New',
  lunar_sign: 'Leo',
  aspects: ['Venus:trine:Mars'],
}
test('matches exact transit triplets ahead of lunar matches and skips same-day and future dates', () => {
  const earlier = { ...sky, id: 'first', entry_date: '2026-01-02', lunar_sign: 'Taurus' }
  const lunar = { ...sky, id: 'second', entry_date: '2026-01-03', aspects: [] }
  const list = [
    sky,
    lunar,
    earlier,
    { ...sky, entry_date: '2027-01-01' },
    { ...earlier, aspects: ['Mars:trine:Venus'] },
  ]
  assert.deepEqual(
    compareSkies(sky, list).map((m) => m.sky.id),
    ['first', 'second'],
  )
  assert.match(skyFinding(sky, list)!.summary, /2 earlier dates/)
  assert.equal(skyFinding(sky, [sky]), null)
})
const anchor = { key: 'moment:m', label: 'Moving house', day: '2026-11-01', detail: 'Question' }
const video = { key: 'forecast:v', label: 'Weekly', day: '2026-12-01', detail: 'Week' }
const second = { ...video, key: 'forecast:s' }
const edges = [
  { id: 'a', a: anchor.key, b: video.key },
  { id: 'b', a: second.key, b: anchor.key },
]
test('uses visible connections only, accepts either order and leaves forecasts uninterpreted', () => {
  assert.equal(threads([anchor, video], edges, today).length, 0)
  assert.equal(threads([anchor, video, { ...second, day: '2027-01-01' }], edges, today).length, 0)
  const result = threads([anchor, video, second], edges, today)
  assert.equal(result.length, 1)
  assert.equal(result[0].evidence.length, 2)
  assert.equal(threads([anchor], [], today)[0].category, 'An open question')
  assert.equal(threads([anchor], [], '2026-11-14').length, 0)
})
test('energy needs a baseline, multiple dates spanning weeks and no missing value imputation', () => {
  const logs = Array.from({ length: 8 }, (_, i) => ({
    log_date: '2026-0' + (i + 1) + '-01',
    lunar_phase: i < 4 ? 'New' : 'Full',
    energy_level: i < 4 ? 5 : 1,
    mood_tag: null,
  }))
  assert.equal(energyFindings(logs.slice(0, 7), today).length, 0)
  const result = energyFindings([...logs, { ...logs[0], energy_level: null }], today)
  assert.equal(result.length, 2)
  assert.match(result[0].summary, /3.0\/5/)
  assert.equal(result[0].evidence.length, 4)
  assert.equal(
    energyFindings(
      logs.map((r, i) => ({ ...r, log_date: '2026-01-0' + (i + 1) })),
      today,
    ).length,
    0,
  )
})
test('pin moves a discovery to the front and snooze expires on the selected date', () => {
  const findings = [skyFinding(sky, [{ ...sky, entry_date: '2025-01-01' }])!, ...threads([anchor], [], today)]
  const pins = [{ discovery_id: findings[1].id, choice: 'pin' as const, revisit: null }]
  assert.equal(arrange(findings, pins, today).visible[0], findings[1])
  const later = [{ discovery_id: findings[1].id, choice: 'later' as const, revisit: today }]
  assert.equal(arrange(findings, later, '2026-12-14').away.length, 1)
  assert.equal(arrange(findings, later, today).away.length, 0)
})
