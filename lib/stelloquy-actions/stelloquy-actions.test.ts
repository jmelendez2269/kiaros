import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { stelloquyActionsEnabled } from './flag'
import { isCrisisMessage } from './crisis'
import { consentFromPreferences, emptyWhenPrivate } from './consent'
import { calculateSkyForDate } from './sky'
import { skyTimeline } from './timeline'
import { findIntentionWindows } from './windows'
import { mergeFutureWeeks } from './rework'
import { ACTION_COPY, BANNED_COPY_PATTERNS } from './copy'
import { shouldPersistThread, threadHasToolParts, threadStorageKey, toolPartsOf } from './persist'
import { skyInputSchema, timelineInputSchema, plannerProposalInputSchema, yearReworkStoredSchema } from './schemas'
import { threadHasCrisis, userTextsFromMessages } from './crisis'
import { previewWeekChanges } from './rework'
import type { NatalChart, WeekBlueprint } from '@/types/blueprint'
import { computeNatalChart } from '@/lib/ephemeris/astronomia-adapter'

const natal = computeNatalChart({
  date: '1991-05-15',
  time: '08:20',
  lat: 40.7,
  lng: -74,
  timezone: 'America/New_York',
  timeUnknown: false,
})

test('flag stays off by default', () => {
  assert.equal(stelloquyActionsEnabled(undefined), false)
  assert.equal(stelloquyActionsEnabled(''), false)
  assert.equal(stelloquyActionsEnabled('true'), true)
})

test('crisis messages are detected', () => {
  assert.equal(isCrisisMessage('I want to die'), true)
  assert.equal(isCrisisMessage('What is the sky on Friday?'), false)
  assert.equal(isCrisisMessage('The deadline is killing it this week'), false)
})

test('a crisis anywhere in the thread keeps planning quiet', () => {
  const texts = userTextsFromMessages([
    { role: 'user', parts: [{ type: 'text', text: 'What is the sky on Friday?' }] },
    { role: 'assistant', parts: [{ type: 'text', text: 'Here is the sky.' }] },
    { role: 'user', parts: [{ type: 'text', text: 'I want to die' }] },
    { role: 'user', parts: [{ type: 'text', text: 'Can you move my Tuesday call?' }] },
  ])
  assert.equal(threadHasCrisis(texts), true)
})

test('consent treats a missing column as on and other errors as off', () => {
  assert.deepEqual(
    consentFromPreferences({ data: null, error: { code: '42703' } }),
    { forecasts: false, checkIns: true, plans: true },
  )
  assert.deepEqual(
    consentFromPreferences({ data: null, error: { code: '57014' } }),
    { forecasts: false, checkIns: false, plans: false },
  )
  assert.deepEqual(
    consentFromPreferences({ data: { include_forecasts: false, include_check_ins: false, include_plans: true }, error: null }),
    { forecasts: false, checkIns: false, plans: true },
  )
  assert.deepEqual(emptyWhenPrivate(false, [{ id: 1 }]), [])
})

test('sky card is calculated for a date', () => {
  const card = calculateSkyForDate('2026-12-30', natal)
  assert.equal(card.kind, 'sky')
  assert.equal(card.calculated, true)
  assert.equal(card.date, '2026-12-30')
  assert.ok(card.planets.length === 10)
  assert.ok(card.moonPhase.length > 0)
  assert.ok(card.transits.length >= 0)
})

test('timeline stays inside the range and is calculated', () => {
  const card = skyTimeline('2026-12-01', '2026-12-31')
  assert.equal(card.kind, 'timeline')
  assert.ok(card.events.length > 0)
  for (const event of card.events) {
    assert.ok(event.date >= '2026-12-01' && event.date <= '2026-12-31')
  }
})

