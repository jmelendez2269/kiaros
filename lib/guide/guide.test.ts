import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { trimNotices } from '@/lib/journey/progress'
import { FIRST_STEPS_OFF, GUIDE_OFFERED, NOTICE_ORDER, firstStepNotice, firstSteps, isNewMember, nextNotice, pageGuide, snoozed, snoozeUntil, stepToOffer, welcomeGuide } from './guide'

const all = { planner: true, oracle: true, forecasts: true }
const now = Date.parse('2027-01-10T12:00:00Z')
const ago = (hours: number) => new Date(now - hours * 3_600_000).toISOString()

test('the welcome guide has four parts and covers the newer pages', () => {
  const parts = welcomeGuide(all)
  assert.deepEqual(parts.map((p) => p.title), ['Plan', 'Live', 'Notice', 'Ask'])
  const places = parts.flatMap((p) => p.places)
  for (const name of ['Forecasts', 'Self-discovery', 'Connections']) assert.ok(places.some((p) => p.name === name))
  for (const { href } of [...places, ...firstSteps(all)]) {
    if (href === 'stelloquy') continue
    assert.ok(existsSync(`app/(app)${href}/page.tsx`), href)
    assert.ok(pageGuide(href), href)
  }
  assert.ok(!welcomeGuide({ ...all, forecasts: false })[0].places.some((p) => p.name === 'Forecasts'))
})

test('the most specific page guide wins', () => {
  assert.equal(pageGuide('/insights/research')?.name, 'Self-discovery')
  assert.equal(pageGuide('/insights/connections')?.name, 'Connections')
  assert.equal(pageGuide('/journal/patterns')?.name, 'Patterns')
  assert.equal(pageGuide('/forecasts/abc')?.name, 'Forecasts')
  assert.equal(pageGuide('/year/unwrapped/2026'), null)
  assert.equal(pageGuide('/settings'), null)
  assert.equal(pageGuide('/selfie'), null)
})

test('first steps skip what is done or unavailable and come one a day', () => {
  const steps = firstSteps(all)
  assert.deepEqual(firstSteps({ ...all, planner: false }), [])
  assert.deepEqual(firstSteps({ ...all, oracle: false }, { journal: true, forecast: true, study: true }).map((s) => s.id), ['chart'])
  assert.equal(stepToOffer(steps, {}, now)?.id, 'journal')
  assert.equal(stepToOffer(steps, { [GUIDE_OFFERED]: ago(2) }, now), null)
  assert.equal(stepToOffer(steps, { [firstStepNotice('journal')]: ago(30) }, now)?.id, 'ask')
  assert.equal(stepToOffer(steps, { [FIRST_STEPS_OFF]: ago(300) }, now), null)
  assert.ok(isNewMember(ago(24), now))
  assert.ok(!isNewMember(ago(24 * 40), now))
  assert.ok(!isNewMember(null, now))
})

test('one notice at a time, and lasting choices survive trimming', () => {
  assert.equal(nextNotice([{ id: 'b', order: NOTICE_ORDER.review }, { id: 'a', order: NOTICE_ORDER.crossing }])?.id, 'a')
  assert.equal(nextNotice([]), null)
  const until = { x: snoozeUntil(now, 1) }
  assert.ok(snoozed(until, 'x', now) && !snoozed(until, 'x', now + 2 * 86_400_000))
  assert.deepEqual(Object.keys(trimNotices({ [GUIDE_OFFERED]: ago(100), a: ago(2), b: ago(1) }, 2)).sort(), ['b', GUIDE_OFFERED].sort())
})
