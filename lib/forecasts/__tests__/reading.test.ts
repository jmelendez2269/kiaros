/**
 * Run: npx tsx --test lib/forecasts/__tests__/reading.test.ts
 */

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { resolveReading } from '../reading'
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
  {
    id: 'retrograde:Mars:2027-01-11',
    kind: 'retrograde',
    title: 'Mars retrograde',
    subtitle: 'Jan 11 to Apr 2',
    startDate: '2027-01-11',
    endDate: '2027-04-02',
    signs: ['Virgo'],
    personal: false,
  },
]

const lines = [0, 30, 95, 300, 872, 1200].map((seconds) => ({ seconds, text: `line ${seconds}` }))

describe('resolveReading', () => {
  it('builds moments from our own events, not the model', () => {
    const out = resolveReading(
      { forSign: 'leo', moments: [{ seconds: 872, eventId: 'ingress:Jupiter:Virgo:2027-07-26', month: null }] },
      events,
      lines,
      2027,
    )
    assert.equal(out.forSign, 'Leo')
    assert.deepEqual(out.moments, [
      {
        startSeconds: 872,
        cycleId: 'ingress:Jupiter:Virgo:2027-07-26',
        month: null,
        title: 'Jupiter enters Virgo',
        periodStart: '2027-07-26',
        periodEnd: '2027-08-25',
      },
    ])
  })

  it('makes a month moment cover the month', () => {
    const out = resolveReading({ forSign: null, moments: [{ seconds: 300, eventId: null, month: 2 }] }, events, lines, 2028)
    assert.equal(out.moments[0]?.title, 'February 2028')
    assert.equal(out.moments[0]?.periodEnd, '2028-02-29')
  })

  it('snaps a timestamp to the line it falls in', () => {
    const out = resolveReading({ forSign: null, moments: [{ seconds: 400, eventId: 'retrograde:Mars:2027-01-11', month: null }] }, events, lines, 2027)
    assert.equal(out.moments[0]?.startSeconds, 300)
  })

  it('drops invented events, bad months, times past the end, and duplicates', () => {
    const out = resolveReading(
      {
        forSign: 'Ophiuchus',
        moments: [
          { seconds: 30, eventId: 'ingress:Saturn:Leo:2027-01-01', month: null },
          { seconds: 30, eventId: 'ingress:Saturn:Leo:2027-01-01', month: 3 },
          { seconds: 95, eventId: null, month: 13 },
          { seconds: 99999, eventId: null, month: 4 },
          { seconds: 1200, eventId: 'retrograde:Mars:2027-01-11', month: null },
          { seconds: 95, eventId: 'retrograde:Mars:2027-01-11', month: null },
        ],
      },
      events,
      lines,
      2027,
    )
    assert.equal(out.forSign, null)
    assert.deepEqual(out.moments.map((m) => [m.startSeconds, m.cycleId]), [[95, 'retrograde:Mars:2027-01-11']])
  })
})
