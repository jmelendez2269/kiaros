/**
 * Interactive Yearly Unwrapped: what each frame is built from.
 * Run: npx tsx --test lib/reflections/__tests__/wrapped.test.ts
 */

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { buildWrapped, wrappedGuess, wrappedMonths, wrappedRhythm, wrappedTransits, type WrappedInput } from '../wrapped'
import type { CheckInRow } from '../../insights/check-in-rhythms'

const days = (month: string, n: number) => Array.from({ length: n }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`)

describe('wrappedMonths', () => {
  it('runs January through November and counts distinct days', () => {
    const months = wrappedMonths(2026, '2026-11-30', [...days('2026-03', 5), '2026-03-01', '2026-12-02', '2025-12-30'], { '2026-03': 'March held a lot.' })
    assert.equal(months.length, 11)
    assert.equal(months[2].days, 5)
    assert.equal(months[2].line, 'March held a lot.')
    assert.equal(months[10].name, 'November')
    assert.equal(months.reduce((s, m) => s + m.days, 0), 5, 'December and last year are left out')
  })
  it('stops at the month holding the last day covered', () => {
    assert.equal(wrappedMonths(2026, '2026-06-14', [], {}).length, 6)
  })
})

describe('wrappedGuess', () => {
  const months = wrappedMonths(2026, '2026-11-30', [...days('2026-02', 4), ...days('2026-05', 9), ...days('2026-08', 6), ...days('2026-10', 2)], {})
  it('asks only when one month stands first, with four options in calendar order', () => {
    const guess = wrappedGuess(months)!
    assert.equal(guess.answer, '2026-05')
    assert.deepEqual(guess.options, ['2026-02', '2026-05', '2026-08', '2026-10'])
  })
  it('stays quiet on a tie or a thin record', () => {
    assert.equal(wrappedGuess(wrappedMonths(2026, '2026-11-30', [...days('2026-02', 4), ...days('2026-05', 4)], {})), null)
    assert.equal(wrappedGuess(wrappedMonths(2026, '2026-11-30', days('2026-02', 2), {})), null)
  })
})

describe('wrappedTransits', () => {
  const sky = [
    { id: 'c1', title: 'Mercury retrograde', subtitle: 'in Sagittarius', start: '2026-11-09', end: '2026-11-29', personal: false },
    { id: 'p2', title: 'Saturn square your Sun', subtitle: 'exact Jun 4', start: '2026-05-20', end: '2026-06-20', personal: true },
    { id: 'p1', title: 'Jupiter trine your Moon', subtitle: 'exact Mar 1', start: '2026-02-15', end: '2026-03-10', personal: true },
    { id: 'late', title: 'After the window', subtitle: '', start: '2026-12-10', end: '2026-12-20', personal: true },
  ]
  it('puts personal transits first, earliest first, and counts days recorded under each', () => {
    const t = wrappedTransits(sky, ['2026-03-01', '2026-03-02', '2026-03-02', '2026-06-01'], 2026, '2026-11-30')
    assert.deepEqual(t.map(x => x.id), ['p1', 'p2', 'c1'])
    assert.equal(t[0].daysRecorded, 2)
    assert.equal(t[1].daysRecorded, 1)
    assert.equal(t[2].daysRecorded, 0)
  })
})

describe('wrappedRhythm', () => {
  let n = 0
  const row = (phase: string, energy: number): CheckInRow => ({ log_date: `2026-04-${String(++n).padStart(2, '0')}`, energy_level: energy, mood_tag: null, lunar_phase: phase })
  it('needs enough check-ins before it says anything', () => {
    assert.equal(wrappedRhythm([row('Full', 5), row('New', 2)]), null)
  })
  it('names the brightest phase only when it sits clearly above the rest', () => {
    const rows = [...Array.from({ length: 5 }, () => row('Full', 5)), ...Array.from({ length: 5 }, () => row('New', 2))]
    const r = wrappedRhythm(rows)!
    assert.equal(r.brightest, 'Full')
    assert.equal(r.phases.length, 8)
    assert.ok(r.lines.Full?.startsWith('Under the Full Moon'))
  })
})

describe('buildWrapped', () => {
  const base: WrappedInput = {
    year: 2026, displayName: 'Ana', word: '  Root ', bigThree: { sun: 'Leo', moon: 'Pisces', rising: null }, through: '2026-11-30',
    recordedDates: [...days('2026-01', 3), '2026-12-05'], checkIns: [], monthLines: {}, sky: [],
    themes: [{ key: 'rest', label: 'Rest and space', distinctDays: 2, recurring: false }, { key: 'connection', label: 'Connection', distinctDays: 7, recurring: true }],
    storyFrames: [{ key: 'carry', kicker: 'Carry forward', big: 'Keep Sundays slow.' }],
  }
  it('works from the record alone, before the year report is prepared', () => {
    const w = buildWrapped(base)
    assert.equal(w.word, 'Root')
    assert.equal(w.observedDays, 3, 'December is not counted')
    assert.deepEqual(w.themes.map(t => t.key), ['connection', 'rest'])
    assert.equal(w.story.carry?.big, 'Keep Sundays slow.')
    assert.equal(w.story.year, undefined)
  })
  it("uses the year report's own counts once it exists", () => {
    const w = buildWrapped({ ...base, report: { observedDays: 40, months: [{ month: '2026-01', days: 12 }] } })
    assert.equal(w.observedDays, 40)
    assert.equal(w.months[0].days, 12)
  })
})

describe('a year mostly lived off the page', () => {
  const sky = [
    { id: 'pluto', title: 'Pluto squares your Moon', subtitle: '', start: '2026-11-13', end: '2026-12-01', personal: true, theme: 'Deep change, pressing on your feelings and home life' },
    { id: 'jup', title: 'Jupiter trines your rising', subtitle: '', start: '2026-02-14', end: '2026-04-04', personal: true, theme: 'Growth and opportunity, easing how you meet the world' },
    { id: 'merc', title: 'Mercury retrograde', subtitle: '', start: '2026-03-10', end: '2026-03-31', personal: false, theme: 'A time to review conversations, plans, travel and tech' },
    { id: 'season', title: 'Spring equinox', subtitle: '', start: '2026-03-20', end: '2026-03-20', personal: false },
  ]
  const base: WrappedInput = {
    year: 2026, displayName: null, word: null, bigThree: null, through: '2026-11-30',
    recordedDates: ['2026-10-02', '2026-10-09'], checkIns: [], monthLines: {}, sky, themes: [], storyFrames: [],
  }
  it('is led by the sky under ten recorded days, and by the record from ten', () => {
    assert.equal(buildWrapped(base).mode, 'sky')
    assert.equal(buildWrapped({ ...base, recordedDates: days('2026-05', 10) }).mode, 'record')
  })
  it('notes the month they arrived, only when it was after January of that year', () => {
    assert.equal(buildWrapped({ ...base, joinedOn: '2026-09-18' }).arrived, '2026-09')
    assert.equal(buildWrapped({ ...base, joinedOn: '2026-01-04' }).arrived, null)
    assert.equal(buildWrapped({ ...base, joinedOn: '2025-06-01' }).arrived, null)
    assert.equal(buildWrapped({ ...base, joinedOn: '2026-12-02' }).arrived, null)
  })
  it('features the longest personal transit', () => {
    assert.equal(buildWrapped(base).feature?.id, 'jup')
  })
  it('gives each month its sky, personal first, with plain themes only', () => {
    const march = buildWrapped(base).months[2]
    assert.deepEqual(march.sky.map(s => s.title), ['Jupiter trines your rising', 'Mercury retrograde'])
    assert.deepEqual(buildWrapped(base).months[5].sky, [])
  })
})
