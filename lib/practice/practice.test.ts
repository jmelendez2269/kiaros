import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { isPracticeEnabled } from './flag'
import { practiceCalendarFile, upcomingMoments } from './model'
import { hashInviteToken, newInviteToken } from './tokens'
import { httpUrl, optionalHttpUrl, profileSchema } from './schema'

test('practice flag stays off unless set', () => {
  assert.equal(isPracticeEnabled(undefined), false)
  assert.equal(isPracticeEnabled(''), false)
  assert.equal(isPracticeEnabled('true'), true)
})

test('links must be http or https', () => {
  assert.equal(httpUrl.safeParse('https://example.com/year').success, true)
  assert.equal(httpUrl.safeParse('javascript:alert(1)').success, false)
  assert.equal(optionalHttpUrl.parse(''), null)
  assert.equal(profileSchema.safeParse({ displayName: 'Ada', bio: 'Year readings', websiteUrl: 'ftp://x' }).success, false)
  assert.equal(profileSchema.safeParse({ displayName: 'Ada', bio: 'Year readings', websiteUrl: 'https://example.com' }).success, true)
})

test('calendar file carries dates and skips private notes', () => {
  const file = practiceCalendarFile(
    [{ id: 'm1', occurs_on: '2027-03-21', title: 'Spring threshold', body: 'Named in session' }],
    new Date('2026-12-30T12:00:00Z'),
    'After the reading',
  )
  assert.match(file, /DTSTART;VALUE=DATE:20270321/)
  assert.match(file, /SUMMARY:Spring threshold/)
  assert.doesNotMatch(file, /private note/)
  assert.deepEqual(upcomingMoments([{ occurs_on: '2026-01-01' }, { occurs_on: '2027-03-21' }], '2026-12-30').map((r) => r.occurs_on), ['2027-03-21'])
})

