import test from 'node:test'
import assert from 'node:assert/strict'
import type { BlueprintOutput } from '../../types/blueprint'
import { excerpt, rankMemories, recallWindows, type Candidate } from '../journal/recall-score'
import { sourcesIn } from '../oracle/focus'
import { readQuestion, windowOf } from './question'
import { answerBlock, nextPlanYear, parseFocus, pickReviews, pickStudies, pickThreads, pickTopics, planSlice, reviewYears, sourcesOf, threadsOf, type AnswerContext } from './select'
import type { ContextTopic, StudyProgress } from './shared'

const today = '2026-12-30'
const topic = (id: string, o: Partial<ContextTopic> = {}): ContextTopic => ({ id, forecast_id: 'f', title: 'A turning point', take: 'Something shifts.', astrologer: 'Ana', period_start: '2027-04-01', period_end: '2027-04-20', cycle_id: null, theme: null, href: '/forecasts/f', when: 'Apr', ...o })
const study = (id: string, o: Partial<StudyProgress> = {}): StudyProgress => ({ id, question: 'Did I paint today?', sky: 'Full Moon', started: '2026-10-01', finished: null, condition_type: 'lunar_phase', condition_key: 'Full', reflect: false, shared: true, answers: 6, inside: { yes: 2, known: 3 }, outside: { yes: 1, known: 3 }, ...o })
const empty: AnswerContext = { window: null, sky: [], plans: [], topics: [], studies: [], threads: [], reviews: [] }

test('reads dates in a question', () => {
  assert.deepEqual(windowOf('What should I pay attention to in spring 2027?', today), { from: '2027-03-01', to: '2027-05-31', label: 'Spring 2027' })
  assert.equal(windowOf('what happened last March', today)?.from, '2026-03-01')
  assert.equal(windowOf('plans for March', today)?.from, '2027-03-01')
  assert.equal(windowOf('May I ask something?', today), null)
  assert.equal(windowOf('why do I fall back into this', today), null)
  assert.equal(windowOf('next month', today)?.from, '2027-01-01')
  assert.equal(windowOf('June to August 2027', today)?.to, '2027-08-31')
})

test('reads sky and intent', () => {
  const a = readQuestion('What was happening the last time Mercury was retrograde?', today)
  assert.deepEqual(a.sky, [{ condition_type: 'retrograde', condition_key: 'Mercury' }])
  assert.ok(a.returning)
  assert.deepEqual(readQuestion('Saturn squares my Sun', today).sky, [{ condition_type: 'aspect', condition_key: 'Saturn:square:Sun' }])
})

test('picks topics for the window and hears each astrologer', () => {
  const list = [topic('1'), topic('2'), topic('3'), topic('4', { astrologer: 'Ben' }), topic('5', { period_start: '2027-09-01', period_end: '2027-09-10' })]
  const ids = pickTopics(list, readQuestion('spring 2027', today), today, null, 3).map((t) => t.id)
  assert.deepEqual(ids, ['1', '2', '4'])
  assert.deepEqual(pickTopics(list, readQuestion('hello', today), today, null), [])
  assert.equal(pickTopics(list, readQuestion('hello', today), today, { kind: 'take', id: '5' })[0].id, '5')
})

test('unshared studies never reach Stelloquy', () => {
  const a = readQuestion('my self-discovery questions', today)
  assert.deepEqual(pickStudies([study('a'), study('b', { shared: false })], a, { kind: 'study', id: 'b' }).map((s) => s.id), ['a'])
})

test('private connection items are described by type only', () => {
  const items = [{ key: 'entry:1', label: 'Studio day', day: '2026-05-01', detail: null }, { key: 'moment:2', label: 'Secret move', day: '2026-06-01', detail: null }]
  const edges = [{ id: 'e', a: 'entry:1', b: 'moment:2' }]
  const [t] = threadsOf(items, edges, new Set(['entry:1']), 'moment:2')
  assert.ok(!JSON.stringify(t).includes('Secret'))
  assert.ok(t.linked[0].includes('Studio day'))
  assert.equal(threadsOf(items, edges, new Set(), null).length, 0)
  assert.equal(pickThreads([t], readQuestion('hello', today), { kind: 'thread', id: 'moment:2' }).length, 1)
})

test('look backs follow the asked dates', () => {
  const r = [{ label: 'Nov', from: '2026-11-01', to: '2026-11-30', summary: 'Quiet.', href: '/r' }]
  assert.equal(pickReviews(r, readQuestion('spring 2027', today)).length, 0)
  assert.equal(pickReviews(r, readQuestion('hello', today)).length, 1)
})

test('year turn rules and blueprint slices', () => {
  assert.equal(nextPlanYear(today), 2027)
  assert.equal(nextPlanYear('2027-01-02'), null)
  assert.deepEqual(reviewYears('2027-01-02'), [2027, 2026])
  assert.deepEqual(reviewYears(today), [2026])
  const b = { yearTheme: 'Build', yearSummary: '', quarters: [], weeks: [], months: [{ month: 4, name: 'April', theme: 'Open' }, { month: 9, name: 'September', theme: 'Close' }] } as unknown as BlueprintOutput
  const s = planSlice(b, 2027, windowOf('spring 2027', today), true)!
  assert.ok(s.lines.some((l) => l.includes('Open')) && !s.lines.some((l) => l.includes('Close')))
})

test('prompt credits astrologers and sources are listed', () => {
  assert.equal(answerBlock(empty), '')
  const c = { ...empty, topics: [topic('1')] }
  assert.match(answerBlock(c), /name the astrologer/)
  assert.match(answerBlock(c), /Ana \(astrologer\)/)
  assert.equal(sourcesIn({ sources: sourcesOf(c) }).length, 1)
  assert.equal(sourcesIn({ sources: [{ kind: 'x', label: 'y', href: 'https://evil' }] }).length, 0)
  assert.equal(parseFocus({ kind: 'other', id: '1' }), null)
})

test('recall uses dates, life areas and returning skies', () => {
  const c = (id: string, entry_date: string, body: string, themes: Candidate['themes'] = []): Candidate => ({ id, entry_date, title: null, body, themes })
  const candidates = [c('date', '2026-06-10', 'Walked.'), c('area', '2026-08-01', 'The garden needs water.'), c('sky', '2026-09-01', 'Long day.'), c('none', '2026-10-01', 'Nothing.')]
  const ids = (q: string, extra = {}) => rankMemories({ candidates, asked: readQuestion(q, today), today, matched: [], ...extra }).map((r) => r.id)
  assert.deepEqual(ids('what happened in June?'), ['date'])
  assert.deepEqual(ids('how is my garden', { areas: [{ name: 'Garden' }] }), ['area'])
  assert.deepEqual(ids('last time?', { skies: [{ label: 'Full Moon', strong: true, matches: (d: string) => d === '2026-09-01' }] }), ['sky'])
  assert.equal(recallWindows(windowOf('spring 2027', today), today)[0].from, '2026-03-01')
  assert.ok(excerpt('x '.repeat(400) + 'garden', ['garden']).includes('garden'))
})
