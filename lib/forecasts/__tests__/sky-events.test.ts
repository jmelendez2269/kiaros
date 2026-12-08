/**
 * Run: npx tsx --test lib/forecasts/__tests__/sky-events.test.ts
 */

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import collectiveData from '@/lib/sky-cycles/data/collective-cycles.json'
import type { SkyCycle } from '@/lib/sky-cycles/types'
import type { NatalChart } from '@/types/blueprint'
import { chartNoteFor, monthRange, signMatch, skyEventsForYear } from '../sky-events'

const COLLECTIVE = (collectiveData as { cycles: SkyCycle[] }).cycles

// Only the fields these functions read.
const chart = (rising: NatalChart['rising'], timeUnknown = false) =>
  ({ rising, birthTimeUnknown: timeUnknown, sun: { sign: 'Gemini' } }) as unknown as NatalChart

describe('skyEventsForYear', () => {
  const events = skyEventsForYear(COLLECTIVE, [], 2027)

  it('lists the year from our own tables, in date order', () => {
    assert.ok(events.length >= 10)
    assert.ok(events.some((e) => e.title === 'Jupiter enters Virgo'))
    const starts = events.map((e) => e.startDate)
    assert.deepEqual(starts, [...starts].sort())
  })

  it('reads both signs of an eclipse season', () => {
    const eclipse = events.find((e) => e.id === 'eclipse:2027-02-06')
    assert.deepEqual(eclipse?.signs, ['Aquarius', 'Virgo'])
  })
})

describe('chartNoteFor', () => {
  it('places an event in the whole-sign house of its sign', () => {
    // Whole signs: counting from the rising sign as the 1st house, Aries to Virgo is 6, Sagittarius to Virgo is 10.
    assert.equal(
      chartNoteFor({ signs: ['Virgo'], personal: false }, chart('Aries')),
      'For you, this falls in your 6th house (daily work, health and routines).',
    )
    assert.equal(
      chartNoteFor({ signs: ['Virgo'], personal: false }, chart('Sagittarius')),
      'For you, this falls in your 10th house (work, reputation and public direction).',
    )
  })

  it('names both houses of an eclipse season', () => {
    const note = chartNoteFor({ signs: ['Aquarius', 'Virgo'], personal: false }, chart('Leo'))
    assert.equal(note, 'For you, this falls in your 7th house (partnerships and close one-to-one ties) and your 2nd house (money, values and self-worth).')
  })

  it('asks for a birth time instead of guessing a house', () => {
    assert.match(chartNoteFor({ signs: ['Leo'], personal: false }, chart('Leo', true)) ?? '', /birth time/)
  })

  it('leaves personal transits to their own title', () => {
    assert.equal(chartNoteFor({ signs: [], personal: true }, chart('Leo')), null)
  })
})

describe('signMatch and monthRange', () => {
  it('matches a sign-by-sign video to rising first, then Sun', () => {
    assert.equal(signMatch('Leo', chart('Leo')), 'rising')
    assert.equal(signMatch('Gemini', chart('Leo')), 'sun')
    assert.equal(signMatch('Pisces', chart('Leo')), 'other')
    assert.equal(signMatch('Leo', chart('Leo', true)), 'other')
    assert.equal(signMatch(null, chart('Leo')), null)
  })

  it('covers a whole month', () => {
    assert.deepEqual(monthRange(2, 2028), { start: '2028-02-01', end: '2028-02-29' })
    assert.deepEqual(monthRange(12, 2027), { start: '2027-12-01', end: '2027-12-31' })
  })
})
