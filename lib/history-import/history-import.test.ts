import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { historyImportEnabled } from './flag'
import { parseCsv, parseDayOne, parseIcs, parseKairosMarkdown, parseMarkdown, listAiConversations, conversationsToPieces } from './parse'
import { pieceToMarkdown, exportBundleMarkdown } from './export-markdown'
import { writeStoreZip, readZip, readZipEntry, isConversationsJson } from './zip'
import { listAiConversationsIncremental } from './parse'
import { turnsWereSplit, journalBodyForKeep } from './keep-body'
import { dedupeKey } from './dedupe'
import { stampSky } from './sky'
import { historyImportCopy } from './copy'

test('history import stays off unless the flag is set', () => {
  assert.equal(historyImportEnabled(undefined), false)
  assert.equal(historyImportEnabled(''), false)
  assert.equal(historyImportEnabled('false'), false)
  assert.equal(historyImportEnabled('true'), true)
})

test('copy avoids banned dashes and ampersands', () => {
  const blob = JSON.stringify(historyImportCopy)
  assert.equal(blob.includes('\u2014'), false)
  assert.equal(blob.includes('\u2013'), false)
  assert.equal(blob.includes('&'), false)
})

test('markdown front matter, csv, ics, Day One and Kairos export round trip', () => {
  const md = parseMarkdown(`---
title: Night walk
date: 2018-04-12
---
The river was high.
`)
  assert.equal(md[0]?.date, '2018-04-12')
  assert.match(md[0]?.body ?? '', /river/)

  const csv = parseCsv('date,title,body\n2017-01-02,Move,Boxes everywhere\n')
  assert.equal(csv[0]?.title, 'Move')
  assert.equal(csv[0]?.date, '2017-01-02')

  const ics = parseIcs(`BEGIN:VCALENDAR
BEGIN:VEVENT
DTSTART;VALUE=DATE:20160304
SUMMARY:First studio
DESCRIPTION:Keys in hand
END:VEVENT
END:VCALENDAR`)
  assert.equal(ics[0]?.date, '2016-03-04')
  assert.equal(ics[0]?.source, 'calendar')

  const dayOne = parseDayOne(JSON.stringify({ entries: [{ creationDate: '2015-06-01T12:00:00Z', text: 'Train north' }] }))
  assert.equal(dayOne[0]?.date, '2015-06-01')

  const exported = pieceToMarkdown({
    kind: 'journal',
    date: '2018-04-12',
    title: 'Night walk',
    body: 'The river was high.',
    sky: { date: '2018-04-12', moon: 'Waning Gibbous Moon in Scorpio', moonSign: 'Scorpio', transits: 'Saturn square natal Sun' },
  })
  const back = parseKairosMarkdown(exported)
  assert.equal(back[0]?.source, 'kairos_export')
  assert.equal(back[0]?.date, '2018-04-12')
  assert.match(exportBundleMarkdown([{ kind: 'moment', date: '2018-04-12', title: 'Move', body: 'Boxes', sky: back[0] ? { date: '2018-04-12', moon: 'x', moonSign: 'y', transits: '' } : { date: '', moon: '', moonSign: '', transits: '' } }]), /kairos: moment/)
})

test('ChatGPT and Claude exports list conversations without uploading them', () => {
  const chatgpt = listAiConversations(
    JSON.stringify([
      {
        title: 'A hard week',
        create_time: 1451606400,
        mapping: {
          a: { message: { author: { role: 'user' }, content: { parts: ['I left the job.'] }, create_time: 1 } },
          b: { message: { author: { role: 'assistant' }, content: { parts: ['That sounds heavy.'] }, create_time: 2 } },
        },
      },
    ]),
  )
  assert.equal(chatgpt.length, 1)
  assert.equal(chatgpt[0]?.source, 'chatgpt')
  assert.match(chatgpt[0]?.memberText ?? '', /left the job/)
  const pieces = conversationsToPieces(chatgpt)
  assert.equal(pieces[0]?.authorKind, 'ai')

  const claude = listAiConversations(
    JSON.stringify([
      {
        name: 'Garden',
        created_at: '2019-08-08T00:00:00Z',
        chat_messages: [
          { sender: 'human', text: 'The tomatoes failed.' },
          { sender: 'assistant', text: 'Want ideas?' },
        ],
      },
    ]),
  )
  assert.equal(claude[0]?.source, 'claude')
  assert.equal(claude[0]?.date, '2019-08-08')
})

