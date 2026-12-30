import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { houseGridForYear } from '@/lib/blueprint/house-grid'
import collective from '@/lib/sky-cycles/data/collective-cycles.json'
import type { SkyCycle } from '@/lib/sky-cycles/types'
import type { NatalChart } from '@/types/blueprint'
import { buildJourneyYear } from './build-year'
import { isJourneyKey, localJourneyKey, mergeNotices, newestRecord, parseRecord, trimNotices } from './progress'
import { glimpseOf } from './year'

const pos = (longitude: number) => ({ longitude, sign: 'Aries' as const, degree: longitude % 30, house: 1 })
const chart: NatalChart = {
  sun: pos(100), moon: pos(200), mercury: pos(110), venus: pos(318), mars: pos(310),
  jupiter: pos(20), saturn: pos(250), uranus: pos(280), neptune: pos(290), pluto: pos(230),
  rising: 'Aries', birthTimeUnknown: false, houseSystem: 'whole_sign', ascendantLongitude: 5, midheavenLongitude: 275,
}
const build = (c: NatalChart | null) =>
  buildJourneyYear({ year: 2027, chart: c, birthDate: '1990-07-02', collective: (collective as { cycles: SkyCycle[] }).cycles, personal: [], goals: [{ title: 'Open a studio', areaName: 'Work & Career' }] })

test('the year ring uses the same houses as the Blueprint', () => {
  const year = build(chart)
  for (const kind of ['eclipse', 'retrograde', 'slow']) assert.ok(year.events.some((e) => e.kind === kind), kind)
  const grid = houseGridForYear({ chart, birthDate: '1990-07-02', year: 2027, goals: [] })
  for (const cell of grid.cells)
    for (const e of cell.eclipses) assert.equal(year.events.find((x) => x.id === `eclipse:${e.date}`)?.life, cell.label)
  assert.ok(year.events.every((e) => e.from >= 0 && e.to <= 100 && e.to >= e.from))
  assert.equal(new Set(year.events.map((e) => e.id)).size, year.events.length)
  assert.ok(year.areas.length > 0 && year.reading.length > 0)
})

test('unknown birth time, no chart and the glimpse', () => {
  const solar = build({ ...chart, birthTimeUnknown: true })
  assert.equal(solar.basis, 'solar')
  assert.ok(solar.events.some((e) => e.house?.includes('solar')))
  const none = build(null)
  assert.equal(none.basis, 'none')
  assert.ok(none.events.length > 0 && none.events.every((e) => e.house === null))
  const small = glimpseOf(build(chart))
  assert.ok(small.events.length <= 3 && small.focus.length === 1 && small.areas.length === 0)
})

test('progress helpers', () => {
  assert.ok(isJourneyKey('crossing:2027') && !isJourneyKey('other'))
  assert.notEqual(localJourneyKey('a', 'onboarding'), localJourneyKey('b', 'onboarding'))
  assert.equal(parseRecord('{oops'), null)
  const a = { data: { v: 1 }, savedAt: '2026-12-01T00:00:00Z' }
  const b = { data: { v: 2 }, savedAt: '2026-12-02T00:00:00Z' }
  assert.equal(newestRecord(a, b), b)
  assert.equal(newestRecord(b, a), b)
  assert.deepEqual(mergeNotices({ x: '1', y: '3' }, { y: '2', z: '1' }), { x: '1', y: '3', z: '1' })
  assert.deepEqual(trimNotices({ x: '1', y: '2' }, 1), { y: '2' })
})

test('0084 keeps each member’s progress private', async () => {
  const A = '00000000-0000-0000-0000-00000000000a'
  const B = '00000000-0000-0000-0000-00000000000b'
  const db = new PGlite()
  try {
    await db.exec(`create role authenticated; create role anon; create role service_role bypassrls;
      create function app_current_clerk_user_id() returns text language sql as $$select current_setting('test.member', true)$$;
      create table user_profiles(id uuid primary key, clerk_user_id text);
      insert into user_profiles values ('${A}','a'),('${B}','b');
      grant select on user_profiles to authenticated;`)
    await db.exec(readFileSync('supabase/migrations/0084_journey_progress.sql', 'utf8'))
    await db.exec(`set role authenticated; set test.member='a'; insert into journey_progress(user_id,journey,data) values ('${A}','crossing:2027','{"step":"sky"}');`)
    await assert.rejects(db.exec(`insert into journey_progress(user_id,journey) values ('${A}','anything')`))
    await db.exec(`set test.member='b'`)
    assert.equal((await db.query('select from journey_progress')).rows.length, 0)
    await assert.rejects(db.exec(`insert into journey_progress(user_id,journey) values ('${A}','notices')`))
    await db.exec(`reset role; delete from user_profiles where id='${A}'`)
    assert.equal((await db.query('select from journey_progress')).rows.length, 0)
  } finally {
    await db.close()
  }
})
