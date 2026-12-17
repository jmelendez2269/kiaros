import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { passages } from './passages'

test('plain text, tags and long imports produce exact reviewable passages', () => {
  assert.deepEqual(passages('   A note. More?\n#work Check terms.\nMore?'), [
    'A note.',
    'More?',
    '#work Check terms.',
  ])
  const long = 'a'.repeat(3999) + '🌙' + 'z'.repeat(110000)
  const parts = passages(long)
  for (const part of parts) {
    assert.ok(part.length <= 4000 && long.includes(part))
    assert.equal(decodeURI(encodeURI(part)), part)
  }
})
test('passage reviews stay separate, discoveries copy only explicit titles and cross-owner requests fail', async () => {
  const db = new PGlite()
  const a = '00000000-0000-0000-0000-000000000001',
    b = '00000000-0000-0000-0000-000000000002'
  try {
    await db.exec(`
 create role anon; create role authenticated;
 create function app_current_clerk_user_id() returns text language sql as $$select current_setting('test.member')$$;
 create table user_profiles(id uuid primary key,clerk_user_id text);
 insert into user_profiles values ('${a}','a'),('${b}','b');
 create table forecasts(user_id uuid,id uuid,reflection text,unique(user_id,id));
 insert into forecasts values ('${a}','${a}','Whole');
 create table personal_moments(id uuid default gen_random_uuid(),user_id uuid,kind text,title text,day date);
 create table personal_connections(user_id uuid,a text,b text);
 grant select,insert,delete on all tables in schema public to authenticated;`)
    await db.exec(readFileSync('supabase/migrations/0068_forecast_passages.sql', 'utf8'))
    const insert = (owner: string) =>
      db.exec(
        `insert into forecast_passage_reviews(user_id,forecast_id,passage,reviewed_on,reflection) values('${owner}','${a}','Original',current_date,'Private')`,
      )
    await db.exec("set role authenticated; set test.member='a'")
    await insert(a)
    await db.exec(`select link_forecast_discovery('${a}','Discovery',current_date)`)
    assert.deepEqual((await db.query('select title from personal_moments')).rows, [{ title: 'Discovery' }])
    assert.deepEqual((await db.query('select reflection from forecasts')).rows, [{ reflection: 'Whole' }])
    await db.exec("set test.member='b'")
    assert.equal((await db.query('select * from forecast_passage_reviews')).rows.length, 0)
    await assert.rejects(insert(a))
    await assert.rejects(insert(b))
    await assert.rejects(db.exec(`select link_forecast_discovery('${a}','Bad',current_date)`))
    await db.exec("set test.member='a'; delete from forecasts")
    assert.equal((await db.query('select * from forecast_passage_reviews')).rows.length, 0)
  } finally {
    await db.close()
  }
})
