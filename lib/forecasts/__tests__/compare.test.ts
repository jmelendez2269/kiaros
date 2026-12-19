/**
 * Run: npx tsx --test lib/forecasts/__tests__/compare.test.ts
 */

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { skyEventMeetings, type ComparableMoment } from '../meetings'

const f = (id: string) => ({ id, channel_name: `Channel ${id}`, video_id: `vid${id}`.padEnd(11, 'x') })
const m = (forecast: string, cycle_id: string | null, take: string | null, start_seconds = 0): ComparableMoment => ({
  cycle_id,
  title: `t-${forecast}`,
  take,
  start_seconds,
  forecast: f(forecast),
})

describe('skyEventMeetings', () => {
  it('pairs takes from different forecasts on the same sky event', () => {
    const got = skyEventMeetings([
      m('a', 'ingress:Jupiter', 'A on Jupiter', 10),
      m('b', 'ingress:Jupiter', 'B on Jupiter', 20),
      m('a', 'ingress:Jupiter', 'A again, later', 99),
      m('a', 'eclipse:Feb', 'Only A here'),
      m('b', null, 'B theme with no event'),
      m('c', 'ingress:Jupiter', null),
    ])
    assert.equal(got.length, 1)
    assert.equal(got[0]?.cycleId, 'ingress:Jupiter')
    assert.deepEqual(got[0]?.takes.map((t) => [t.channelName, t.take]), [
      ['Channel a', 'A on Jupiter'],
      ['Channel b', 'B on Jupiter'],
    ])
  })

  it('gives the same hash for the same takes in any order, and a new one when a take changes', () => {
    const one = skyEventMeetings([m('a', 'x', 'A'), m('b', 'x', 'B')])[0]!.inputsHash
    const swapped = skyEventMeetings([m('b', 'x', 'B'), m('a', 'x', 'A')])[0]!.inputsHash
    const changed = skyEventMeetings([m('a', 'x', 'A, read again'), m('b', 'x', 'B')])[0]!.inputsHash
    assert.equal(one, swapped)
    assert.notEqual(one, changed)
  })
})
