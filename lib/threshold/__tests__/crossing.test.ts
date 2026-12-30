import { test } from 'node:test'
import assert from 'node:assert/strict'
import { crossingSteps, crossingSuggestions, readCrossingDraft, type CrossingRecord } from '../crossing'
import { EMPTY_ANSWERS } from '../look-back'

const all = { lapsed: false, carry: true, sky: true, voices: true }

test('crossing steps follow access', () => {
  assert.deepEqual(crossingSteps(all), ['welcome', 'back', 'carry', 'sky', 'intend', 'voices', 'cross'])
  assert.deepEqual(crossingSteps({ ...all, lapsed: true }), ['welcome', 'back', 'renew'])
  assert.deepEqual(crossingSteps({ ...all, carry: false, voices: false }), ['welcome', 'back', 'sky', 'intend', 'cross'])
})

test('drafts are restored safely', () => {
  const steps = crossingSteps(all)
  assert.equal(readCrossingDraft({ step: 'cross', intentions: { vision: 'Rest' } }, steps).step, 'cross')
  assert.equal(readCrossingDraft({ step: 'cross' }, steps).step, 'intend')
  assert.equal(readCrossingDraft({ step: 'renew' }, steps).step, 'welcome')
  const d = readCrossingDraft({ studies: { a: 'close', b: 'nope' }, goals: { g: { choice: 'x' } }, answers: { word: { choice: 'keep' } } }, steps)
  assert.deepEqual(d.studies, { a: 'close' })
  assert.deepEqual(d.goals, {})
  assert.equal(d.answers?.word.choice, 'keep')
})

test('suggestions respect privacy choices', () => {
  const study = { id: '1', question: 'PRIVATE-Q', sky: 'Full Moon', progress: '', open: true, conclusion: 'SECRET', shared: false }
  const record: CrossingRecord = {
    studies: [study, { ...study, id: '2', question: 'SHARED-Q', shared: true }],
    topics: [{ id: 't', title: 'TOPIC', astrologer: 'Ana', when: 'May', outcome: 'Resonated strongly', resonated: true }],
    forecastsInSuggestions: false,
  }
  const base = { priorYear: 2026, prior: { word: null, vision: null, release: null }, answers: EMPTY_ANSWERS, goals: [], themes: [], astroWord: null, sky: null }
  const out = JSON.stringify(crossingSuggestions({ ...base, record }))
  assert.ok(out.includes('SHARED-Q'))
  for (const hidden of ['PRIVATE-Q', 'SECRET', 'TOPIC']) assert.ok(!out.includes(hidden), hidden)
  assert.ok(JSON.stringify(crossingSuggestions({ ...base, record: { ...record, forecastsInSuggestions: true } })).includes("Ana's forecast"))
})