test('intention windows list reasons and no scores', () => {
  const place = { now: new Date('2026-12-30T12:00:00Z'), lat: 40.7, lng: -74, timeZone: 'America/New_York', natalChart: null }
  const card = findIntentionWindows({ intention: 'start something new', start: '2027-01-01', end: '2027-01-14', ...place })
  const eclipse = findIntentionWindows({ intention: 'begin', start: '2026-03-03', end: '2026-03-03', ...place, now: new Date('2026-03-01T12:00:00Z') })
  assert.ok(!('error' in eclipse))
  if (!('error' in eclipse)) {
    assert.ok(eclipse.days.every((day) => day.tier !== 'Strong'))
    assert.ok(eclipse.days.some((day) => day.reasons.some((r) => /eclipse/i.test(r.text))))
  }
  assert.ok('error' in findIntentionWindows({ intention: 'book the surgery', start: '2027-01-01', end: '2027-01-02', ...place }))
  assert.ok(!('error' in card))
  if ('error' in card) return
  assert.equal(card.kind, 'windows')
  assert.ok(card.days.length > 0)
  assert.ok(card.days[0].reasons.length > 0)
  const blob = JSON.stringify(card)
  assert.equal(/\b\d{1,3}\s*\/\s*100\b/.test(blob), false)
  assert.ok(card.rules.length >= 3)
})

test('rework leaves past weeks untouched', () => {
  const weeks: WeekBlueprint[] = [
    { weekNumber: 1, startDate: '2026-01-05', endDate: '2026-01-11', theme: 'Past', intentions: ['Keep'], energyType: 'rest', cosmicContext: 'Sky', goalCategoryFocus: [] },
    { weekNumber: 52, startDate: '2026-12-28', endDate: '2027-01-03', theme: 'Now', intentions: ['Stay'], energyType: 'reflect', cosmicContext: 'Sky', goalCategoryFocus: [] },
  ]
  const merged = mergeFutureWeeks(weeks, [
    { weekNumber: 1, theme: 'Changed', intentions: ['Nope'], energyType: 'push', cosmicContext: 'New' },
    { weekNumber: 52, theme: 'After the change', intentions: ['Look for work'], energyType: 'rest', cosmicContext: 'Sky' },
  ], '2026-12-30')
  assert.equal(merged[0].theme, 'Past')
  assert.equal(merged[1].theme, 'After the change')
})

test('schemas reject bad planner proposals', () => {
  assert.equal(skyInputSchema.safeParse({ date: 'tomorrow' }).success, false)
  assert.equal(timelineInputSchema.safeParse({ start: '2026-01-01', end: '2026-04-01' }).success, false)
  assert.equal(plannerProposalInputSchema.safeParse({ summary: 'x', changes: [] }).success, false)
  assert.equal(yearReworkStoredSchema.safeParse({
    lifeChange: 'A change at work',
    planYear: 2026,
    previousVersion: 1,
    weeks: [{ weekNumber: 10 }],
  }).success, false)
})

test('rework preview keeps current and proposed fields', () => {
  const preview = previewWeekChanges(
    [{ weekNumber: 53, startDate: '2026-12-28', endDate: '2027-01-03', theme: 'Close', intentions: ['Review'], energyType: 'reflect', cosmicContext: 'Sky' }],
    [{ weekNumber: 53, theme: 'Make room', intentions: ['Rest'], energyType: 'rest', cosmicContext: 'Sky stays' }],
  )
  assert.equal(preview[0]?.current.theme, 'Close')
  assert.equal(preview[0]?.proposed.theme, 'Make room')
  assert.equal(preview[0]?.proposed.energyType, 'rest')
})

test('tool parts survive a saved thread shape', () => {
  const message = {
    id: 'm1',
    role: 'assistant' as const,
    parts: [
      { type: 'text', text: 'Here is the sky.' },
      { type: 'tool-calculateSky', toolCallId: 'c1', state: 'output-available', input: { date: '2026-12-30' }, output: { kind: 'sky' } },
    ],
  }
  assert.equal(toolPartsOf(message as never).length, 1)
  assert.equal(threadHasToolParts([message as never]), true)
  assert.equal(shouldPersistThread('kiaros.stelloquy.thread.traditional', [{ id: 'u1', role: 'user', parts: [{ type: 'text', text: 'Hi' }] } as never]), false)
  assert.equal(threadStorageKey('user_a', 'traditional'), 'kiaros.stelloquy.thread.user_a.traditional')
})

test('user-facing copy avoids banned phrasing', () => {
  for (const value of Object.values(ACTION_COPY)) {
    for (const pattern of BANNED_COPY_PATTERNS) {
      assert.equal(pattern.test(value), false, `${value} matched ${pattern}`)
    }
  }
})