test('0092 keeps notes private and recaps visible only after send', async () => {
  const db = new PGlite()
  const A = '00000000-0000-0000-0000-00000000000a'
  const C = '00000000-0000-0000-0000-00000000000c'
  const S = '00000000-0000-0000-0000-00000000000b'
  const one = async (q: string) => Object.values((await db.query<Record<string, unknown>>(q)).rows[0] ?? {})[0]
  const as = (w: string) => db.exec(`reset role; set role authenticated; set test.member='${w}'`)
  try {
    await db.exec(`create role authenticated; create role anon; create role service_role bypassrls;
      create function app_current_clerk_user_id() returns text language sql as $$select current_setting('test.member', true)$$;
      create table user_profiles(id uuid primary key, clerk_user_id text, created_at timestamptz not null default now());
      create table product_entitlements(id uuid primary key default gen_random_uuid(), user_id uuid, status text);
      insert into user_profiles(id, clerk_user_id) values ('${A}','a'),('${C}','c'),('${S}','s');
      grant select on user_profiles to authenticated;`)
    const sql = readFileSync('supabase/migrations/0092_astrologer_practice.sql', 'utf8')
    await db.exec(sql)
    await db.exec(sql)

    await as('a')
    await db.exec(`insert into practice_profiles(user_id, display_name, bio, website_url, referral_code)
      values ('${A}', 'Ada Vale', 'Year readings', 'https://example.com', 'adavale1')`)
    assert.equal(await one(`select status from practice_profiles`), 'pending')
    await assert.rejects(db.exec(`insert into practice_spaces(user_id, title, themes)
      values ('${A}', 'Too soon', array['work'])`))
    await db.exec(`reset role; update practice_profiles set status = 'approved', approved_name = display_name where user_id = '${A}'`)
    await as('a')
    await db.exec(`insert into practice_spaces(user_id, title, themes)
      values ('${A}', 'After March', array['work','home'])`)
    const space = String(await one(`select id from practice_spaces`))
    await db.exec(`insert into practice_moments(user_id, space_id, occurs_on, title, body)
      values ('${A}', '${space}', '2027-03-21', 'Spring threshold', 'Named in session')`)
    const token = newInviteToken()
    const hash = hashInviteToken(token)
    await db.exec(`insert into practice_invites(user_id, space_id, token_hash, expires_at)
      values ('${A}', '${space}', '${hash}', now() + interval '14 days')`)
    await assert.rejects(db.query('select token_hash from practice_invites'))
    assert.equal(await one(`select count(*)::int from practice_invites`), 1)

    await as('s')
    assert.equal(await one(`select count(*)::int from practice_spaces`), 0)
    assert.equal(await one(`select count(*)::int from practice_moments`), 0)
    assert.equal(await one(`select practice_accept_invite('${hashInviteToken('not-the-token-value-xx')}')`).catch(() => 'fail'), 'fail')

    await as('c')
    const preview = await db.query<{ title: string }>(`select title from practice_invite_preview('${hash}')`)
    assert.equal(preview.rows[0]?.title, 'After March')
    assert.equal(await one(`select practice_accept_invite('${hash}')`), space)
    await assert.rejects(db.query(`select practice_accept_invite('${hash}')`))
    const moment = String(await one(`select id from practice_client_moments('${space}')`))
    await db.exec(`insert into practice_notes(user_id, space_id, moment_id, body)
      values ('${C}', '${space}', '${moment}', 'Private note from the client')`)
    assert.equal(await one(`select body from practice_notes`), 'Private note from the client')

    await as('a')
    assert.equal(await one(`select count(*)::int from practice_notes`), 0)
    assert.equal(await one(`select count(*)::int from practice_recaps`), 0)

    await as('s')
    assert.equal(await one(`select count(*)::int from practice_notes`), 0)
    assert.equal(await one(`select count(*)::int from practice_spaces`), 0)

    await as('c')
    const note = String(await one(`select id from practice_notes`))
    await db.query(`select practice_send_recap('${space}', array['${note}']::uuid[], 'For our next sitting')`)
    await as('a')
    assert.equal(await one(`select covering_note from practice_recaps`), 'For our next sitting')
    assert.equal(await one(`select note_body from practice_recap_items`), 'Private note from the client')
    assert.equal(await one(`select count(*)::int from practice_notes`), 0)

    await as('a')
    await db.exec(`insert into practice_guides(user_id, title, original_url, plan_year, share_code)
      values ('${A}', 'Year companion', 'https://example.com/year', 2027, 'guidead1')`)
    const guide = String(await one(`select id from practice_guides`))
    assert.equal(await one(`select credit from practice_guides`), 'Ada Vale')
    await db.exec(`insert into practice_guide_entries(user_id, guide_id, occurs_on, title, body)
      values ('${A}', '${guide}', '2027-04-02', 'April opening', 'From the forecast')`)
    await db.query(`select practice_publish_guide('${guide}')`)
    await as('c')
    await db.query(`select practice_follow_guide('guidead1')`)
    const entry = String(await one(`select id from practice_guide_entries`))
    await db.exec(`insert into practice_guide_reflections(user_id, guide_id, entry_id, body)
      values ('${C}', '${guide}', '${entry}', 'Private reflection')`)
    await as('a')
    assert.equal(await one(`select count(*)::int from practice_guide_reflections`), 0)
    await as('s')
    assert.equal(await one(`select count(*)::int from practice_guide_reflections`), 0)
    await as('c')
    assert.equal(await one(`select source from practice_referrals`), 'invite')
    await db.query(`select practice_unfollow_guide('${guide}')`)
    assert.equal(await one(`select unfollowed_at is not null from practice_guide_follows`), true)

    await as('c')
    await db.query(`select practice_end_space('${space}')`)
    await as('a')
    assert.equal(await one(`select status from practice_spaces`), 'ended')
    await assert.rejects(db.exec(`update practice_spaces set status = 'open', client_user_id = '${S}' where id = '${space}'`))
    await assert.rejects(db.exec(`insert into practice_moments(user_id, space_id, occurs_on, title, body)
      values ('${A}', '${space}', '2027-05-01', 'Later', '')`))

    await as('c')
    assert.equal(await one(`select body from practice_notes`), 'Private note from the client')
    await assert.rejects(db.exec(`update practice_notes set body = 'Changed after close' where id = '${note}'`))
    assert.equal(await one(`select count(*)::int from practice_client_moments('${space}')`), 1)
  } finally {
    await db.close()
  }
})

