import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { consentFrom, ifShared } from './consent'

test('consent defaults on, tolerates a missing migration and fails closed otherwise', async () => {
  assert.deepEqual(consentFrom({ data: null, error: null }), { checkIns: true, plans: true, available: true, failed: false })
  assert.equal(consentFrom({ data: { include_check_ins: false, include_plans: true }, error: null }).checkIns, false)
  assert.deepEqual(consentFrom({ data: null, error: { code: '42703' } }), { checkIns: true, plans: true, available: false, failed: false })
  assert.deepEqual(consentFrom({ data: null, error: { code: '57014' } }), { checkIns: false, plans: false, available: false, failed: true })
  const read = async () => ({ data: [1], error: null })
  assert.deepEqual((await ifShared(false, read)).data, [])
  assert.deepEqual((await ifShared(true, read)).data, [1])
})

const A = '00000000-0000-0000-0000-00000000000a'
const B = '00000000-0000-0000-0000-00000000000b'
const sql = (f: string) => readFileSync(`supabase/migrations/${f}`, 'utf8')

test('0085 clears generated content on withdrawal and leaves other members alone', async () => {
  const db = new PGlite()
  const rows = async (q: string) => (await db.query<Record<string, unknown>>(q)).rows
  const as = (who: string) => db.exec(`reset role; set role authenticated; set test.member='${who}'`)
  const set = (col: string, v: boolean, who = A) =>
    db.exec(`insert into context_preferences(user_id, ${col}) values ('${who}', ${v}) on conflict (user_id) do update set ${col} = excluded.${col}`)
  try {
    await db.exec(`
      create role authenticated; create role anon; create role service_role bypassrls;
      create function app_current_clerk_user_id() returns text language sql as $$select current_setting('test.member', true)$$;
      create table user_profiles(id uuid primary key, clerk_user_id text);
      insert into user_profiles values ('${A}','a'),('${B}','b');
      create table journal_entries(id serial primary key, user_id uuid, entry_date date, mood_tag text);
      create table daily_logs(user_id uuid, log_date date, mood_tag text);
      create table quarterly_reviews(user_id uuid, quarter int, completed_at timestamptz, wins jsonb, challenges jsonb, pivots text, next_quarter_intentions text, stats_snapshot jsonb, ai_summary text);
      create table reflection_preferences(user_id uuid primary key, evidence_revision int default 0);
      create table reflection_reports(user_id uuid, status text, content jsonb, analysis jsonb, sources jsonb, lease_token uuid, lease_until timestamptz, next_attempt_at timestamptz, attempts int);
      create table reflection_report_versions(user_id uuid, content jsonb);
      grant select on user_profiles to authenticated;
      grant all on journal_entries, journal_entries_id_seq to authenticated;`)
    await db.exec(sql('0047_reflections.sql').split('\n').slice(78, 90).join('\n'))
    await db.exec(sql('0052_period_reviews.sql'))
    await db.exec(sql('0053_sky_cycle_reviews.sql'))
    await db.exec(sql('0083_connected_planner.sql').split('\n').slice(67, 77).join('\n'))
    await db.exec(sql('0085_check_in_plan_consent.sql'))
    await db.exec(sql('0085_check_in_plan_consent.sql'))
    for (const u of [A, B]) await db.exec(`
      insert into daily_logs values ('${u}','2026-05-01','calm');
      insert into journal_entries(user_id,entry_date,mood_tag) values ('${u}','2026-05-01','calm');
      insert into period_reviews(user_id,plan_year,period_kind,period_index) values ('${u}',2026,'month',5);
      insert into sky_cycle_reviews(user_id,cycle_id,cycle_kind,start_date,end_date) values ('${u}','c','retrograde','2026-05-01','2026-05-20');
      insert into reflection_reports(user_id,status,content) values ('${u}','ready','{}');
      insert into quarterly_reviews(user_id,quarter,completed_at,wins,stats_snapshot,ai_summary) values
        ('${u}',1,now(),'["rest"]','{"daily_logs_count":4,"goal_linked_tasks_completed":2,"journal_entries_count":3}','summary'),
        ('${u}',2,null,null,'{"periodReviewCache":{}}',null);`)

    await as('a')
    await set('include_forecasts', false)
    await assert.rejects(set('include_plans', false, B))
    await db.exec('reset role')
    assert.equal((await rows('select from period_reviews')).length, 2)

    await as('a')
    await set('include_check_ins', false)
    await db.exec(`insert into journal_entries(user_id,entry_date,mood_tag) values ('${A}','2026-05-01','calm')`)
    await assert.rejects(db.exec('delete from context_preferences'))
    await db.exec('reset role')
    for (const t of ['period_reviews', 'sky_cycle_reviews']) assert.deepEqual(await rows(`select user_id from ${t}`), [{ user_id: B }])
    assert.deepEqual(await rows(`select from journal_entries where user_id='${A}' and mood_tag is not null`), [])
    assert.equal((await rows(`select from journal_entries where user_id='${B}' and mood_tag='calm'`)).length, 1)
    assert.deepEqual(await rows(`select user_id from reflection_reports where content is not null`), [{ user_id: B }])
    assert.deepEqual(await rows(`select quarter,wins,stats_snapshot,ai_summary from quarterly_reviews where user_id='${A}'`),
      [{ quarter: 1, wins: ['rest'], stats_snapshot: { journal_entries_count: 3 }, ai_summary: null }])
    assert.equal((await rows(`select from quarterly_reviews where user_id='${B}'`)).length, 2)

    await as('a')
    await set('include_check_ins', true)
    await db.exec(`reset role; insert into period_reviews(user_id,plan_year,period_kind,period_index) values ('${A}',2026,'month',5)`)
    assert.equal((await rows(`select from journal_entries where user_id='${A}' and mood_tag='calm'`)).length, 2)
    await as('a')
    await set('include_plans', false)
    await db.exec('reset role')
    assert.deepEqual(await rows(`select from period_reviews where user_id='${A}'`), [])
  } finally {
    await db.close()
  }
})

test('every check-in and plan read in generated-content loaders is gated', () => {
  for (const f of ['app/api/oracle/chat/route.ts', 'lib/period-review/load-sources.ts', 'lib/ai/quarterly-review-generator.ts',
    'lib/threshold/load-wrapped.ts', 'components/connections/DiscoveryFeed.tsx', 'lib/studies/load-suggestions.ts']) {
    const src = readFileSync(f, 'utf8')
    for (const m of src.matchAll(/\.from\('(daily_logs|plan_items)'\)/g)) {
      const gate = m[1] === 'daily_logs' ? 'checkIns' : 'plans'
      assert.match(src.slice(m.index - 60, m.index), new RegExp(`ifShared\\(consent\\.${gate}, \\(\\) => \\w+\\s*$`), f)
    }
  }
})
