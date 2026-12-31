/**
 * Long-cycle calculations checked against published examples.
 * Run: npx tsx --test lib/life-timeline/__tests__/cycles.test.ts
 */

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { computeNatalChart, getMoonLongitude, getSunLongitude, msToJDE } from '@/lib/ephemeris/astronomia-adapter'
import { findSolarReturnExactUtc } from '@/lib/artifacts/year-ahead/calculation'
import { computeNatalLots, sunAboveHorizon } from '../lots'
import {
  computeZodiacalReleasing,
  ZR_CIRCUIT_MONTHS,
  ZR_SIGN_YEARS,
} from '../zodiacal-releasing'
import { birthUtc, progressedSnapshot, TROPICAL_YEAR_DAYS } from '../progressions'
import { solarReturnsBetween } from '../solar-returns'
import { computeLongCycles } from '../cycles'
import { daysBetween } from '../dates'

function angular(a: number, b: number): number {
  const d = Math.abs(a - b) % 360
  return d > 180 ? 360 - d : d
}

describe('Valens releasing periods', () => {
  it('uses the published lesser years, with Capricorn at 27', () => {
    assert.equal(ZR_SIGN_YEARS.Aries, 15)
    assert.equal(ZR_SIGN_YEARS.Cancer, 25)
    assert.equal(ZR_SIGN_YEARS.Leo, 19)
    assert.equal(ZR_SIGN_YEARS.Capricorn, 27)
    assert.equal(ZR_SIGN_YEARS.Aquarius, 30)
    assert.equal(ZR_CIRCUIT_MONTHS, 211)
    const sum = Object.values(ZR_SIGN_YEARS).reduce((a, b) => a + b, 0)
    assert.equal(sum, 211)
  })
})

describe('Lot of Spirit and Fortune', () => {
  it('matches the day and night formulae on a known chart', () => {
    const chart = computeNatalChart({
      date: '1991-05-15',
      time: '08:20',
      timezone: 'America/New_York',
      lat: 40.7,
      lng: -74,
      timeUnknown: false,
    })
    const lots = computeNatalLots(chart)
    assert.ok(lots)
    assert.ok(chart.ascendantLongitude != null)
    const day = sunAboveHorizon(chart.sun.longitude, chart.ascendantLongitude!)
    assert.equal(lots!.diurnal, day)
    const asc = chart.ascendantLongitude!
    const expectedSpirit = day
      ? asc + chart.sun.longitude - chart.moon.longitude
      : asc + chart.moon.longitude - chart.sun.longitude
    const expectedFortune = day
      ? asc + chart.moon.longitude - chart.sun.longitude
      : asc + chart.sun.longitude - chart.moon.longitude
    assert.ok(angular(lots!.spirit.longitude, ((expectedSpirit % 360) + 360) % 360) < 0.0001)
    assert.ok(angular(lots!.fortune.longitude, ((expectedFortune % 360) + 360) % 360) < 0.0001)
  })

  it('hides lots when the birth time is unknown', () => {
    const chart = computeNatalChart({
      date: '1991-05-15',
      time: '12:00',
      timezone: 'America/New_York',
      lat: 40.7,
      lng: -74,
      timeUnknown: true,
    })
    assert.equal(computeNatalLots(chart), null)
  })
})

describe('Einstein zodiacal releasing from Spirit', () => {
  // Birth: 14 March 1879, 11:30 LMT, Ulm. Ulm LMT is UTC+0:40, so 10:50 UTC.
  // Published: Fortune near 3° Aries, Spirit near 21° Libra.
  // Source: Astromansion, "Zodiacal Releasing: How to Read It, with Einstein's Chart".
  const chart = computeNatalChart({
    date: '1879-03-14',
    time: '10:50',
    timezone: 'UTC',
    lat: 48.4011,
    lng: 9.9876,
    timeUnknown: false,
  })

  it('places Spirit in Libra and Fortune in Aries, as published', () => {
    const lots = computeNatalLots(chart)
    assert.ok(lots)
    assert.equal(lots!.spirit.sign, 'Libra')
    assert.equal(lots!.fortune.sign, 'Aries')
    assert.equal(lots!.diurnal, true)
  })

  it('opens the published level 1 periods on the 360-day year', () => {
    const lots = computeNatalLots(chart)!
    const zr = computeZodiacalReleasing({ birthDate: '1879-03-14', lots, until: '1955-04-18' })
    assert.equal(zr.startSign, 'Libra')
    assert.equal(zr.level1[0].sign, 'Libra')
    assert.equal(zr.level1[0].days, 8 * 360)
    assert.equal(zr.level1[0].peak, 'seventh')
    assert.equal(zr.level1[1].sign, 'Scorpio')
    assert.equal(zr.level1[2].sign, 'Sagittarius')
    assert.equal(zr.level1[3].sign, 'Capricorn')
    assert.equal(zr.level1[3].peak, 'tenth')
    // Published: Capricorn begins 12 September 1913.
    assert.equal(zr.level1[3].start, '1913-09-12')
    assert.equal(zr.level1[4].sign, 'Aquarius')
    assert.equal(zr.level1[4].start, '1940-04-23')
  })

  it('looses the bond in the long Capricorn period, into Cancer', () => {
    const lots = computeNatalLots(chart)!
    const zr = computeZodiacalReleasing({ birthDate: '1879-03-14', lots, until: '1955-04-18' })
    const cap = zr.level2.filter((p) => p.parentSign === 'Capricorn')
    const loose = cap.find((p) => p.loosingOfBond)
    assert.ok(loose)
    assert.equal(loose!.sign, 'Cancer')
    const before = cap[cap.indexOf(loose!) - 1]
    assert.equal(before.sign, 'Sagittarius')
    // 211 months of 30 days after the Capricorn level 1 start.
    assert.equal(daysBetween(zr.level1[3].start, loose!.start), 211 * 30)
  })
})

