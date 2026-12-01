/**
 * The year's eclipses and profection year, calculated for the Blueprint.
 * Run: npx tsx --test lib/blueprint/__tests__/year-anchors.test.ts
 */

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import type { NatalChart } from '@/types/blueprint'
import { anchorsToPromptText, chartEclipses, eclipsesInYear, natalHouseOf, profectionYears } from '../year-anchors'

const pos = (longitude: number) => ({ longitude, sign: 'Aries' as const, degree: longitude % 30, house: 1 })
/** Rising Aries, whole signs: Aquarius is the 11th house, Leo the 5th. Venus at 18° Aquarius, Mars at 10° Aquarius. */
const natal: NatalChart = {
  sun: pos(100), moon: pos(200), mercury: pos(110), venus: pos(318), mars: pos(310),
  jupiter: pos(20), saturn: pos(250), uranus: pos(280), neptune: pos(290), pluto: pos(230),
  rising: 'Aries', birthTimeUnknown: false, houseSystem: 'whole_sign', ascendantLongitude: 5, midheavenLongitude: 275,
}

describe('eclipsesInYear', () => {
  it('finds the eclipses of 2026 and 2027 with their types and signs', () => {
    const got = (y: number) => eclipsesInYear(y).map((e) => `${e.date} ${e.type} ${e.kind} ${e.sign}`)
    assert.deepEqual(got(2026), [
      '2026-02-17 annular solar Aquarius',
      '2026-03-03 total lunar Virgo',
      '2026-08-12 total solar Leo',
      '2026-08-28 partial lunar Pisces',
    ])
    assert.deepEqual(got(2027), [
      '2027-02-06 annular solar Aquarius',
      '2027-02-20 penumbral lunar Virgo',
      '2027-08-02 total solar Leo',
      '2027-08-17 penumbral lunar Aquarius',
    ])
  })

  it('marks penumbral eclipses as faint', () => {
    assert.deepEqual(eclipsesInYear(2027).filter((e) => e.faint).map((e) => e.date), ['2027-02-20', '2027-08-17'])
  })
})

describe('chartEclipses', () => {
  it('places each eclipse in the member’s house and names the natal points it falls on', () => {
    const [feb] = chartEclipses(2027, natal)
    assert.equal(feb.house, 11)
    assert.deepEqual(feb.touches.map((t) => [t.point, t.aspect]), [['Venus', 'conjunction']])
    const aug = chartEclipses(2027, natal).find((e) => e.date === '2027-08-02')!
    assert.equal(aug.house, 5)
    assert.deepEqual(aug.touches.map((t) => [t.point, t.aspect]), [['Mars', 'opposition']])
  })

  it('gives no house when the birth time is unknown, and leaves out the angles', () => {
    const unknown = { ...natal, birthTimeUnknown: true }
    assert.equal(natalHouseOf(318, unknown), null)
    assert.ok(chartEclipses(2027, unknown).every((e) => e.house === null && e.touches.every((t) => t.point !== 'Ascendant' && t.point !== 'Midheaven')))
  })
})

describe('profectionYears', () => {
  it('splits the plan year at the birthday, each with its house and Lord of the Year', () => {
    const years = profectionYears(natal, '1990-06-15', 2027)!
    assert.deepEqual(years.map((p) => [p.from, p.to, p.age, p.house, p.sign, p.lord]), [
      ['2027-01-01', '2027-06-14', 36, 1, 'Aries', 'Mars'],
      ['2027-06-15', '2027-12-31', 37, 2, 'Taurus', 'Venus'],
    ])
  })

  it('is one period for a Jan 1 birthday, and keeps a Feb 29 birthday on Feb 28', () => {
    assert.equal(profectionYears(natal, '1990-01-01', 2027)!.length, 1)
    assert.equal(profectionYears(natal, '1992-02-29', 2027)![1].from, '2027-02-28')
  })

  it('is not calculated without a birth time', () => {
    assert.equal(profectionYears({ ...natal, birthTimeUnknown: true }, '1990-06-15', 2027), null)
    assert.match(anchorsToPromptText({ eclipses: [], profection: null }).profection, /birth time is unknown/)
  })
})
