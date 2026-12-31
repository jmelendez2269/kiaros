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
  assert.equal(profileSchema.safeParse({ displayName: 'Ada', bio: '', websiteUrl: 'ftp://x' }).success, false)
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
      create table user_profiles(id uuid primary key, clerk_user_id text);
      insert into user_profiles values ('${A}','a'),('${C}','c'),('${S}','s');
      grant select on user_profiles to authenticated;`)
    const sql = readFileSync('supabase/migrations/0092_astrologer_practice.sql', 'utf8')
    await db.exec(sql)
    await db.exec(sql)

    await as('a')
    await db.exec(`insert into practice_profiles(user_id, display_name, bio, referral_code)
      values ('${A}', 'Ada Vale', 'Year readings', 'adavale1')`)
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
    await db.exec(`insert into practice_guides(user_id, title, credit, original_url, plan_year, share_code, published_at)
      values ('${A}', 'Year companion', 'Ada Vale', 'https://example.com/year', 2027, 'guidead1', now())`)
    const guide = String(await one(`select id from practice_guides`))
    await db.exec(`insert into practice_guide_entries(user_id, guide_id, occurs_on, title, body)
      values ('${A}', '${guide}', '2027-04-02', 'April opening', 'From the forecast')`)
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
  } finally {
    await db.close()
  }
})
