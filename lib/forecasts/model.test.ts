import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { channelKey, coverage, forDay, stamp, videoSource } from './model'

test('coverage uses calendar months and years and permits weeks across years', () => {
  assert.deepEqual(coverage('2028-02-17', 'Month'), { starts: '2028-02-01', ends: '2028-02-29' })
  assert.deepEqual(coverage('2026-12-30', 'Week'), { starts: '2026-12-30', ends: '2027-01-05' })
  assert.deepEqual(coverage('2027-05-16', 'Year'), { starts: '2027-01-01', ends: '2027-12-31' })
  assert.equal(coverage('2026-02-29', 'Week'), null)
  const revisit = { starts: '2026-01-01', ends: '2026-01-07', revisit: '2026-02-01' }
  const active = { starts: '2026-02-01', ends: '2026-02-28', revisit: null }
  assert.deepEqual(forDay([active, revisit], '2026-02-01'), [revisit, active])
  // The library includes the automatic review day. It does not extend February's coverage.
  assert.deepEqual(forDay([active, revisit], '2026-03-01'), [active])
  assert.deepEqual(forDay([active, revisit], '2026-03-02'), [])
})

test('normalizes YouTube sources and drops unrelated parameters', () => {
  assert.equal(stamp(5027), '1:23:47')
  assert.equal(channelKey('https://www.youtube.com/@MyShow/videos'), '@myshow')
  assert.equal(channelKey('https://youtube.com/channel/UCjeqviBoLp-rsvPaelT8b5Q'), 'UCjeqviBoLp-rsvPaelT8b5Q')
  assert.equal(channelKey('https://example.org/@me'), null)
  const match = { video: 'hXfehfVATb4', seconds: 5027 }
  assert.deepEqual(videoSource('https://youtu.be/hXfehfVATb4?si=abc&t=1h23m47s'), match)
  assert.deepEqual(videoSource('https://www.youtube.com/watch?v=hXfehfVATb4', '1:23:47'), match)
  assert.equal(videoSource('https://youtu.be/hXfehfVATb4', '1:99'), null)
  assert.equal(videoSource('https://example.com/watch?v=hXfehfVATb4'), null)
})

test('library date filter includes automatic reminders and removes them after a review', () => {
  const original = { starts: '2026-12-01', ends: '2026-12-07', revisit: null }
  const deferred = { ...original, reviewed_on: '2026-12-08', outcome: 'early' as const }
  const done = { ...original, reviewed_on: '2026-12-15', outcome: 'different' as const }
  assert.deepEqual(forDay([original, deferred, done], '2026-12-08'), [original])
  assert.deepEqual(forDay([original, deferred, done], '2026-12-15'), [deferred])
})

test('forecast migration isolates owners and cascades links without losing notes on unfollow', async () => {
  const db = new PGlite()
  try {
    await db.exec(`
      create role authenticated; create role anon;
      create table user_profiles(id uuid primary key, clerk_user_id text);
      grant select on user_profiles to authenticated;
      create function app_current_clerk_user_id() returns text language sql as
        $$ select current_setting('test.member') $$;
      insert into user_profiles values
        ('00000000-0000-0000-0000-000000000001','a'),
        ('00000000-0000-0000-0000-000000000002','b');`)
    await db.exec(readFileSync('supabase/migrations/0071_forecasts.sql', 'utf8'))
    const count = async (table: string) =>
      (await db.query<{ n: number }>('select count(*)::int n from ' + table)).rows[0].n
    await db.exec(`
      set role authenticated;
      set test.member='a';
      insert into forecast_channels(user_id,name,channel) select id,'Show','@show' from user_profiles where clerk_user_id='a';
      insert into forecasts(user_id,astrologer,title,video,cadence,starts,ends,note)
        select id,'Show','Year','hXfehfVATb4','Year','2026-01-01','2026-12-31','Private' from user_profiles where clerk_user_id='a';
      insert into forecast_links(user_id,forecast_id,kind,target) select user_id,id,'topic','theme:rest' from forecasts;
      set test.member='b';`)
    await db.exec("reset role; update forecasts set reflection='Old';")
    await db.exec(readFileSync('supabase/migrations/0077_forecast_reviews.sql', 'utf8'))
    await db.exec('set role authenticated')
    assert.equal(await count('forecast_reviews'), 0)
    await db.exec(
      "set test.member='a';update forecasts set reflection='Later',outcome='early',reviewed_on=current_date",
    )
    assert.equal(await count('forecast_reviews'), 2)
    await db.exec("update forecasts set reflection='Later';update forecasts set note='New note'")
    assert.equal(await count('forecast_reviews'), 2)
    await db.exec("set test.member='b'")
    assert.equal(await count('forecast_reviews'), 0)
    await db.exec("delete from forecast_reviews;set test.member='a'")
    assert.equal(await count('forecast_reviews'), 2)
    await db.exec("update forecasts set reflection='',reviewed_on=null,outcome=null")
    assert.equal(await count('forecast_reviews'), 0)
    await db.exec("update forecasts set outcome='different',reviewed_on=current_date;set test.member='b'")
    for (const table of ['forecast_channels', 'forecasts', 'forecast_links'])
      assert.equal(await count(table), 0)
    await assert.rejects(
      db.exec(
        "insert into forecast_channels(user_id,name,channel) select id,'Test','@test' from user_profiles where clerk_user_id='a'",
      ),
    )
    await db.exec("set test.member='a'; delete from forecast_channels;")
    assert.equal(await count('forecasts'), 1)
    assert.equal(await count('forecast_links'), 1)
    await db.exec('delete from forecasts')
    assert.equal(await count('forecast_reviews'), 0)
    assert.equal(await count('forecast_links'), 0)
  } finally {
    await db.close()
  }
})
