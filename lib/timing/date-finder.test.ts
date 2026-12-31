import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { computeNatalChart } from '@/lib/ephemeris/astronomia-adapter'
import { dateFinderEnabled } from './flag'
import { dignityOf } from './dignity'
import { looksMedical, looksCoercive } from './medical'
import { classifyTaskTitle } from './intentions'
import { scoreWindows } from './score-windows'
import { nudgesFromOutcomes, nudgesFromStudies } from './personal-tuning'
import { PAGE, BASIS_LABEL } from './copy'
import { resolveSearch } from './search'
import type { Study, Observation } from '@/lib/studies/model'
import { dateSeries } from '@/lib/studies/model'

const natal = computeNatalChart({
  date: '1991-05-15',
  time: '08:20',
  timezone: 'America/New_York',
  lat: 40.7,
  lng: -74,
  timeUnknown: false,
})

const BANNED = [
  /\u2014/,
  /\u2013/,
  /&/,
  /\byou need\b/i,
  /\byou should\b/i,
  /\byou must\b/i,
  /\bactually\b/i,
  /\bgenuinely\b/i,
  /\brather than\b/i,
  /\bOracle\b/,
]

function walkStrings(value: unknown, out: string[] = []): string[] {
  if (typeof value === 'string') out.push(value)
  else if (Array.isArray(value)) value.forEach((v) => walkStrings(v, out))
  else if (value && typeof value === 'object') Object.values(value).forEach((v) => walkStrings(v, out))
  return out
}

test('flag stays off unless set', () => {
  assert.equal(dateFinderEnabled(undefined), false)
  assert.equal(dateFinderEnabled(''), false)
  assert.equal(dateFinderEnabled('true'), true)
  assert.equal(dateFinderEnabled('1'), true)
})

test('dignity tables match Lilly ranks for the lights', () => {
  assert.equal(dignityOf('Moon', 'Cancer'), 'domicile')
  assert.equal(dignityOf('Moon', 'Taurus'), 'exaltation')
  assert.equal(dignityOf('Moon', 'Capricorn'), 'detriment')
  assert.equal(dignityOf('Moon', 'Scorpio'), 'fall')
  assert.equal(dignityOf('Sun', 'Leo'), 'domicile')
  assert.equal(dignityOf('Venus', 'Libra'), 'domicile')
})

test('title classifier and medical gate', () => {
  assert.equal(classifyTaskTitle('write the letter'), 'study')
  assert.equal(classifyTaskTitle('start a new habit'), 'begin')
  assert.equal(looksMedical('book the surgery'), true)
  assert.equal(looksMedical('start a morning stretch'), false)
  assert.equal(looksCoercive('make him love me'), true)
})

test('search refuses a span longer than 45 days', () => {
  const bad = resolveSearch({ intention: 'rest', from: '2026-12-30', to: '2027-03-01', today: '2026-12-30' })
  assert.equal(bad.success, false)
  const ok = resolveSearch({ title: 'write a letter', from: '2026-12-30', to: '2027-01-06', today: '2026-12-30' })
  assert.equal(ok.success, true)
  if (ok.success) assert.equal(ok.data.intentionId, 'study')
})

test('scoring returns a few windows with reasons and no numeric scores', () => {
  const out = scoreWindows({
    intentionId: 'study',
    from: '2026-12-30',
    to: '2027-01-06',
    now: new Date('2026-12-30T15:00:00Z'),
    lat: 40.7,
    lng: -74,
    timeZone: 'America/New_York',
    natalChart: natal,
  })
  assert.ok(out.windows.length >= 2, `got ${out.windows.length}`)
  assert.ok(out.candidateCount > 10)
  const slots = new Set(out.windows.map((w) => w.slot))
  assert.ok(slots.has('strongest') || slots.has('also'))
  for (const w of out.windows) {
    assert.ok(['Strong', 'Good', 'Workable', 'Gentle'].includes(w.tier))
    assert.equal('score' in w, false)
    assert.ok(w.reasonsFor.length + w.reasonsAgainst.length >= 1)
    for (const r of [...w.reasonsFor, ...w.reasonsAgainst]) {
      assert.ok(r.basis in BASIS_LABEL)
      assert.ok(r.text.length > 8)
    }
    for (const s of walkStrings(w)) {
      for (const re of BANNED) assert.equal(re.test(s), false, s)
    }
  }
})

