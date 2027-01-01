import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { bridges, withReferences, matchingSkies, yearItems } from './model'

test('rank matching journal dates separately from explicit links and annual moments', () => {
  const entry = { key: 'entry:1', label: 'Entry', detail: 'New · Leo', day: '2026-01-01' }
  const match = { ...entry, key: 'entry:2', day: '2025-01-01' }
  const chapter = { ...entry, key: 'moment:3', detail: 'Chapter' }
  const items = [
    entry,
    match,
    chapter,
    { ...entry, key: 'entry:3' },
    { ...match, key: 'entry:4', detail: 'Full · Leo' },
  ]
  assert.deepEqual(matchingSkies(items, entry), [match])
  assert.deepEqual(yearItems(items, [{ id: 'x', a: entry.key, b: match.key }], '2026'), [entry, chapter])
})

test('a thread can be followed in either direction without inventing direct links', () => {
  const items = ['a', 'b', 'c', 'd'].map((key) => ({ key, label: key, day: null, detail: null }))
  const edges = [
    { id: '1', a: 'a', b: 'b' },
    { id: '2', a: 'c', b: 'b' },
    { id: '3', a: 'a', b: 'd' },
    { id: '4', a: 'd', b: 'c' },
  ]
  assert.deepEqual(bridges(items, edges, 'a'), [{ item: items[2], via: ['b', 'd'] }])
  assert.deepEqual(
    withReferences([{ id: 'f' }], [{ a: 'topic:theme:moon', b: 'forecast:f', id: 'old' }])[0].forecast_links,
    [{ id: 'old', kind: 'topic', target: 'theme:moon' }],
  )
})