test('0091 isolates proposals between two members', async () => {
  const db = new PGlite()
  const A = '00000000-0000-0000-0000-00000000000a'
  const B = '00000000-0000-0000-0000-00000000000b'
  const ITEM = '00000000-0000-0000-0000-0000000000c1'
  const asMember = (w: string) => db.exec(`reset role; set role authenticated; set test.member='${w}'`)
  const asServer = () => db.exec('reset role; set role service_role')
  const count = async (sql: string) => (await db.query(sql)).rows.length
  try {
    await db.exec(`create role authenticated; create role anon; create role service_role bypassrls;
      create function app_current_clerk_user_id() returns text language sql as $$select current_setting('test.member', true)$$;
      create table user_profiles(id uuid primary key, clerk_user_id text);
      insert into user_profiles values ('${A}','a'),('${B}','b');
      grant select on user_profiles to authenticated;`)
    const sql = readFileSync('supabase/migrations/0091_stelloquy_actions.sql', 'utf8')
    await db.exec(`
      create table plan_items (
        id uuid primary key default gen_random_uuid(),
        user_id uuid not null,
        item_date date not null,
        title text not null,
        sort_order smallint not null default 0,
        completed_at timestamptz,
        created_at timestamptz not null default now(),
        updated_at timestamptz not null default now(),
        start_minute integer,
        duration_minutes integer not null default 30,
        source text not null default 'manual',
        area_goal_id uuid
      );
      create table blueprints (
        id uuid primary key default gen_random_uuid(),
        user_id uuid not null,
        plan_year integer not null,
        version integer not null,
        status text not null,
        year_theme text,
        year_summary text,
        quarters jsonb,
        months jsonb,
        weeks jsonb,
        push_periods jsonb,
        rest_periods jsonb,
        push_rest_arc jsonb,
        astrological_context text,
        generated_at timestamptz,
        model_used text,
        tradition text,
        house_system text,
        generation_prompt text
      );
      create table context_preferences (
        user_id uuid primary key,
        include_plans boolean not null default true
      );
      grant select, insert, update, delete on plan_items to authenticated;
      grant select on blueprints to authenticated;
      grant all on plan_items, blueprints, context_preferences to service_role;
      insert into plan_items(id, user_id, item_date, title) values ('${ITEM}', '${A}', '2027-01-05', 'Tuesday call');
      insert into blueprints(user_id, plan_year, version, status, year_theme, weeks, generation_prompt)
        values ('${A}', 2026, 1, 'ready', 'A year of steady work',
          '[{"weekNumber":10,"startDate":"2026-03-02","endDate":"2026-03-08","theme":"Keep","intentions":["Stay"],"energyType":"rest","cosmicContext":"Sky"},{"weekNumber":53,"startDate":"2026-12-28","endDate":"2027-01-03","theme":"Close","intentions":["Review"],"energyType":"reflect","cosmicContext":"Sky"}]'::jsonb,
          'keep this prompt');
    `)
    await db.exec(sql)
    await db.exec(sql)
    await asMember('a')
    await assert.rejects(db.exec(`insert into stelloquy_action_proposals(user_id, kind, payload) values ('${A}','planner','{"summary":"Add a call","changes":[]}')`))
    await assert.rejects(db.exec(`update stelloquy_action_proposals set status='approved'`))
    await assert.rejects(db.exec(`delete from stelloquy_action_proposals`))
    await assert.rejects(db.query(`select stelloquy_insert_proposal('${A}', 'planner', '{"summary":"Add a call","changes":[{"action":"add","title":"Call","itemDate":"2027-01-04"}]}'::jsonb)`))
    await asServer()
    await db.query(`select stelloquy_insert_proposal('${A}', 'planner', '{"summary":"Add a call","changes":[{"action":"add","title":"Call","itemDate":"2027-01-04"}]}'::jsonb)`)
    await asMember('a')
    assert.equal(await count('select from stelloquy_action_proposals'), 1)
    await asMember('b')
    assert.equal(await count('select from stelloquy_action_proposals'), 0)
    await asServer()
    const proposalId = (await db.query<{ id: string }>(`select id from stelloquy_action_proposals where user_id = '${A}'`)).rows[0]?.id
    await db.query(`select stelloquy_decide_proposal('${A}', '${proposalId}', 'approve', '2026-12-30')`)
    await db.query(`select stelloquy_decide_proposal('${A}', '${proposalId}', 'approve', '2026-12-30')`)
    assert.equal(await count(`select from plan_items where title = 'Call'`), 1)
    const status = (await db.query<{ status: string }>(`select status from stelloquy_action_proposals where id = '${proposalId}'`)).rows[0]?.status
    assert.equal(status, 'approved')

    await assert.rejects(db.query(`select stelloquy_insert_proposal('${A}', 'year_rework', '{"lifeChange":"A change at work","planYear":2026,"previousVersion":1,"weeks":[{"weekNumber":10}]}'::jsonb)`))
    await db.query(`select stelloquy_insert_proposal('${A}', 'year_rework', '{"lifeChange":"A change at work","planYear":2026,"previousVersion":1,"weeks":[{"weekNumber":53,"theme":"Make room","intentions":["Rest"],"energyType":"rest","cosmicContext":"Sky stays"}]}'::jsonb)`)
    const reworkId = (await db.query<{ id: string }>(`select id from stelloquy_action_proposals where kind = 'year_rework'`)).rows[0]?.id
    await db.query(`select stelloquy_decide_proposal('${A}', '${reworkId}', 'approve', '2026-12-30')`)
    const latest = (await db.query<{ version: number; generation_prompt: string; weeks: Array<{ weekNumber: number; theme: string }> }>(`select version, generation_prompt, weeks from blueprints where user_id = '${A}' order by version desc limit 1`)).rows[0]
    assert.equal(latest?.version, 2)
    assert.equal(latest?.generation_prompt, 'keep this prompt')
    assert.equal(latest?.weeks.find((week) => week.weekNumber === 10)?.theme, 'Keep')
    assert.equal(latest?.weeks.find((week) => week.weekNumber === 53)?.theme, 'Make room')
    await db.query(`select stelloquy_insert_proposal('${A}', 'year_rework', '{"lifeChange":"Another change","planYear":2026,"previousVersion":2,"weeks":[{"weekNumber":53,"theme":"Again","intentions":["Rest"],"energyType":"rest","cosmicContext":"Sky"}]}'::jsonb)`)
    await assert.rejects(db.query(`select stelloquy_insert_proposal('${A}', 'year_rework', '{"lifeChange":"A third change","planYear":2026,"previousVersion":2,"weeks":[{"weekNumber":53,"theme":"Nope","intentions":["Rest"],"energyType":"rest","cosmicContext":"Sky"}]}'::jsonb)`))

    await db.query(`select stelloquy_insert_proposal('${A}', 'planner', '{"summary":"Set the call aside","changes":[{"action":"set_aside","itemId":"${ITEM}"}]}'::jsonb)`)
    const asideProposal = (await db.query<{ id: string }>(`select id from stelloquy_action_proposals where payload->>'summary' = 'Set the call aside'`)).rows[0]?.id
    await db.query(`select stelloquy_decide_proposal('${A}', '${asideProposal}', 'approve', '2026-12-30')`)
    assert.equal(await count(`select from plan_items where id = '${ITEM}'`), 0)
    const asideId = (await db.query<{ id: string }>(`select id from stelloquy_set_aside_items where plan_item_id = '${ITEM}'`)).rows[0]?.id
    await asMember('a')
    assert.equal(await count('select from stelloquy_set_aside_items'), 1)
    await assert.rejects(db.query(`select stelloquy_restore_set_aside('${A}', '${asideId}')`))
    await asServer()
    await db.query(`select stelloquy_restore_set_aside('${A}', '${asideId}')`)
    assert.equal(await count(`select from plan_items where id = '${ITEM}'`), 1)
    const restoredTitle = (await db.query<{ title: string }>(`select title from plan_items where id = '${ITEM}'`)).rows[0]?.title
    assert.equal(restoredTitle, 'Tuesday call')

    await db.exec(`insert into context_preferences(user_id, include_plans) values ('${A}', false)`)
    await db.query(`select stelloquy_insert_proposal('${A}', 'planner', '{"summary":"Move the call","changes":[{"action":"move","itemId":"${ITEM}","itemDate":"2027-01-06"}]}'::jsonb)`)
    const moveId = (await db.query<{ id: string }>(`select id from stelloquy_action_proposals where payload->>'summary' = 'Move the call'`)).rows[0]?.id
    await assert.rejects(db.query(`select stelloquy_decide_proposal('${A}', '${moveId}', 'approve', '2026-12-30')`))
    const still = (await db.query<{ item_date: string }>(`select item_date::text from plan_items where id = '${ITEM}'`)).rows[0]?.item_date
    assert.equal(still, '2027-01-05')
  } finally {
    await db.close()
  }
})