test('tonight is still offered when the range includes today', () => {
  const out = scoreWindows({
    intentionId: 'begin',
    from: '2026-12-30',
    to: '2026-12-31',
    now: new Date('2026-12-30T18:00:00Z'),
    lat: 40.7,
    lng: -74,
    timeZone: 'America/New_York',
    natalChart: null,
  })
  assert.ok(out.windows.some((w) => w.slot === 'tonight' || w.date === '2026-12-30'))
})

test('a begin search on the 3 March 2026 eclipse is not Strong and carries a caution', () => {
  const out = scoreWindows({
    intentionId: 'begin',
    from: '2026-03-03',
    to: '2026-03-03',
    now: new Date('2026-03-02T12:00:00Z'),
    lat: 40.7,
    lng: -74,
    timeZone: 'America/New_York',
    natalChart: null,
  })
  assert.ok(out.windows.length >= 1)
  for (const w of out.windows) {
    assert.notEqual(w.tier, 'Strong')
    assert.equal(w.caution, true)
    assert.ok(w.reasonsAgainst.some((r) => /eclipse/i.test(r.text) && /astrologers often/i.test(r.text) && !/\bA annular\b/.test(r.text)))
    for (const s of walkStrings(w)) {
      for (const re of BANNED) assert.equal(re.test(s), false, s)
    }
  }
})

test('eclipse caution follows the local date across a year boundary and a time zone', () => {
  const tokyo = scoreWindows({
    intentionId: 'ask',
    from: '2029-01-01',
    to: '2029-01-01',
    now: new Date('2028-12-30T00:00:00Z'),
    lat: 35.7,
    lng: 139.7,
    timeZone: 'Asia/Tokyo',
    natalChart: null,
  })
  assert.ok(tokyo.windows.length >= 1)
  for (const w of tokyo.windows) {
    assert.notEqual(w.tier, 'Strong')
    assert.ok(w.reasonsAgainst.some((r) => /2029-01-01/.test(r.text) && /eclipse/i.test(r.text)))
  }

  const losAngeles = scoreWindows({
    intentionId: 'begin',
    from: '2026-08-27',
    to: '2026-08-27',
    now: new Date('2026-08-26T12:00:00Z'),
    lat: 34.05,
    lng: -118.25,
    timeZone: 'America/Los_Angeles',
    natalChart: null,
  })
  assert.ok(losAngeles.windows.some((w) => w.reasonsAgainst.some((r) => /2026-08-27/.test(r.text) && /eclipse/i.test(r.text))))
  for (const w of losAngeles.windows) assert.notEqual(w.tier, 'Strong')

  const clear = scoreWindows({
    intentionId: 'begin',
    from: '2026-03-06',
    to: '2026-03-06',
    now: new Date('2026-03-05T12:00:00Z'),
    lat: 40.7,
    lng: -74,
    timeZone: 'America/New_York',
    natalChart: null,
  })
  assert.equal(clear.windows.some((w) => w.reasonsAgainst.some((r) => /eclipse/i.test(r.text))), false)

  const release = scoreWindows({
    intentionId: 'release',
    from: '2026-03-03',
    to: '2026-03-03',
    now: new Date('2026-03-02T12:00:00Z'),
    lat: 40.7,
    lng: -74,
    timeZone: 'America/New_York',
    natalChart: null,
  })
  assert.equal(release.windows.some((w) => w.reasonsAgainst.some((r) => /eclipse/i.test(r.text))), false)
})

