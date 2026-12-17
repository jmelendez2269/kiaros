import test from 'node:test'
import assert from 'node:assert/strict'
import { guidedIdeas, guidedProgress, guidedStart, headline, researchTab } from './guided'
import type { Study, Observation } from './model'
import type { Suggestion } from './suggestions'

const today = '2026-11-07'
const idea: Suggestion = {
  theme: 'Creativity', question: 'Did I draw today?', pattern: 'p', condition_type: 'retrograde',
  condition_key: 'Neptune', total: 5, count: 2, examples: [],
}
const study: Study = {
  ...idea, id: 's', title: idea.question, started: '2026-11-01', finished: null,
  direction: 'unknown', metric: 'binary',
}

test('new home and all existing research deep links are distinct', () => {
  assert.equal(researchTab({}, false), 'For you')
  assert.equal(researchTab({ section: 'following' }, false), 'Following')
  assert.equal(researchTab({ section: 'discoveries' }, false), 'Discoveries')
  for (const link of [{ advanced: '1' }, { study: 's' }, { view: 'calendar' }, { new: '1' }])
    assert.equal(researchTab(link, false), 'Advanced')
  assert.equal(researchTab({}, true), 'Advanced')
})

test('starting uses the selected pattern, today and a binary question without creating answers', () => {
  assert.deepEqual(guidedStart(idea, today), {
    op: 'start', type: 'retrograde', key: 'Neptune', pattern: 'p', start: today,
    title: idea.question, direction: 'unknown', metric: 'binary', threshold: null,
  })
  assert.match(headline(idea), /Neptune retrograde/)
  assert.equal(guidedProgress(study, [], [], today, false).discovery, false)
})

test('starters work without journal access and do not replace personalized ideas', () => {
  const ideas = guidedIdeas([idea], [])
  assert.equal(ideas[0], idea)
  assert.equal(new Set(ideas.map((s) => s.theme)).size, 3)
  const starters = guidedIdeas([], [])
  assert.ok(starters.every((s) => !s.pattern && !s.examples.length))
  assert.ok(!guidedIdeas([], [{ ...study, title: starters[0].question }]).includes(starters[0]))
})

test('discoveries wait for two windows and definite answers and respect blind check-ins', () => {
  const logs: Observation[] = [1,2,3,4,5,6].map((n) => ({
    day: '2026-11-0' + n, matched: n % 2 === 1, outcome: n % 2 ? 'yes' : 'no', note: '',
  }))
  const dates = logs.filter((r) => r.matched).map((r) => r.day)
  assert.equal(guidedProgress(study, logs, dates, today, false).discovery, true)
  assert.equal(guidedProgress(study, logs, dates.slice(0,1), today, false).discovery, false)
  assert.equal(guidedProgress(study, logs, dates, today, true).discovery, false)
  const unsure: Observation = { day: today, matched: false, outcome: 'unsure', note: '' }
  const after = guidedProgress(study, [...logs, unsure], dates, today, true)
  assert.equal(after.due, false)
  assert.equal(after.discovery, true)
  assert.equal(after.stats.outside.known, 3)
  assert.equal(guidedProgress({...study, finished: today}, [], [], today, true).due, false)
})
