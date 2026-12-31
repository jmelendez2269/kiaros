import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'

test('0090 keeps calendar feeds private to their member and hides the token hash', async () => {
  const db = new PGlite()
  const A = '00000000-0000-0000-0000-00000000000a'
  const B = '00000000-0000-0000-0000-00000000000b'
  const hashA = 'a'.repeat(64)
  const hashB = 'b'.repeat(64)
  const one = async (q: string) => Object.values((await db.query<Record<string, unknown>>(q)).rows[0] ?? {})[0]
  const as = (w: string) => db.exec(`reset role; set role authenticated; set test.member='${w}'`)
  try {
    await db.exec(`create role authenticated; create role anon; create role service_role bypassrls;
      create function app_current_clerk_user_id() returns text language sql as $$select current_setting('test.member', true)$$;
      create table user_profiles(id uuid primary key, clerk_user_id text);
      insert into user_profiles values ('${A}','a'),('${B}','b');
      grant select on user_profiles to authenticated;`)
    const sql = readFileSync('supabase/migrations/0090_calendar_feed.sql', 'utf8')
    await db.exec(sql)
    await db.exec(sql)

    await as('a')
    await db.exec(`insert into calendar_feeds(user_id, token_hash) values ('${A}', '${hashA}')`)
    await assert.rejects(db.exec(`insert into calendar_feeds(user_id, token_hash) values ('${B}', '${hashB}')`))
    assert.equal(await one('select count(*)::int from calendar_feeds'), 1)
    assert.equal(await one('select enabled from calendar_feeds'), true)
    await assert.rejects(db.query('select token_hash from calendar_feeds'))
    await db.exec(`update calendar_feeds set include_planner_items = true, include_reminders = true`)
    assert.equal(await one('select include_planner_items from calendar_feeds'), true)

    await as('b')
    assert.equal(await one('select count(*)::int from calendar_feeds'), 0)
    await db.exec(`insert into calendar_feeds(user_id, token_hash) values ('${B}', '${hashB}')`)
    assert.equal(await one('select count(*)::int from calendar_feeds'), 1)
    await db.exec(`update calendar_feeds set enabled = false where user_id = '${A}'`)
    assert.equal(await one(`select count(*)::int from calendar_feeds where user_id = '${A}'`), 0)

    await as('a')
    assert.equal(await one('select count(*)::int from calendar_feeds'), 1)
    assert.equal(await one('select enabled from calendar_feeds'), true)
    await db.exec(`update calendar_feeds set enabled = false`)
    assert.equal(await one('select enabled from calendar_feeds'), false)

    await db.exec('reset role; set role service_role')
    assert.equal(await one(`select token_hash from calendar_feeds where user_id = '${A}'`), hashA)
    assert.equal(await one('select count(*)::int from calendar_feeds'), 2)
  } finally {
    await db.close()
  }
})