test('the scoring engine stays free of the flag, the database, and Next', () => {
  const files = [
    'lib/timing/score-windows.ts',
    'lib/timing/sky-cache.ts',
    'lib/timing/eclipses.ts',
    'lib/timing/hours.ts',
    'lib/timing/dignity.ts',
    'lib/blueprint/year-anchors.ts',
  ]
  for (const file of files) {
    const src = readFileSync(file, 'utf8')
    assert.equal(/from ['"]next/.test(src), false, file)
    assert.equal(src.includes('server-only'), false, file)
    assert.equal(src.includes('supabase'), false, file)
    assert.equal(src.includes('dateFinderEnabled'), false, file)
    assert.equal(src.includes('process.env'), false, file)
  }
  const service = readFileSync('lib/timing/service.ts', 'utf8')
  assert.equal(service.includes('dateFinderEnabled'), false)
  assert.equal(service.includes('KIAROS_DATE_FINDER'), true)
})

test('copy strings stay inside the voice rules', () => {
  for (const s of walkStrings({ PAGE, BASIS_LABEL })) {
    for (const re of BANNED) assert.equal(re.test(s), false, s)
  }
})

test('personal tuning ignores immature studies and thin outcome lists', () => {
  const days = dateSeries('2026-01-01', '2026-01-08')
  const study: Study = {
    id: 'a',
    title: 'Did I rest?',
    condition_type: 'lunar_sign',
    condition_key: 'Pisces',
    started: days[0],
    finished: null,
    direction: 'more',
  }
  const observations: Observation[] = days.map((day, i) => ({
    day,
    note: '',
    matched: i % 2 === 0,
    outcome: i % 2 === 0 ? 'yes' : 'no',
  }))
  assert.equal(nudgesFromStudies([{ study, observations }], days[days.length - 1]).length, 0)
  assert.equal(
    nudgesFromOutcomes(
      [
        { intention_id: 'rest', outcome: 'well', hour_ruler: 'Moon' },
        { intention_id: 'rest', outcome: 'hard', hour_ruler: 'Mars' },
      ],
      'rest',
    ).length,
    0,
  )
})

test('0089 keeps choices private to their member', async () => {
  const db = new PGlite()
  const A = '00000000-0000-0000-0000-00000000000a'
  const B = '00000000-0000-0000-0000-00000000000b'
  const one = async (q: string) => Object.values((await db.query<Record<string, unknown>>(q)).rows[0] ?? {})[0]
  const as = (w: string) => db.exec(`reset role; set role authenticated; set test.member='${w}'`)
  try {
    await db.exec(`create role authenticated; create role anon; create role service_role bypassrls;
      create function app_current_clerk_user_id() returns text language sql as $$select current_setting('test.member', true)$$;
      create table user_profiles(id uuid primary key, clerk_user_id text);
      create table plan_items(id uuid primary key default gen_random_uuid());
      insert into user_profiles values ('${A}','a'),('${B}','b');
      grant select on user_profiles to authenticated;
      grant select on plan_items to authenticated;`)
    const sql = readFileSync('supabase/migrations/0089_date_finder.sql', 'utf8')
    await db.exec(sql)
    await db.exec(sql)
    await as('a')
    await db.exec(`insert into date_finder_settings(user_id, personal_tuning) values ('${A}', true)`)
    await db.exec(`insert into date_finder_choices(
      user_id, intention_id, item_date, start_minute, duration_minutes, window_start, window_end, hour_ruler, slot, tier
    ) values ('${A}', 'rest', '2026-12-31', 600, 50, '2026-12-31T15:00:00Z', '2026-12-31T16:00:00Z', 'Moon', 'tonight', 'Good')`)
    await assert.rejects(
      db.exec(`insert into date_finder_choices(
        user_id, intention_id, item_date, start_minute, duration_minutes, window_start, window_end, hour_ruler, slot, tier
      ) values ('${B}', 'rest', '2026-12-31', 600, 50, '2026-12-31T15:00:00Z', '2026-12-31T16:00:00Z', 'Moon', 'tonight', 'Good')`),
    )
    assert.equal(await one('select count(*)::int from date_finder_choices'), 1)
    await as('b')
    assert.equal(await one('select count(*)::int from date_finder_choices'), 0)
    assert.equal(await one('select count(*)::int from date_finder_settings'), 0)
    await as('a')
    await db.exec(`update date_finder_choices set outcome = 'well'`)
    assert.equal(await one(`select outcome from date_finder_choices`), 'well')
  } finally {
    await db.close()
  }
})
