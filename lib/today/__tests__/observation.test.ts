/**
 * Run: npx tsx --test lib/today/__tests__/observation.test.ts
 */
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { pickObservation } from '@/lib/today/observation'
import { getShapeOfToday } from '@/lib/today/shape-of-today'
import type { ActiveTransitRow } from '@/lib/today/get-active-transits'

const transit = (planet: ActiveTransitRow['planet']): ActiveTransitRow => ({
  planet, natalPlanet: 'Sun', aspect: 'trine', technical: '', plain: 'An easy current.', orb: 1, applying: true, rarity: 'frequent', rarityLabel: 'Often',
})
const base = {
  transits: [],
  writtenUnderTransits: {},
  writtenUnderSky: [],
  previousMoonEntry: null,
  moonSign: 'Libra',
  moonPhase: 'Last Quarter',
  houses: null,
  shape: getShapeOfToday({ moonPhase: 'last-quarter', moonSign: 'Libra' }),
}
const entry = { id: 'e1', title: 'A long walk', entry_date: '2026-11-05' }

describe('pickObservation', () => {
  it('leads with a transit the member has written under', () => {
    const o = pickObservation({ ...base, transits: [transit('Venus'), transit('Mars')], previousMoonEntry: entry, writtenUnderTransits: { 'Mars:trine:Sun': { count: 3, href: '/x' } } })
    assert.equal(o.title, 'Mars trines your Sun')
    assert.equal(o.remembered, true)
    assert.equal(o.link?.href, '/x')
  })
  it('then recalls an entry written under the same Moon', () => {
    const o = pickObservation({ ...base, transits: [transit('Venus')], previousMoonEntry: entry })
    assert.equal(o.note, 'From your journal, Nov 5, 2026')
    assert.equal(o.link?.href, '/journal?entry=e1')
  })
  it('then a sky written under before', () => {
    const o = pickObservation({ ...base, writtenUnderSky: [{ id: 'p', label: 'Moon in Libra', glyph: '', entries: 4 }] })
    assert.equal(o.note, 'Written under 4 times')
  })
  it('prefers a slower transit over the Moon', () => {
    assert.equal(pickObservation({ ...base, transits: [transit('Moon'), transit('Venus')] }).title, 'Venus trines your Sun')
    assert.equal(pickObservation({ ...base, transits: [transit('Moon')] }).title, 'Moon trines your Sun')
  })
  it('falls back to the Moon, with or without houses', () => {
    assert.equal(pickObservation(base).title, 'Last Quarter Moon in Libra')
    const o = pickObservation({ ...base, houses: { moon: { house: 4, ordinal: '4th', label: 'Home & roots' }, year: [] } })
    assert.equal(o.title, 'The Moon in your 4th house')
    assert.match(o.detail, /home and roots/)
  })
})