test('store-only zip writes and reads the Markdown files', async () => {
  const zip = writeStoreZip([{ name: '2018-04-12-journal.md', data: new TextEncoder().encode('hello') }])
  const entries = await readZip(zip)
  assert.equal(entries[0]?.name, '2018-04-12-journal.md')
  assert.equal(new TextDecoder().decode(entries[0]?.data), 'hello')
})

test('dedupe keys stay stable and sky stamps a real moon', () => {
  const a = dedupeKey({ source: 'journal_file', date: '2018-04-12', title: 'Night', body: 'The river was high.' })
  const b = dedupeKey({ source: 'journal_file', date: '2018-04-12', title: 'Night', body: 'The river was high.' })
  assert.equal(a, b)
  const sky = stampSky('2018-04-12', null, 'user')
  assert.match(sky.moon, /Moon in /)
})

test('unsplit AI text stays in the kept body and split turns are detected', () => {
  assert.equal(turnsWereSplit([{ role: 'unknown', text: 'A note from an assistant.' }]), false)
  assert.equal(
    turnsWereSplit([
      { role: 'member', text: 'I left.' },
      { role: 'other', text: 'That sounds heavy.' },
    ]),
    true,
  )
  assert.match(journalBodyForKeep('A note from an assistant.', null), /note from an assistant/)
  assert.match(journalBodyForKeep('Edited note', 'You: hello\n\nAI: there'), /AI: there/)
})

test('a zip reader inflates only conversations.json', async () => {
  const zip = writeStoreZip([
    { name: 'chat.html', data: new TextEncoder().encode('ignore me') },
    { name: 'conversations.json', data: new TextEncoder().encode('[{"title":"A"}]') },
  ])
  const entry = await readZipEntry(zip, isConversationsJson)
  assert.equal(new TextDecoder().decode(entry?.data), '[{"title":"A"}]')
})

test('incremental conversation listing stops at the list limit', () => {
  const rows = Array.from({ length: 3 }, (_, i) => ({
    title: `Talk ${i}`,
    create_time: 1451606400,
    mapping: {
      a: { message: { author: { role: 'user' }, content: { parts: [`Line ${i}`] }, create_time: 1 } },
    },
  }))
  const listed = listAiConversationsIncremental(JSON.stringify(rows))
  assert.equal(listed.conversations.length, 3)
  assert.equal(listed.truncated, false)
})