test('migration preserves IDs, enforces both owners, consent, uniqueness and cleanup', async () => {
  const db = new PGlite()
  const a = '00000000-0000-0000-0000-000000000001',
    b = '00000000-0000-0000-0000-000000000002'
  const count = async () => (await db.query('select * from personal_connections')).rows.length
  try {
    await db.exec(`
 create role authenticated;
 create role anon;
 create function app_current_clerk_user_id() returns text language sql as $$select current_setting('test.member')$$;
 create table user_profiles(id uuid primary key,clerk_user_id text);
 insert into user_profiles values ('${a}','a'),('${b}','b');
 create table journal_entries(id uuid,user_id uuid,title text,body text,entry_date date,lunar_phase text,lunar_sign text,include_in_insights boolean);
 create table journal_entry_aspects(user_id uuid,journal_entry_id uuid,entry_date date,aspect_key text);
 create table oracle_captures(id uuid,user_id uuid,captured_text text,created_at timestamptz,include_in_insights boolean);
 create table capture_topics(capture_id uuid,user_id uuid,kind text,label text);
 create table user_pattern_insights(id uuid,user_id uuid,pattern_type text,pattern_key text,last_seen date);
 grant select on all tables in schema public to authenticated;
 insert into journal_entries(id,user_id,body,include_in_insights) values ('${a}','${a}','I started painting again.',true),('${b}','${b}','A private note.',true);
 insert into user_pattern_insights(id,user_id) values ('${a}','${a}');`)
    await db.exec(readFileSync('supabase/migrations/0071_forecasts.sql', 'utf8'))
    await db.exec(`insert into forecasts(id,user_id,title,astrologer,video,cadence,starts,ends) values ('${a}','${a}','A','A','abcdefghijkl'::varchar(11),'Week',current_date,current_date);
 insert into forecast_links(id,user_id,forecast_id,kind,target) values ('${b}','${a}','${a}','pattern','${a}');`)
    await db.exec(readFileSync('supabase/migrations/0072_personal_connections.sql', 'utf8'))
    await db.exec(readFileSync('supabase/migrations/0073_connection_visibility.sql', 'utf8'))
    await db.exec(readFileSync('supabase/migrations/0074_discovery_preferences.sql', 'utf8'))
    await db.exec(readFileSync('supabase/migrations/0075_constellations.sql', 'utf8'))
    await db.exec(readFileSync('supabase/migrations/0076_personal_studies.sql', 'utf8'))
    await db.exec(readFileSync('supabase/migrations/0078_research_tools.sql', 'utf8'))
    await db.exec(`update journal_entries set entry_date=current_date;
    insert into journal_entry_aspects values ('${a}','${a}',current_date,'Sun:trine:Venus'),('${b}','${a}',current_date,'Mars:square:Moon');`)
    await db.exec(`insert into oracle_captures values ('${a}','${a}','The studio felt quiet after everyone left.',now(),true),('${b}','${a}','A hidden conversation.',now(),false);
      insert into capture_topics values ('${a}','${a}','theme','rest'),('${b}','${a}','theme','rest');`)
    await db.exec("set role authenticated;set test.member='a'")
    const measured = (
      await db.query<{ id: string }>(
        `select start_research('Minutes?','lunar_sign','Leo','unknown',current_date,null,null,'minutes',30) as id`,
      )
    ).rows[0].id
    await db.exec(`update personal_studies set conclusion='Protect Fridays' where id='${measured}'`)
    assert.equal(
      (await db.query("select key from connection_items where label='Protect Fridays'")).rows.length,
      0,
    )
    await db.exec("set test.member='b'")
    await assert.rejects(db.exec(`select share_research('${measured}',current_date)`))
    await db.exec(`set test.member='a'; select share_research('${measured}',current_date)`)
    assert.equal(
      (await db.query("select key from connection_items where label='Protect Fridays'")).rows.length,
      1,
    )
    await db.exec(`delete from personal_moments where id='${measured}' or title='Protect Fridays'`)
    const study = (
      await db.query<{ id: string }>(
        `select start_study('Did I rest?','lunar_sign','Leo','more',current_date,'${a}') as id`,
      )
    ).rows[0].id
    await db.exec(
      `insert into study_observations values ('${a}','${study}',current_date,'yes','Private',true)`,
    )
    await assert.rejects(
      db.exec(`insert into study_observations values ('${a}','${study}',current_date,'no','',true)`),
    )
    await assert.rejects(
      db.exec(`insert into study_observations values ('${a}','${study}',current_date-1,'no','',true)`),
    )
    await db.exec("set test.member='b'")
    assert.equal((await db.query('select * from study_observations')).rows.length, 0)
    await assert.rejects(
      db.exec(`insert into study_observations values ('${b}','${study}',current_date,'yes','',true)`),
    )
    await db.exec(`set test.member='a';update personal_studies set finished=current_date where id='${study}'`)
    await assert.rejects(db.exec("update study_observations set outcome='no'"))
    await db.exec(`delete from personal_moments where id='${study}'`)
    assert.equal((await db.query('select * from study_observations')).rows.length, 0)
    await assert.rejects(
      db.exec("select save_constellation('Private',current_date,array['topic:theme:missing'])"),
    )
    assert.equal((await db.query('select id from personal_moments')).rows.length, 0)
    await db.exec("select save_constellation('Rest',current_date,array['topic:theme:rest'])")
    assert.equal((await db.query('select id from personal_moments')).rows.length, 1)
    await db.exec("set test.member='b'")
    assert.equal((await db.query('select id from personal_moments')).rows.length, 0)
    await db.exec("set test.member='a'; delete from personal_moments where kind='Constellation'")
    assert.deepEqual((await db.query('select aspects from connection_skies')).rows, [
      { aspects: ['Sun:trine:Venus'] },
    ])
    await db.exec(`insert into discovery_preferences values ('${a}',repeat('a',64),'pin',null)`)
    await assert.rejects(
      db.exec(`insert into discovery_preferences values ('${b}',repeat('a',64),'pin',null)`),
    )
    assert.equal((await db.query(`select * from connection_items where user_id='${b}'`)).rows.length, 0)
    assert.equal((await db.query<{ id: string }>('select id from personal_connections')).rows[0].id, b)
    const add = (x: string, y: string) =>
      db.exec(`insert into personal_connections(user_id,a,b) values ('${a}','${x}','${y}')`)
    await assert.rejects(add('entry:' + b, 'forecast:' + a))
    await assert.rejects(add('capture:' + b, 'forecast:' + a))
    await add('topic:theme:rest', 'forecast:' + a)
    assert.equal(await count(), 2)
    await db.exec(`reset role; update oracle_captures set include_in_insights=false; set role authenticated`)
    assert.equal(await count(), 1)
    await db.exec(
      `reset role; update oracle_captures set include_in_insights=true; delete from capture_topics where capture_id='${a}'; set role authenticated`,
    )
    assert.equal(await count(), 2)
    await db.exec('reset role; delete from capture_topics')
    assert.equal(await count(), 1)
    await db.exec('set role authenticated')
    await assert.rejects(add('entry:' + a, 'entry:' + a))
    await add('entry:' + a, 'forecast:' + a)
    await assert.rejects(add('forecast:' + a, 'entry:' + a))
    assert.equal(await count(), 2)
    await db.exec("set test.member='b'")
    assert.equal((await db.query('select * from discovery_preferences')).rows.length, 0)
    assert.equal(await count(), 0)
    await db.exec(
      "reset role; update journal_entries set include_in_insights=false; set role authenticated;set test.member='a'",
    )
    assert.equal(await count(), 1)
    await assert.rejects(add('entry:' + a, 'pattern:' + a))
    assert.equal((await db.query('select * from connection_skies')).rows.length, 0)
    await db.exec('reset role; delete from forecasts')
    assert.equal(await count(), 0)
  } finally {
    await db.close()
  }
})
