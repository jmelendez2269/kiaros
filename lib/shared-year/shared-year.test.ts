import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { computeNatalChart } from '@/lib/ephemeris/astronomia-adapter'
import { isSharedYearEnabled } from './flag'
import { connectionReading, rewriteTransitTitle } from './model'
import { chartConnections, findSharedWindows, yearTransits } from './sky'
import { hashInviteToken, inviteTokenLooksValid, newInviteToken } from './token'

const chartA = computeNatalChart({
  date: '1991-05-15', time: '08:20', timezone: 'America/New_York', lat: 40.7, lng: -74, timeUnknown: false,
}, 'whole_sign')
const chartB = computeNatalChart({
  date: '1988-11-02', time: '19:40', timezone: 'America/Chicago', lat: 41.88, lng: -87.63, timeUnknown: false,
}, 'whole_sign')

test('the shared year flag is off by default', () => {
  const previous = process.env.KIAROS_SHARED_YEAR
  delete process.env.KIAROS_SHARED_YEAR
  assert.equal(isSharedYearEnabled(), false)
  process.env.KIAROS_SHARED_YEAR = 'true'
  assert.equal(isSharedYearEnabled(), true)
  if (previous === undefined) delete process.env.KIAROS_SHARED_YEAR
  else process.env.KIAROS_SHARED_YEAR = previous
})

test('invite tokens are stored only as hashes', () => {
  const token = newInviteToken()
  assert.equal(inviteTokenLooksValid(token), true)
  const hash = hashInviteToken(token)
  assert.match(hash, /^[a-f0-9]{64}$/)
  assert.notEqual(hash, token)
  assert.equal(hashInviteToken(token), hash)
})

test('year transits and chart connections stay derived', () => {
  const transits = yearTransits(chartA, 2027, true, 'Rio')
  assert.ok(transits.length > 0)
  for (const transit of transits) {
    assert.equal(transit.title.includes('1991'), false)
    assert.equal(/\d+\.\d+/.test(transit.title), false)
  }
  const rewritten = rewriteTransitTitle('Saturn squares your Moon', false, 'Rio')
  assert.equal(rewritten, "Saturn squares Rio's Moon")
  const connections = chartConnections(
    { displayName: 'June', date: '1991-05-15', time: '08:20', timeUnknown: false, city: 'New York', timezone: 'America/New_York', latitude: 40.7, longitude: -74 },
    { displayName: 'Rio', date: '1988-11-02', time: '19:40', timeUnknown: false, city: 'Chicago', timezone: 'America/Chicago', latitude: 41.88, longitude: -87.63 },
    'partner',
    true,
    'Rio',
  )
  assert.equal(connections.connections.length, 3)
  for (const connection of connections.connections) {
    assert.match(connection.reading, /Astrologers often read/)
    assert.equal(connection.line.includes('1991'), false)
    assert.equal(connection.line.includes('08:20'), false)
  }
  assert.match(connectionReading('flowing', 'Emotional Attunement'), /Astrologers often read/)
})

test('windows name a reason for each person', () => {
  const windows = findSharedWindows({
    chartA, chartB, nameA: 'June', nameB: 'Rio', purpose: 'rest', from: '2027-01-01', to: '2027-03-31',
  })
  assert.ok(windows.length <= 5)
  for (const window of windows) {
    assert.ok(window.days >= 2)
    assert.equal(window.people[0].name, 'June')
    assert.equal(window.people[1].name, 'Rio')
    assert.ok(window.people[0].reasons.length > 0)
    assert.ok(window.people[1].reasons.length > 0)
  }
})

test('copy avoids banned marks and phrases', () => {
  const files = [
    'lib/shared-year/model.ts',
    'components/shared-year/SharedYearHome.tsx',
    'components/shared-year/SharedYearSpace.tsx',
    'components/shared-year/JoinInvite.tsx',
    'app/(app)/year/shared/page.tsx',
    'app/shared-year/join/[token]/page.tsx',
    'app/shared-year/page.tsx',
    'components/shared-year/SharedYearSetupLink.tsx',
  ]
  const banned = [/—/, /–/, / & /, /you need/i, /you should/i, /you must/i, /\bactually\b/i, /\bgenuinely\b/i, /rather than/i, /\bOracle\b/]
  for (const file of files) {
    const text = readFileSync(file, 'utf8')
    for (const pattern of banned) assert.equal(pattern.test(text), false, `${file} ${pattern}`)
  }
})

test('acceptInvite uses the atomic join function', () => {
  const source = readFileSync('lib/shared-year/service.ts', 'utf8')
  const accept = source.slice(source.indexOf('export async function acceptInvite'), source.indexOf('export async function loadSpace'))
  assert.match(accept, /shared_year_accept_invite/)
  assert.equal(accept.includes(".from('shared_year_members')"), false)
  assert.equal(accept.includes(".from('shared_year_invites')"), false)
  assert.equal(accept.includes(".from('shared_year_spaces')"), false)
})