test('0087 keeps inbox rows private to their member', async () => {
  const db = new PGlite()
  const A = '00000000-0000-0000-0000-00000000000a'
  const B = '00000000-0000-0000-0000-00000000000b'
  const one = async (q: string) => Object.values((await db.query<Record<string, unknown>>(q)).rows[0] ?? {})[0]
  const as = (w: string) => db.exec(`reset role; set role authenticated; set test.member='${w}'`)
  const add = (u: string, key: string) =>
    `insert into history_inbox_items(user_id,body,original_date,source,author_kind,dedupe_key) values ('${u}','hello','2018-04-12','journal_file','self','${key}')`
  try {
    await db.exec(`create role authenticated; create role anon; create role service_role bypassrls;
      create function app_current_clerk_user_id() returns text language sql as $$select current_setting('test.member', true)$$;
      create table user_profiles(id uuid primary key, clerk_user_id text);
      insert into user_profiles values ('${A}','a'),('${B}','b'); grant select on user_profiles to authenticated;`)
    const sql = readFileSync('supabase/migrations/0087_history_import.sql', 'utf8')
    await db.exec(sql)
    await db.exec(sql)
    await as('a')
    await db.exec(add(A, 'aaaaaaaa'))
    await assert.rejects(db.exec(add(B, 'bbbbbbbb')))
    assert.equal(await one('select count(*)::int from history_inbox_items'), 1)
    await as('b')
    assert.equal(await one('select count(*)::int from history_inbox_items'), 0)
    await db.exec(`update history_inbox_items set body='nope'`)
    await as('a')
    assert.equal(await one(`select body from history_inbox_items`), 'hello')
    await db.exec(`update history_inbox_items set original_date='2018-04-13', title='Night'`)
    assert.equal(await one(`select original_date::text from history_inbox_items`), '2018-04-13')
    assert.equal(await one(`select title from history_inbox_items`), 'Night')
    await assert.rejects(db.exec(`delete from history_inbox_items`))
    await assert.rejects(db.exec(`update history_inbox_items set status='keeping'`))
    await assert.rejects(db.exec(`update history_inbox_items set status='imported'`))
    await assert.rejects(db.exec(`update history_inbox_items set destination='journal'`))
    await assert.rejects(db.exec(`update history_inbox_items set destination_id='${A}'`))
    await assert.rejects(db.exec(`update history_inbox_items set dedupe_key='bbbbbbbb'`))
    assert.equal(await one(`select status from history_inbox_items`), 'pending')
    const pendingId = String(await one(`select id::text from history_inbox_items where status='pending'`))
    await as('b')
    assert.equal(await one(`select id from claim_history_inbox_item('${pendingId}')`), null)
    await as('a')
    assert.equal(await one(`select status from claim_history_inbox_item('${pendingId}')`), 'keeping')
    assert.equal(await one(`select id from claim_history_inbox_item('${pendingId}')`), null)
    await assert.rejects(db.exec(`update history_inbox_items set status='pending'`))
    assert.equal(await one(`select release_history_inbox_item('${pendingId}')`), true)
    assert.equal(await one(`select status from history_inbox_items where id='${pendingId}'`), 'pending')
    assert.equal(await one(`select status from claim_history_inbox_item('${pendingId}')`), 'keeping')
    assert.equal(
      await one(
        `select mark_history_inbox_imported('${pendingId}', '2018-04-13', 'Night', 'hello', 'journal', '${A}', false, false)`,
      ),
      true,
    )
    await assert.rejects(db.exec(`update history_inbox_items set status='pending' where id='${pendingId}'`))
    assert.equal(await one(`select status from history_inbox_items where id='${pendingId}'`), 'imported')
    await db.exec(add(A, 'cccccccc'))
    const discardId = String(await one(`select id::text from history_inbox_items where dedupe_key='cccccccc'`))
    assert.equal(await one(`select discard_history_inbox_item('${discardId}')`), true)
    assert.equal(await one(`select body from history_inbox_items where id='${discardId}'`), '')
    assert.equal(await one(`select title from history_inbox_items where id='${discardId}'`), null)
    assert.equal(await one(`select transcript from history_inbox_items where id='${discardId}'`), null)
    await db.exec(add(A, 'cccccccc'))
    assert.equal(await one(`select count(*)::int from history_inbox_items where status='pending'`), 1)
    await db.exec(`update history_inbox_items set body='changed' where status='imported'`)
    assert.equal(await one(`select body from history_inbox_items where status='imported'`), 'hello')
    await assert.rejects(db.exec(`insert into history_photo_attempts(user_id, period_month, attempts) values ('${A}','2026-12-01',1)`))
    await assert.rejects(db.exec(`update history_photo_attempts set attempts=0`))
    assert.equal(await one(`select claim_history_photo_attempt(12)`), 1)
    assert.equal(await one(`select claim_history_photo_attempt(12)`), 2)
    await as('b')
    assert.equal(await one(`select count(*)::int from history_photo_attempts`), 0)
    assert.equal(await one(`select claim_history_photo_attempt(12)`), 1)
  } finally {
    await db.close()
  }
})
