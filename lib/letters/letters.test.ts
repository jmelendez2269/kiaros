import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { getDailyLongitudesForDate, getSlowPlanetLongitudeForDate } from '@/lib/ephemeris/astronomia-adapter'
import { addDays, angularSep, daysBetween } from '@/lib/sky-cycles/detect'
import { letterCalendarFile, letterState, waitLabel } from './model'
import { openingSkies, planetReturn } from './sky'

test('opening skies follow the real cycles', () => {
  const skies = openingSkies(new Date('2026-12-30T17:00:00Z'), 'America/New_York')
  const on = (k: string) => skies.find((s) => s.kind === k)!
  const wait = (k: string) => daysBetween('2026-12-30', on(k).opensOn)
  assert.equal(on('lunation').opensOn, '2027-01-22')
  assert.equal(on('lunation').label, 'The full moon in Leo')
  assert.ok(wait('moon') >= 26 && wait('moon') <= 29)
  assert.ok(Math.abs(wait('sun') - 365) <= 1)
  assert.ok(wait('same_lunation') > 300 && wait('same_lunation') < 800)
  assert.equal(on('eclipse').opensOn, '2028-07-06')
  assert.ok(wait('jupiter') > 11 * 365 && wait('jupiter') < 13 * 365)
  assert.ok(wait('saturn') > 28 * 365 && wait('saturn') < 31 * 365)
  const now = getDailyLongitudesForDate('2026-12-30')
  assert.ok(angularSep(getSlowPlanetLongitudeForDate('Saturn', on('saturn').opensOn), now.saturn) < 0.5)
})

test('returns are found from many starting days', () => {
  for (let i = 0; i < 24; i++) {
    const day = addDays('2026-01-01', i * 97)
    for (const [p, years] of [['Jupiter', 12], ['Saturn', 29.5]] as const) {
      const lon = getSlowPlanetLongitudeForDate(p, day)
      const back = planetReturn(p, lon, day)
      assert.ok(back, `${p} ${day}`)
      assert.ok(Math.abs(daysBetween(day, back) / 365.25 - years) < 1.8, `${p} ${day} ${back}`)
      assert.ok(angularSep(getSlowPlanetLongitudeForDate(p, back), lon) < 0.5)
    }
  }
})

test('states, waits and the calendar reminder', () => {
  assert.equal(letterState({ opens_on: '2027-02-01', opened_at: null }, '2027-01-31'), 'sealed')
  assert.equal(letterState({ opens_on: '2027-02-01', opened_at: null }, '2027-02-01'), 'ready')
  assert.equal(letterState({ opens_on: '2027-02-01', opened_at: 'x' }, '2027-02-01'), 'open')
  assert.equal(waitLabel('2027-01-01', '2027-01-28'), 'in 27 days')
  assert.equal(waitLabel('2027-01-01', '2028-01-01'), 'in a year')
  assert.equal(waitLabel('2027-01-01', '2039-01-01'), 'in about 12 years')
  assert.match(letterCalendarFile({ id: 'a', opens_on: '2027-12-31', opens_under: 'x' }, new Date()), /DTEND;VALUE=DATE:20280101/)
})

test('0086 keeps words sealed until their day and private to their writer', async () => {
  const db = new PGlite()
  const A = '00000000-0000-0000-0000-00000000000a', B = '00000000-0000-0000-0000-00000000000b'
  const one = async (q: string) => Object.values((await db.query<Record<string, unknown>>(q)).rows[0] ?? {})[0]
  const as = (w: string) => db.exec(`reset role; set role authenticated; set test.member='${w}'`)
  const add = (u: string, opens: string) => `insert into sealed_letters(user_id,body,sealed_on,sealed_sky,opens_on,opens_under) values ('${u}','hello','2020-01-01','s',${opens},'o')`
  try {
    await db.exec(`create role authenticated; create role anon; create role service_role bypassrls;
      create function app_current_clerk_user_id() returns text language sql as $$select current_setting('test.member', true)$$;
      create table user_profiles(id uuid primary key, clerk_user_id text);
      insert into user_profiles values ('${A}','a'),('${B}','b'); grant select on user_profiles to authenticated;`)
    const sql = readFileSync('supabase/migrations/0086_sealed_letters.sql', 'utf8')
    await db.exec(sql); await db.exec(sql)
    await as('a')
    await db.exec(add(A, `'2021-01-01'`)); await db.exec(add(A, `current_date + 30`))
    await assert.rejects(db.exec(add(B, `'2021-01-01'`)))
    const due = await one(`select id from sealed_letters where opens_on='2021-01-01'`)
    const later = await one(`select id from sealed_letters where opens_on>'2021-01-01'`)
    await assert.rejects(db.query('select body from sealed_letters'))
    await assert.rejects(db.exec(`update sealed_letters set opens_on='2021-01-01'`))
    assert.equal(await one('select count(*)::int from opened_letter_bodies()'), 0)
    assert.equal(await one(`select open_sealed_letter('${later}')`), null)
    await as('b')
    assert.equal(await one(`select open_sealed_letter('${due}')`), null)
    await as('a')
    assert.equal(await one(`select open_sealed_letter('${due}')`), 'hello')
    assert.equal(await one('select body from opened_letter_bodies()'), 'hello')
    await as('b')
    assert.equal(await one('select count(*)::int from opened_letter_bodies()'), 0)
    assert.equal(await one('select count(*)::int from sealed_letters'), 0)
  } finally { await db.close() }
})
