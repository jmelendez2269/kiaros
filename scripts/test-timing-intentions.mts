/**
 * Timing intentions — tag completeness and the deterministic title classifier.
 * Plan: docs/planning/sky-timing-almanac-plan.md (Phase 0).
 */

import assert from 'node:assert/strict'
import {
  TIMING_INTENTIONS,
  classifyTaskTitle,
  getTimingIntention,
  isTimingIntentionId,
} from '../lib/timing/intentions.ts'
import {
  CORRESPONDENCE_BUCKET_BY_CATEGORY,
  CORRESPONDENCE_FEED_CATEGORIES,
} from '../types/correspondence-feed.ts'

const PLANETS = new Set(['Saturn', 'Jupiter', 'Mars', 'Sun', 'Venus', 'Mercury', 'Moon'])

// Every kind is fully tagged, ids are unique, keywords don't collide across kinds.
const ids = new Set<string>()
const keywordOwner = new Map<string, string>()
for (const i of TIMING_INTENTIONS) {
  assert.ok(!ids.has(i.id), `duplicate id ${i.id}`)
  ids.add(i.id)
  assert.ok(PLANETS.has(i.planets.primary), `${i.id}: bad primary planet`)
  if (i.planets.secondary) {
    assert.ok(PLANETS.has(i.planets.secondary), `${i.id}: bad secondary planet`)
    assert.notEqual(i.planets.secondary, i.planets.primary, `${i.id}: secondary equals primary`)
  }
  assert.ok(['increase', 'decrease', 'still'].includes(i.polarity), `${i.id}: bad polarity`)
  assert.ok(['grimoire', 'modern', 'kairos'].includes(i.basis), `${i.id}: bad basis`)
  assert.ok(i.label.length > 0 && i.label === i.label.toLowerCase(), `${i.id}: label must be lower-case chip text`)
  assert.ok(i.prismariumIntentions.length > 0, `${i.id}: needs Prismarium intentions`)
  assert.ok(i.keywords.length >= 3, `${i.id}: needs keywords`)
  for (const kw of i.keywords) {
    assert.equal(kw, kw.toLowerCase(), `${i.id}: keyword "${kw}" must be lower-case`)
    const owner = keywordOwner.get(kw)
    assert.ok(!owner, `keyword "${kw}" used by both ${owner} and ${i.id}`)
    keywordOwner.set(kw, i.id)
  }
}
assert.equal(TIMING_INTENTIONS.length, 12, 'v1 ships twelve kinds')
assert.ok(isTimingIntentionId('release') && !isTimingIntentionId('fertility'))
assert.equal(getTimingIntention('love').ethicsGuard, 'no-coercion')

// Classifier: the mockup's tasks and a few edge cases.
const cases: Array<[string, string | null]> = [
  ['Clear out the spare room', 'cleanse'],
  ['Let-go ritual', 'release'],
  ['Ask Dana about the raise', 'ask'],
  ['Sketch the new series', 'creative'],
  ['Hard conversation with my brother', 'courage'],
  ['Email the landlord', 'study'],
  ['Gym', 'health'],
  ['Plan the week', 'rest'],
  ['Buy milk', null],
  ['', null],
]
for (const [title, expected] of cases) {
  assert.equal(classifyTaskTitle(title), expected, `classify "${title}"`)
}

// Feed contract: every category maps to a display bucket.
for (const c of CORRESPONDENCE_FEED_CATEGORIES) {
  assert.ok(CORRESPONDENCE_BUCKET_BY_CATEGORY[c], `category ${c} has no bucket`)
}

console.log(`timing intentions: ${TIMING_INTENTIONS.length} kinds, ${cases.length} classifier cases OK`)
