import { it } from 'node:test'
import assert from 'node:assert/strict'
import { resolveReading, type RawReading } from '../reading'
import { prepareTranscript, splitSections } from '../transcript'
import { conditionOfCycle, guessSpan, studyConditionFor, themeOf, topicHref, withoutKept } from '../topics'
import { isForecast, labels } from '../../connections/model'

const m = (over: Partial<RawReading['moments'][number]>): RawReading['moments'][number] =>
  ({ seconds: 0, title: 'Topic', take: 'A take.', eventId: null, startDate: null, endDate: null, ...over })
const lines = [0, 60, 120].map((seconds) => ({ seconds, text: 'words' }))

it('accepts plain text and keeps timestamps when present', () => {
  const plain = prepareTranscript('In March the sky asks for patience at work. '.repeat(40))!
  assert.equal(plain.timed, false)
  assert.ok(plain.passages.length > 1)
  assert.equal(prepareTranscript('too short'), null)
  const timed = prepareTranscript('0:00\nHello everyone and welcome\n0:30\n4 seconds\nNow on to March and work\n1:10\nThen April brings rest')!
  assert.equal(timed.timed, true)
  assert.ok(!timed.lines.some((l) => l.text.includes('4 seconds')))
  const srt = prepareTranscript('1\n00:00:01,000 --> 00:00:03,000\nHello there\n\n2\n00:00:20,000 --> 00:00:23,000\nMarch is busy\n\n3\n00:01:05,000 --> 00:01:08,000\nApril is calm')!
  assert.equal(srt.timed, true)
  assert.equal(srt.lines[2].seconds, 65)
})

it('splits long text into sections', () => {
  const p = Array.from({ length: 10 }, (_, i) => ({ seconds: i, text: 'x'.repeat(90) }))
  assert.equal(splitSections(p, 300).sections.length, 4)
  assert.equal(splitSections(p, 300, 2).unreadTail, true)
})

it('keeps general topics and the member sign in a twelve-sign video', () => {
  const raw = { forSign: null, moments: [m({ title: 'All' }), m({ title: 'Mine', sign: 'Leo', theme: 'work' }), m({ title: 'Other', sign: 'Aries' })] }
  const out = resolveReading(raw, [], lines, 2027, { memberSign: 'Leo', themes: true })
  assert.deepEqual(out.moments.map((x) => x.title), ['All', 'Mine'])
  assert.equal(out.moments[1].theme, 'Work')
  assert.equal(out.forSign, 'Leo')
})

it('holds weekly topics inside the week, even across New Year', () => {
  const span = { starts: '2026-12-28', ends: '2027-01-03' }
  const out = resolveReading({ forSign: null, moments: [m({ title: 'a', startDate: '2027-01-01' }), m({ title: 'b', startDate: '2026-06-01' })] }, [], lines, 2026, { span, timed: false })
  assert.deepEqual(out.moments.map((x) => [x.periodStart, x.periodEnd, x.startSeconds]), [['2027-01-01', '2027-01-01', 0], ['2026-12-28', '2027-01-03', 0]])
})

it('guesses the period from a title', () => {
  assert.deepEqual(guessSpan('Leo 2027 yearly horoscope', '2026-12-30', 2027), { cadence: 'Year', starts: '2027-01-01', ends: '2027-12-31' })
  assert.equal(guessSpan('March horoscope', '2026-12-30', 2027).starts, '2027-03-01')
  assert.equal(guessSpan('Weekly horoscope', '2026-12-30', 2027).cadence, 'Week')
})

it('maps topics to themes and study conditions', () => {
  assert.equal(themeOf({ theme: 'energy', title: 'x' }), 'Energy')
  assert.deepEqual(conditionOfCycle('retrograde:Mercury:2027-02-09'), { condition_type: 'retrograde', condition_key: 'Mercury' })
  assert.equal(studyConditionFor(null, 'Work').condition_type, 'lunar_phase')
  assert.equal(topicHref('f', 't', 5), '/forecasts/f?t=5&topic=t#topic-t')
  assert.ok(isForecast('take:1') && labels.take)
})

it('does not repeat topics kept for their history', () => {
  const kept = [{ id: '1', title: 'Old', cycle_id: 'c', period_start: '2027-02-01', period_end: '2027-02-20' }]
  const f = (title: string, cycleId: string | null) => ({ title, cycleId, periodStart: '2027-02-05', periodEnd: '2027-02-10' })
  assert.deepEqual(withoutKept([f('New words', 'c'), f('Other', null)], kept).map((x) => x.title), ['Other'])
})
