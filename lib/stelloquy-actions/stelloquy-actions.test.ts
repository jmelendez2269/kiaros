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
import { skyInputSchema, timelineInputSchema, plannerProposalInputSchema } from './schemas'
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
  const card = findIntentionWindows({ intention: 'start something new', start: '2027-01-01', end: '2027-01-14' })
  assert.ok(!('error' in card))
  if ('error' in card) return
  assert.equal(card.kind, 'windows')
  assert.ok(card.days.length > 0)
  assert.ok(card.days[0].reasons.length > 0)
  const blob = JSON.stringify(card)
  assert.equal(/\b\d{1,3}\s*\/\s*100\b/.test(blob), false)
  assert.ok(card.rules.length >= 4)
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
  assert.equal(threadStorageKey('traditional'), 'kiaros.stelloquy.thread.traditional')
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
  const as = (w: string) => db.exec(`reset role; set role authenticated; set test.member='${w}'`)
  const count = async (sql: string) => (await db.query(sql)).rows.length
  try {
    await db.exec(`create role authenticated; create role anon; create role service_role bypassrls;
      create function app_current_clerk_user_id() returns text language sql as $$select current_setting('test.member', true)$$;
      create table user_profiles(id uuid primary key, clerk_user_id text);
      insert into user_profiles values ('${A}','a'),('${B}','b');
      grant select on user_profiles to authenticated;`)
    const sql = readFileSync('supabase/migrations/0091_stelloquy_actions.sql', 'utf8')
    await db.exec(sql)
    await db.exec(sql)
    await as('a')
    await db.exec(`insert into stelloquy_action_proposals(user_id, kind, payload) values ('${A}','planner','{"summary":"Add a call"}')`)
    await assert.rejects(db.exec(`insert into stelloquy_action_proposals(user_id, kind, payload) values ('${B}','planner','{}')`))
    assert.equal(await count('select from stelloquy_action_proposals'), 1)
    await as('b')
    assert.equal(await count('select from stelloquy_action_proposals'), 0)
    await as('a')
    await db.exec(`update stelloquy_action_proposals set status='approved' where user_id='${A}'`)
    await as('b')
    await db.exec(`update stelloquy_action_proposals set status='declined'`)
    await as('a')
    const status = (await db.query<{ status: string }>('select status from stelloquy_action_proposals')).rows[0]?.status
    assert.equal(status, 'approved')
  } finally {
    await db.close()
  }
})