test('0092 blocks direct writes, cross-space notes, old accounts and republish', async () => {
  const db = new PGlite()
  const A = '00000000-0000-0000-0000-00000000000a'
  const C = '00000000-0000-0000-0000-00000000000c'
  const S = '00000000-0000-0000-0000-00000000000b'
  const OLD = '00000000-0000-0000-0000-00000000000d'
  const one = async (q: string) => Object.values((await db.query<Record<string, unknown>>(q)).rows[0] ?? {})[0]
  const as = (w: string) => db.exec(`reset role; set role authenticated; set test.member='${w}'`)
  try {
    await db.exec(`create role authenticated; create role anon; create role service_role bypassrls;
      create function app_current_clerk_user_id() returns text language sql as $$select current_setting('test.member', true)$$;
      create table user_profiles(id uuid primary key, clerk_user_id text, created_at timestamptz not null default now());
      create table product_entitlements(id uuid primary key default gen_random_uuid(), user_id uuid, status text);
      insert into user_profiles(id, clerk_user_id, created_at) values
        ('${A}','a', now()), ('${C}','c', now()), ('${S}','s', now()), ('${OLD}','o', now() - interval '40 days');
      insert into product_entitlements(user_id, status) values ('${S}', 'active');
      grant select on user_profiles to authenticated;`)
    await db.exec(readFileSync('supabase/migrations/0092_astrologer_practice.sql', 'utf8'))

    await as('a')
    await assert.rejects(db.exec(`insert into practice_profiles(user_id, display_name, bio, website_url, referral_code, status, approved_name)
      values ('${A}', 'Ada Vale', 'Year readings', 'https://example.com', 'adavale1', 'approved', 'Someone Else')`))
    await db.exec(`insert into practice_profiles(user_id, display_name, bio, website_url, referral_code)
      values ('${A}', 'Ada Vale', 'Year readings', 'https://example.com', 'adavale1')`)
    assert.equal(await one(`select status from practice_profiles`), 'pending')
    assert.equal(await one(`select approved_name from practice_profiles`), null)
    await assert.rejects(db.exec(`update practice_profiles set status = 'approved', approved_name = 'Ada Vale'`))
    await db.exec(`reset role; update practice_profiles set status = 'approved', approved_name = 'Ada Vale' where user_id = '${A}'`)

    await as('a')
    await db.exec(`insert into practice_spaces(user_id, title) values ('${A}', 'First space')`)
    const first = String(await one(`select id from practice_spaces where title = 'First space'`))
    await db.exec(`insert into practice_spaces(user_id, title) values ('${A}', 'Second space')`)
    const second = String(await one(`select id from practice_spaces where title = 'Second space'`))
    await db.exec(`insert into practice_moments(user_id, space_id, occurs_on, title) values ('${A}', '${first}', '2027-03-21', 'First moment')`)
    await db.exec(`insert into practice_moments(user_id, space_id, occurs_on, title) values ('${A}', '${second}', '2027-04-02', 'Secret title')`)
    const firstMoment = String(await one(`select id from practice_moments where space_id = '${first}'`))
    const secondMoment = String(await one(`select id from practice_moments where space_id = '${second}'`))
    await assert.rejects(db.exec(`update practice_spaces set client_user_id = '${C}' where id = '${first}'`))
    await assert.rejects(db.exec(`update practice_spaces set status = 'ended' where id = '${first}'`))

    const token = newInviteToken()
    const hash = hashInviteToken(token)
    await db.exec(`insert into practice_invites(user_id, space_id, token_hash, expires_at)
      values ('${A}', '${first}', '${hash}', now() + interval '14 days')`)
    const token2 = newInviteToken()
    await db.exec(`insert into practice_invites(user_id, space_id, token_hash, expires_at)
      values ('${A}', '${second}', '${hashInviteToken(token2)}', now() + interval '14 days')`)

    await as('s')
    assert.equal(await one(`select practice_accept_invite('${hash}')`), first)
    assert.equal(await one(`select count(*)::int from practice_referrals`), 0)
    await assert.rejects(db.exec(`insert into practice_notes(user_id, space_id, moment_id, body)
      values ('${S}', '${first}', '${secondMoment}', 'Wrong space')`))
    await db.exec(`insert into practice_notes(user_id, space_id, moment_id, body)
      values ('${S}', '${first}', '${firstMoment}', 'Own note')`)

    await as('c')
    assert.equal(await one(`select practice_accept_invite('${hashInviteToken(token2)}')`), second)
    assert.equal(await one(`select source from practice_referrals where user_id = '${C}'`), 'invite')
    await assert.rejects(db.exec(`insert into practice_notes(user_id, space_id, moment_id, body)
      values ('${C}', '${second}', '${firstMoment}', 'Borrowed title')`))

    await as('o')
    const oldToken = newInviteToken()
    await db.exec(`reset role`)
    await db.exec(`insert into practice_spaces(user_id, title) values ('${A}', 'Old member space')`)
    const third = String(await one(`select id from practice_spaces where title = 'Old member space'`))
    await db.exec(`insert into practice_invites(user_id, space_id, token_hash, expires_at)
      values ('${A}', '${third}', '${hashInviteToken(oldToken)}', now() + interval '14 days')`)
    await as('o')
    assert.equal(await one(`select practice_accept_invite('${hashInviteToken(oldToken)}')`), third)
    assert.equal(await one(`select count(*)::int from practice_referrals where user_id = '${OLD}'`), 0)

    await as('s')
    assert.equal(await one(`select count(*)::int from practice_notes`), 1)
    await as('c')
    assert.equal(await one(`select count(*)::int from practice_notes`), 0)
    await as('s')
    await db.query(`select practice_send_recap('${first}', array[(select id from practice_notes limit 1)]::uuid[], '')`)
    await as('a')
    assert.equal(await one(`select moment_title from practice_recap_items`), 'First moment')

    await as('a')
    await db.exec(`insert into practice_guides(user_id, title, original_url, plan_year, share_code)
      values ('${A}', 'Year companion', 'https://example.com/year', 2027, 'guidead1')`)
    const guide = String(await one(`select id from practice_guides`))
    await db.exec(`insert into practice_guide_entries(user_id, guide_id, occurs_on, title) values ('${A}', '${guide}', '2027-04-02', 'April')`)
    await db.query(`select practice_publish_guide('${guide}')`)
    await db.exec(`reset role; update practice_guides set taken_down_at = now(), published_at = null where id = '${guide}'`)
    await as('a')
    await assert.rejects(db.query(`select practice_publish_guide('${guide}')`))
    await assert.rejects(db.exec(`update practice_guides set published_at = now() where id = '${guide}'`))
    await as('c')
    assert.equal((await db.query(`select id from practice_guide_by_code('guidead1')`)).rows.length, 0)
  } finally {
    await db.close()
  }
})
