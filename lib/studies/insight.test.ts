import test from 'node:test'
import assert from 'node:assert/strict'
import type { NatalChart } from '../../types/blueprint'
import { isSlow, pastEvidence, personalStarters, progressSteps, themeOfQuestion, upcoming } from './insight'
import { guidedIdeas, guidedProgress, guidedStart, headline } from './guided'
import { journalSuggestions } from './suggestions'
import { summarize, type Study } from './model'

const on = (d: string) => d.endsWith('1') || d.endsWith('2')
const entry = (id: string, day: string, hit = true) => ({ id, day, title: id, themes: hit ? ['Work' as const] : [] })

test('past evidence compares inside and outside and stops before the study', () => {
  const p = pastEvidence(on, 'Work', [entry('a', '2026-01-01'), entry('b', '2026-01-02', false), entry('c', '2026-01-05', false), entry('d', '2026-02-01')],
    ['01', '02', '11', '05', '06', '07'].map((d, i) => ({ day: '2026-01-' + d, energy: i < 3 ? 4 : 2, mood: 'calm' })), '2026-02-01')!
  assert.deepEqual([p.journal!.count, p.journal!.total, p.journal!.otherCount, p.journal!.otherTotal], [1, 2, 0, 1])
  assert.deepEqual([p.checkIns!.inside, p.checkIns!.outside, p.checkIns!.mood], [4, 2, 'calm'])
  assert.equal(pastEvidence(on, 'Work', [], [], '2026-02-01'), null)
})

test('suggestions favor a distinctive theme and a sky that returns soon', () => {
  const e = (i: number, sign: string, body: string) => ({ id: 'e' + i, entry_date: `2026-03-${String(i).padStart(2, '0')}`, title: null, body, mood_tag: null, lunar_sign: sign, lunar_phase: null })
  const rows = [e(1, 'Leo', 'work and painting'), e(2, 'Leo', 'work and painting'), e(3, 'Leo', 'work and painting'), ...[4, 5, 6, 7, 8, 9].map((i) => e(i, 'Virgo', 'work'))]
  const leo = { id: 'l', pattern_type: 'lunar_sign', pattern_key: 'Leo' }
  assert.equal(journalSuggestions(rows, [leo], [], '2026-04-01')[0].theme, 'Creativity')
  const two = [e(1, 'Leo', 'painting'), e(2, 'Leo', 'painting'), e(3, 'Aries', 'painting'), e(4, 'Aries', 'painting')]
  const aries = { id: 'a', pattern_type: 'lunar_sign', pattern_key: 'Aries' }
  assert.equal(journalSuggestions(two, [leo, aries], [], '2026-04-01', [], (c) => (c.condition_key === 'Leo' ? 3 : null))[0].pattern, 'l')
})

test('starters come from goals and chart', () => {
  const chart = { moon: { sign: 'Cancer' }, venus: { sign: 'Leo' } } as unknown as NatalChart
  const s = personalStarters(chart, [{ title: 'Finish the client project' }])
  assert.match(s[0].question, /Finish the client project/)
  assert.equal(s[1].condition_key, 'Cancer')
  assert.equal(guidedIdeas([], [], s)[0], s[0])
  assert.deepEqual(personalStarters(null, []), [])
})

test('slow transits become reflections', () => {
  const idea = { theme: 'Work' as const, question: 'Did I work today?', condition_type: 'aspect' as const, condition_key: 'Saturn:square:Sun', examples: [], count: 0, total: 0 }
  assert.ok(isSlow(idea) && !isSlow({ ...idea, condition_key: 'Venus:square:Sun' }))
  const start = guidedStart(idea, '2026-01-01')
  assert.equal(start.mode, 'reflect')
  assert.equal(themeOfQuestion(start.title), 'Work')
  assert.match(headline(idea), /during this transit\?$/)
  const study: Study = { ...idea, id: 's', title: start.title, started: '2026-01-01', finished: null, direction: 'unknown', mode: 'reflect' }
  const logs = ['01', '02', '03'].map((d) => ({ day: '2026-01-' + d, outcome: 'unsure' as const, matched: true, note: 'noticed' }))
  assert.equal(guidedProgress(study, logs, [], '2026-01-10', false).discovery, true)
  assert.equal(guidedProgress(study, logs.slice(1), [], '2026-01-10', false).discovery, false)
  assert.equal(progressSteps(study, summarize(study, [], '2026-01-10', []))[0].have, 0)
})

test('upcoming stretches', () => {
  assert.deepEqual(upcoming(on, '2026-01-02'), [['2026-01-02', '2026-01-02'], ['2026-01-11', '2026-01-12']])
})