test('0093 keeps a shared year private to its two members', async () => {
  const db = new PGlite()
  const A = '00000000-0000-0000-0000-00000000000a'
  const B = '00000000-0000-0000-0000-00000000000b'
  const C = '00000000-0000-0000-0000-00000000000c'
  const one = async (q: string) => Object.values((await db.query<Record<string, unknown>>(q)).rows[0] ?? {})[0]
  const as = (who: string) => db.exec(`reset role; set role authenticated; set test.member='${who}'`)
  try {
    await db.exec(`create role authenticated; create role anon; create role service_role bypassrls;
      create function app_current_clerk_user_id() returns text language sql as $$select current_setting('test.member', true)$$;
      create table user_profiles(id uuid primary key, clerk_user_id text, display_name text, natal_chart jsonb);
      insert into user_profiles values
        ('${A}','a','June','{}'::jsonb),
        ('${B}','b','Rio','{}'::jsonb),
        ('${C}','c','Sam','{}'::jsonb);
      grant select on user_profiles to authenticated;`)
    const sql = readFileSync('supabase/migrations/0093_shared_year.sql', 'utf8')
    await db.exec(sql)
    await db.exec(sql)

    await db.exec(`reset role; set role service_role;
      insert into shared_year_spaces(id, user_id, relationship, plan_year, status)
        values ('00000000-0000-0000-0000-0000000000d1','${A}','partner',2027,'open');
      insert into shared_year_members(user_id, space_id) values ('${A}','00000000-0000-0000-0000-0000000000d1');
      insert into shared_year_invites(user_id, space_id, token_hash, relationship, expires_at)
        values ('${A}','00000000-0000-0000-0000-0000000000d1','${'a'.repeat(64)}','partner', now() + interval '7 days');`)

    await as('b')
    const preview = await db.query<{ open: boolean; inviter_name: string }>(`select open, inviter_name from shared_year_preview_invite('${'a'.repeat(64)}')`)
    assert.equal(preview.rows[0]?.open, true)
    assert.equal(preview.rows[0]?.inviter_name, 'June')
    const spaceId = await one(`select shared_year_accept_invite('${'a'.repeat(64)}')`)
    assert.equal(spaceId, '00000000-0000-0000-0000-0000000000d1')
    await assert.rejects(db.query(`select shared_year_accept_invite('${'a'.repeat(64)}')`))

    await as('c')
    await assert.rejects(db.query(`select shared_year_accept_invite('${'a'.repeat(64)}')`))
    await db.exec(`reset role; set role service_role`)
    await assert.rejects(db.query(`insert into shared_year_members(user_id, space_id) values ('${C}','00000000-0000-0000-0000-0000000000d1')`))

    await db.exec(`reset role; set role service_role;
      insert into shared_year_intentions(user_id, space_id, body) values ('${A}','00000000-0000-0000-0000-0000000000d1','Keep Sunday slow');
      insert into shared_year_journal_notes(user_id, space_id, entry_date, title, body)
        values ('${B}','00000000-0000-0000-0000-0000000000d1','2027-01-04','A note','Shared words');`)

    await as('b')
    await db.query(`update shared_year_journal_notes set withdrawn_at = now() where user_id = '${B}'`)
    assert.equal(await one(`select count(*)::int from shared_year_journal_notes`), 1)
    await as('a')
    assert.equal(await one(`select count(*)::int from shared_year_journal_notes`), 0)
    await as('c')
    await db.query(`update shared_year_journal_notes set withdrawn_at = now()`)
    assert.equal(await one(`select count(*)::int from shared_year_journal_notes`), 0)
    await as('a')
    await assert.rejects(db.query(`insert into shared_year_intentions(user_id, space_id, body) values ('${A}','00000000-0000-0000-0000-0000000000d1','Nope')`))
    await assert.rejects(db.query(`insert into shared_year_members(user_id, space_id) values ('${C}','00000000-0000-0000-0000-0000000000d1')`))
    await db.query(`select shared_year_add_intention('00000000-0000-0000-0000-0000000000d1', 'A second line')`)

    await db.exec(`reset role; set role service_role;
      update shared_year_journal_notes set withdrawn_at = null where user_id = '${B}';`)

    await as('a')
    assert.equal(await one(`select count(*)::int from shared_year_spaces`), 1)
    assert.equal(await one(`select count(*)::int from shared_year_intentions where body = 'Keep Sunday slow'`), 1)
    assert.equal(await one(`select body from shared_year_journal_notes`), 'Shared words')
    await assert.rejects(db.query('select token_hash from shared_year_invites'))

    await as('b')
    assert.equal(await one(`select count(*)::int from shared_year_members`), 2)
    assert.equal(await one(`select count(*)::int from shared_year_invites`), 0)

    await as('c')
    assert.equal(await one(`select count(*)::int from shared_year_spaces`), 0)
    assert.equal(await one(`select count(*)::int from shared_year_members`), 0)
    assert.equal(await one(`select count(*)::int from shared_year_intentions`), 0)
    assert.equal(await one(`select count(*)::int from shared_year_journal_notes`), 0)
    assert.equal(await one(`select count(*)::int from shared_year_invites`), 0)
    await assert.rejects(db.query(`select shared_year_leave('00000000-0000-0000-0000-0000000000d1')`))

    await as('a')
    await db.query(`select shared_year_leave('00000000-0000-0000-0000-0000000000d1')`)
    await db.exec(`reset role; set role service_role`)
    assert.equal(await one(`select count(*)::int from shared_year_intentions`), 0)
    assert.equal(await one(`select count(*)::int from shared_year_journal_notes`), 0)
    await as('b')
    assert.equal(await one(`select count(*)::int from shared_year_intentions`), 0)
    assert.equal(await one(`select count(*)::int from shared_year_journal_notes`), 0)
    await as('c')
    assert.equal(await one(`select count(*)::int from shared_year_spaces`), 0)
  } finally {
    await db.close()
  }
})
