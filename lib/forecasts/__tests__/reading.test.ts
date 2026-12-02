/**
 * Run: npx tsx --test lib/forecasts/__tests__/reading.test.ts
 */

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { isWholeYear, MAX_TAKE_CHARS, resolveReading, type RawReading } from '../reading'
import type { ForecastSkyEvent } from '../sky-events'

const events: ForecastSkyEvent[] = [
  {
    id: 'ingress:Jupiter:Virgo:2027-07-26',
    kind: 'ingress',
    title: 'Jupiter enters Virgo',
    subtitle: 'Jul 26',
    startDate: '2027-07-26',
    endDate: '2027-08-25',
    signs: ['Virgo'],
    personal: false,
  },
]

const lines = [0, 30, 95, 300, 872, 1200].map((seconds) => ({ seconds, text: `line ${seconds}` }))

const moment = (over: Partial<RawReading['moments'][number]>): RawReading['moments'][number] => ({
  seconds: 300,
  title: 'A topic',
  take: 'Their view of it.',
  eventId: null,
  startDate: null,
  endDate: null,
  ...over,
})

describe('resolveReading', () => {
  it("keeps the astrologer's topic and take, linked to our sky event and its dates", () => {
    const out = resolveReading(
      {
        forSign: 'gemini',
        moments: [
          moment({
            seconds: 872,
            title: 'Career doors open as Jupiter enters your 4th',
            take: 'A summer to put down roots; they suggest waiting until after the eclipse to commit.',
            eventId: 'ingress:Jupiter:Virgo:2027-07-26',
          }),
        ],
      },
      events,
      lines,
      2027,
    )
    assert.equal(out.forSign, 'Gemini')
    assert.deepEqual(out.moments, [
      {
        startSeconds: 872,
        cycleId: 'ingress:Jupiter:Virgo:2027-07-26',
        title: 'Career doors open as Jupiter enters your 4th',
        take: 'A summer to put down roots; they suggest waiting until after the eclipse to commit.',
        periodStart: '2027-07-26',
        periodEnd: '2027-08-25',
      },
    ])
  })

  it('uses the dates they name, inside the year, over the sky event', () => {
    const out = resolveReading(
      { forSign: null, moments: [moment({ eventId: 'ingress:Jupiter:Virgo:2027-07-26', startDate: '2027-08-01', endDate: '2027-08-31' })] },
      events,
      lines,
      2027,
    )
    assert.equal(out.moments[0]?.periodStart, '2027-08-01')
    assert.equal(out.moments[0]?.periodEnd, '2027-08-31')
  })

  it('keeps topics outside our sky tables, across the year when they give no timing', () => {
    const out = resolveReading({ forSign: null, moments: [moment({ title: 'A year of finding your people' })] }, events, lines, 2027)
    assert.equal(out.moments[0]?.cycleId, null)
    assert.ok(isWholeYear(out.moments[0]!.periodStart, out.moments[0]!.periodEnd))
  })

  it('ignores dates outside the year, impossible dates, and unknown events', () => {
    const out = resolveReading(
      {
        forSign: null,
        moments: [
          moment({ title: 'Other year', startDate: '2028-03-01' }),
          moment({ seconds: 95, title: 'Impossible', startDate: '2027-02-30' }),
          moment({ seconds: 30, title: 'Invented event', eventId: 'ingress:Saturn:Leo:2027-01-01' }),
          moment({ seconds: 1200, title: 'Backwards', startDate: '2027-05-10', endDate: '2027-05-01' }),
        ],
      },
      events,
      lines,
      2027,
    )
    const byTitle = Object.fromEntries(out.moments.map((m) => [m.title, m]))
    assert.ok(isWholeYear(byTitle['Other year']!.periodStart, byTitle['Other year']!.periodEnd))
    assert.ok(isWholeYear(byTitle['Impossible']!.periodStart, byTitle['Impossible']!.periodEnd))
    assert.equal(byTitle['Invented event']!.cycleId, null)
    assert.equal(byTitle['Backwards']!.periodEnd, '2027-05-10')
  })

  it('snaps to real lines, drops times past the end and repeated topics, and keeps takes short', () => {
    const out = resolveReading(
      {
        forSign: 'Ophiuchus',
        moments: [
          moment({ seconds: 400, title: 'Spring', take: 'word '.repeat(200) }),
          moment({ seconds: 900, title: 'spring' }),
          moment({ seconds: 99999, title: 'Past the end' }),
          moment({ seconds: 30, title: '   ', eventId: null }),
        ],
      },
      events,
      lines,
      2027,
    )
    assert.equal(out.forSign, null)
    assert.deepEqual(out.moments.map((m) => [m.startSeconds, m.title]), [[300, 'Spring']])
    assert.ok((out.moments[0]?.take?.length ?? 0) <= MAX_TAKE_CHARS)
  })
})
