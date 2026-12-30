import { test } from 'node:test'
import assert from 'node:assert/strict'
import { computeNatalChart } from '@/lib/ephemeris'
import { buildJourneyYear } from '@/lib/journey/build-year'
import collective from '@/lib/sky-cycles/data/collective-cycles.json'
import type { SkyCycle } from '@/lib/sky-cycles/types'
import { validCondition } from '@/lib/studies/model'
import { chartNotes, starter } from './first-visit'
import { cleanFeedback, endorsed, firstStep, journeyChoices, onboardingSteps, pointsOf, questionIdeas, readOnboardingDraft, type WeekTone } from './journey'
import { weekSky } from './week-sky'

const birth = { date: '1991-05-15', time: '08:20', timezone: 'America/Los_Angeles', lat: 45.5152, lng: -122.6784, timeUnknown: false }
const chart = computeNatalChart(birth, 'porphyry')
const unknown = computeNatalChart({ ...birth, time: null, timeUnknown: true }, 'porphyry')
const cycles = (collective as { cycles: SkyCycle[] }).cycles
const sky = buildJourneyYear({ year: 2027, chart, birthDate: birth.date, collective: cycles, personal: [], goals: [] })

test('free members stop after the glimpse; unavailable steps are left out', () => {
  assert.deepEqual(onboardingSteps({ limited: true, sky: true, voices: true }), ['arrive', 'chart', 'sky'])
  assert.equal(onboardingSteps({ limited: false, sky: true, voices: true }).length, 7)
  assert.deepEqual(onboardingSteps({ limited: false, sky: false, voices: false, question: false }), ['arrive', 'chart', 'matters', 'begin'])
})

test('only readings that feel true carry forward', () => {
  assert.equal(endorsed(chart, { sun: 'no' }), undefined)
  const text = endorsed(chart, { moon: 'yes', venus: 'yes', sun: 'no' }) ?? ''
  assert.match(text, /Gemini Moon/)
  assert.match(text, /Venus/)
  assert.doesNotMatch(text, /Sun/)
  assert.ok(!pointsOf(unknown).includes('rising'))
  assert.deepEqual(cleanFeedback(unknown, { rising: 'yes', moon: 'yes', sun: 'no' }, true), { sun: 'no' })
})

test('the first step follows the real sky of the week', () => {
  const week = weekSky('2027-01-22', chart, [])
  assert.match(week.title, /Full Moon in Leo/)
  assert.match(week.detail, /It falls in/)
  assert.equal(week.tone, 'gather')
  const retro = cycles.find((c) => c.kind === 'retrograde' && c.planet === 'Mercury' && c.startDate.startsWith('2027'))!
  assert.equal(weekSky(retro.startDate, chart, [retro]).tone, 'review')
  assert.match(weekSky('2026-12-30', unknown, []).detail, /counted from your Sun/)
})

test('every first step is a valid starter plan', () => {
  const areas = [{ slug: 'creative-projects', goal: 'x'.repeat(200) }]
  for (const tone of ['begin', 'build', 'gather', 'release', 'review'] as WeekTone[])
    for (const variant of [0, 1, 2])
      for (const list of [areas, [{ slug: 'family', goal: '' }], []]) {
        const plan = firstStep({ week: { title: 'Full Moon', detail: '', meaning: 'Meaning.', tone }, areas: list, vision: '', sky, insight: 'y'.repeat(600), variant })
        assert.ok(starter.safeParse({ plan, sky: { venus: 'yes' }, approximate: false, added: true }).success)
      }
  const week = weekSky('2027-03-01', chart, cycles)
  const one = firstStep({ week, areas: [{ slug: 'family', goal: 'Call my sister' }], vision: '', sky })
  assert.match(one.action, /Call my sister/)
  assert.ok(one.why.includes(week.title))
  assert.notEqual(firstStep({ week, areas: [{ slug: 'family', goal: 'Call my sister' }], vision: '', sky, variant: 1 }).action, one.action)
})

test('questions come from goals and the chart', () => {
  const ideas = questionIdeas(chart, [{ slug: 'financial', goal: 'Build a cushion' }])
  assert.equal(ideas.length, 3)
  assert.match(ideas[0].question, /Build a cushion/)
  assert.ok(ideas.every((q) => validCondition(q.type, q.key)))
  assert.ok(questionIdeas(unknown, []).every((q) => !q.reason.includes('Moon')))
})

test('drafts and choices are checked', () => {
  const d = readOnboardingDraft({ step: 'nope', feedback: { sun: 'yes', pluto: 'yes' }, areas: [{ slug: 'family', goal: 'a' }, { slug: 'bad' }], question: { question: 'q' } })
  assert.equal(d.step, 'arrive')
  assert.deepEqual(d.feedback, { sun: 'yes' })
  assert.deepEqual(d.areas, [{ slug: 'family', goal: 'a' }])
  assert.equal(d.question, null)
  assert.ok(!journeyChoices.safeParse({ areas: [{ slug: 'bad', goal: '' }], vision: '', word: '' }).success)
  assert.equal(chartNotes({ insight: 'A', approximate: false }, 'A reading: A'), '')
  assert.match(chartNotes({ insight: 'Leo Sun', approximate: true }, 'My vision'), /Leo Sun\nBirth time is approximate/)
})