describe('John Kerry Spirit releasing', () => {
  // 11 December 1943, 8:03 AM MWT, Denver. Fortune and Spirit both in Gemini,
  // so Valens starts Spirit releasing from Cancer (Ellen Loehr Black, 2007).
  it('starts from Cancer when Fortune and Spirit share Gemini', () => {
    const chart = computeNatalChart({
      date: '1943-12-11',
      time: '08:03',
      timezone: 'America/Denver',
      lat: 39.7392,
      lng: -104.9842,
      timeUnknown: false,
    })
    const lots = computeNatalLots(chart)
    assert.ok(lots)
    assert.equal(lots!.fortune.sign, 'Gemini')
    assert.equal(lots!.spirit.sign, 'Gemini')
    const zr = computeZodiacalReleasing({ birthDate: '1943-12-11', lots: lots!, until: '2004-01-01' })
    assert.equal(zr.startedFromNextSign, true)
    assert.equal(zr.startSign, 'Cancer')
    assert.equal(zr.level1[0].days, 25 * 360)
  })
})

describe('secondary progressions', () => {
  it('places the natal Moon on the birth day', () => {
    const birth = birthUtc({ date: '1961-08-05', time: '05:24', timezone: 'UTC' })
    const snap = progressedSnapshot(birth, birth, '1961-08-04')
    const natalMoon = getMoonLongitude(msToJDE(birth.getTime()))
    assert.ok(angular(snap.moonLongitude, natalMoon) < 0.0001)
  })

  it('matches the published Obama progressed Moon near age 60', () => {
    // Birth certificate: 4 August 1961, 7:24 PM Honolulu = 5 August 1961, 05:24 UT.
    // TropicalAstro worked example: progressed Moon 9°41′ Leo at age 60.
    const birth = birthUtc({ date: '1961-08-05', time: '05:24', timezone: 'UTC' })
    const at = new Date('2021-08-04T10:00:00.000Z') // midnight Honolulu
    const snap = progressedSnapshot(birth, at, '2021-08-04')
    assert.equal(snap.moonSign, 'Leo')
    assert.ok(Math.abs(snap.moonDegree - (9 + 41 / 60)) < 1.2, `degree ${snap.moonDegree}`)
    assert.ok(Math.abs(snap.ageYears - 60) < 0.05)
  })

  it('uses a tropical year of 365.2422 days', () => {
    assert.equal(TROPICAL_YEAR_DAYS, 365.2422)
  })
})

describe('solar returns', () => {
  it('reuses findSolarReturnExactUtc and lands on the natal Sun', () => {
    const chart = computeNatalChart({
      date: '1991-05-15',
      time: '08:20',
      timezone: 'America/New_York',
      lat: 40.7,
      lng: -74,
      timeUnknown: false,
    })
    const marks = solarReturnsBetween(chart.sun.longitude, '1991-05-15', 2019, 2019)
    assert.equal(marks.length, 1)
    const exact = findSolarReturnExactUtc(chart.sun.longitude, '1991-05-15', 2019)
    assert.equal(marks[0].exactUtc, exact.toISOString())
    const sun = getSunLongitude(msToJDE(exact.getTime()))
    assert.ok(angular(sun, chart.sun.longitude) < 0.02)
    assert.ok(marks[0].date.startsWith('2019-05-1'))
  })
})

describe('birth time unknown', () => {
  it('hides releasing and progressions and says why', () => {
    const chart = computeNatalChart({
      date: '1991-05-15',
      time: '12:00',
      timezone: 'UTC',
      lat: 40.7,
      lng: -74,
      timeUnknown: true,
    })
    const cycles = computeLongCycles({
      chart,
      birth: { date: '1991-05-15', time: null, timeUnknown: true, timezone: 'UTC' },
      from: '1991-05-15',
      to: '2030-12-31',
    })
    assert.equal(cycles.releasing, null)
    assert.equal(cycles.progressedMoon.length, 0)
    assert.equal(cycles.hidden.length, 2)
    assert.ok(cycles.hidden.every((h) => h.reason.length > 20))
    assert.ok(cycles.solarReturns.length > 0)
    assert.ok(cycles.solarReturnNote)
  })
})
