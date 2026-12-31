import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'

const A = '00000000-0000-0000-0000-00000000000a'
const B = '00000000-0000-0000-0000-00000000000b'

test('0083 links forecasts, isolates members and forgets derived themes', async () => {
  const db = new PGlite()
  const count = async (sql: string) => (await db.query(sql)).rows.length
  const as = (who: string) => db.exec(`reset role; set role authenticated; set test.member='${who}'`)
  const admin = () => db.exec('reset role')
  try {
    await db.exec(`
      create role authenticated; create role anon; create role service_role bypassrls;
      create function app_current_clerk_user_id() returns text language sql as $$select current_setting('test.member', true)$$;
      create table user_profiles(id uuid primary key, clerk_user_id text);
      insert into user_profiles values ('${A}','a'),('${B}','b');
      create table journal_entries(id uuid primary key,user_id uuid,title text,body text,entry_date date,lunar_phase text,lunar_sign text,include_in_insights boolean);
      create table journal_entry_aspects(user_id uuid,journal_entry_id uuid,entry_date date,aspect_key text);
      create table oracle_captures(id uuid,user_id uuid,captured_text text,created_at timestamptz,include_in_insights boolean);
      create table capture_topics(capture_id uuid,user_id uuid,kind text,label text);
      create table user_pattern_insights(id uuid,user_id uuid,pattern_type text,pattern_key text,last_seen date);
      grant select on all tables in schema public to authenticated;
      insert into journal_entries(id,user_id,body,entry_date,include_in_insights) values ('${A}','${A}','text','2026-05-01',true),('${B}','${B}','text','2026-05-01',true);`)
    for (const f of readdirSync('supabase/migrations').sort())
      if (/^(0061_f|0062|0063_f|007[1-9]|008[013])/.test(f)) await db.exec(readFileSync('supabase/migrations/' + f, 'utf8'))

    await db.exec(`
      insert into forecasts(id,user_id,title,astrologer,video,cadence,starts,ends) values ('${A}','${A}','2027','Ana','abcdefghijk','Year','2027-01-01','2027-12-31');
      insert into followed_forecasts(id,user_id,video_id,title,channel_name,plan_year,library_id) values ('${A}','${A}','abcdefghijk','2027','Ana',2027,'${A}');
      insert into forecast_moments(id,forecast_id,user_id,start_seconds,title,take,period_start,period_end,source,theme)
        values ('${A}','${A}','${A}',30,'New work','A take','2027-04-01','2027-04-30','reading','Work');
      insert into journal_entry_themes(entry_id,user_id,title,themes) values ('${A}','${A}','A quiet day','{Energy}');
      insert into study_wordings(user_id,condition_type,condition_key,theme,question,entry_ids) values ('${A}','lunar_sign','Leo','Energy','Did I rest?','{${A}}');`)
    await assert.rejects(db.exec(`insert into followed_forecasts(user_id,video_id,title,channel_name,plan_year,library_id) values ('${B}','abcdefghijk','x','x',2027,'${A}')`))
    await assert.rejects(db.exec(`insert into journal_entry_themes(entry_id,user_id,title) values ('${B}','${A}','x')`))

    await as('a')
    assert.equal(await count(`select from connection_items where key='take:${A}'`), 1)
    await db.exec(`insert into personal_connections(user_id,a,b) values ('${A}','take:${A}','entry:${A}');
      insert into forecast_passage_reviews(user_id,forecast_id,moment_id,passage,reviewed_on,outcome,reflection) values ('${A}','${A}','${A}','New work','2027-05-01','strong','');
      insert into context_preferences(user_id,include_forecasts) values ('${A}',false);`)
    const study = (await db.query<{ id: string }>(`select start_research('Q?','aspect','Saturn:square:Sun','unknown',current_date,null,10,'binary',null) id`)).rows[0].id
    await db.exec(`update personal_studies set mode='reflect', shared=true where id='${study}'`)
    assert.equal(await count(`select from connection_items where key='moment:${study}'`), 1)
    assert.equal(await count('select from journal_entry_themes'), 1)
    await assert.rejects(db.exec(`update forecast_moments set title='x'`))

    await as('b')
    for (const t of ['followed_forecasts', 'forecast_moments', 'forecast_passage_reviews', 'personal_connections', 'personal_studies', 'context_preferences', 'journal_entry_themes', 'study_wordings'])
      assert.equal(await count(`select from ${t}`), 0, t)
    await assert.rejects(db.exec(`insert into personal_connections(user_id,a,b) values ('${B}','take:${A}','entry:${B}')`))
    await assert.rejects(db.exec(`insert into context_preferences(user_id) values ('${A}')`))

    await admin()
    await db.exec(`update journal_entries set include_in_insights=false where id='${A}'`)
    assert.equal(await count('select from journal_entry_themes'), 0)
    assert.equal(await count('select from study_wordings'), 0)
    await assert.rejects(db.exec(`insert into journal_entry_themes(entry_id,user_id,title) values ('${A}','${A}','late')`))
    await assert.rejects(db.exec(`insert into study_wordings(user_id,condition_type,condition_key,theme,question,entry_ids) values ('${A}','lunar_sign','Leo','Energy','late','{${A}}')`))

    await db.exec(`delete from forecast_moments where id='${A}'`)
    assert.equal(await count('select from personal_connections'), 0)
    assert.equal(await count('select from forecast_passage_reviews where moment_id is null'), 1)
    await db.exec(`delete from forecasts where id='${A}'`)
    assert.equal(await count('select from followed_forecasts where library_id is null'), 1)
  } finally {
    await db.close()
  }
})
