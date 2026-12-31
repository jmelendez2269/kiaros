import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { memoryName } from './memory-name'

test('names a memory from its title or its own words', () => {
  assert.equal(memoryName({ id: 'a', title: 'Renewal terms', body: 'Something else', fallback: 'Journal entry' }), 'Renewal terms')
  assert.match(
    memoryName({ id: 'b', title: 'Journal entry', body: 'I started painting again.', fallback: 'Journal entry' }),
    /painting/,
  )
  assert.match(
    memoryName({ id: 'c', title: null, body: 'The studio felt quiet after everyone left.', fallback: 'Saved conversation' }),
    /studio/,
  )
  assert.equal(memoryName({ id: 'd', title: null, body: '   ', fallback: 'Saved conversation' }), 'Saved conversation')
})

test('0085 names untitled entries and saved conversations from their words', async () => {
  const db = new PGlite()
  const a = '00000000-0000-0000-0000-000000000001'
  try {
    await db.exec(`
      create role authenticated;
      create role anon;
      create function app_current_clerk_user_id() returns text language sql as $$select 'a'$$;
      create table user_profiles(id uuid primary key, clerk_user_id text);
      insert into user_profiles values ('${a}', 'a');
      create table forecasts(id uuid, user_id uuid, title text, astrologer text, starts date, cadence text);
      create table journal_entries(id uuid, user_id uuid, title text, body text, entry_date date, lunar_phase text, lunar_sign text, include_in_insights boolean);
      create table oracle_captures(id uuid, user_id uuid, captured_text text, created_at timestamptz, include_in_insights boolean);
      create table capture_topics(capture_id uuid, user_id uuid, kind text, label text);
      create table user_pattern_insights(id uuid, user_id uuid, pattern_type text, pattern_key text, last_seen date);
      create table personal_moments(id uuid, user_id uuid, title text, day date, kind text);
      create table followed_forecasts(id uuid, user_id uuid, channel_name text, library_id uuid);
      create table forecast_moments(id uuid, user_id uuid, forecast_id uuid, title text, period_start date, theme text);
      grant select on all tables in schema public to authenticated;
      insert into journal_entries values ('${a}', '${a}', null, 'I started painting again.', '2026-05-01', 'New', 'Leo', true);
      insert into oracle_captures values ('${a}', '${a}', 'The studio felt quiet after everyone left.', now(), true);
    `)
    await db.exec(readFileSync('supabase/migrations/0085_connection_memory_names.sql', 'utf8'))
    await db.exec('set role authenticated')
    const rows = (await db.query<{ key: string; label: string }>('select key, label from connection_items order by key')).rows
    assert.equal(rows.find((row) => row.key === `entry:${a}`)?.label, 'I started painting again.')
    assert.equal(rows.find((row) => row.key === `capture:${a}`)?.label, 'The studio felt quiet after everyone left.')
  } finally {
    await db.close()
  }
})
