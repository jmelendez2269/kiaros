/**
 * Sky almanac primitives — void-of-course Moon, Moon ingresses, lunar return,
 * wheel of the year, "good today for".
 *
 * Fixtures: the week of 30 Nov 2026, cross-checked against an independent
 * 5-minute brute-force scan of the same ephemeris (New York times in comments).
 * Plan: docs/planning/sky-timing-almanac-plan.md (Phase 1).
 */

import assert from 'node:assert/strict'
import {
  getLunarReturns,
  getMoonIngresses,
  getVoidOfCourseWindows,
} from '../lib/ephemeris/moon-events.ts'
import { getMoonLongitude, getSunLongitude, msToJDE } from '../lib/ephemeris/astronomia-adapter.ts'
import { getNextSabbat, getSabbatsForYear, hemisphereFromLatitude } from '../lib/almanac/wheel-of-year.ts'
import { DAY_RULER, getGoodFor, moonPhaseDirection } from '../lib/almanac/good-for.ts'
import { getAlmanacToday } from '../lib/today/get-almanac-today.ts'

const MIN = 60_000
const near = (actual: Date, expectedIso: string, tolMin: number, label: string) => {
  const diff = Math.abs(actual.getTime() - Date.parse(expectedIso)) / MIN
  assert.ok(diff <= tolMin, `${label}: ${actual.toISOString()} is ${diff.toFixed(1)} min from ${expectedIso}`)
}

// ─── Void of course, week of 30 Nov 2026 ────────────────────────────────────
const VOC_FIXTURE = [
  // [start UTC, end UTC, last aspect planet, aspect, next sign]   (New York)
  ['2026-11-30T10:10Z', '2026-11-30T14:15Z', 'venus', 'sextile', 'Virgo'],        // Mon 5:10am – 9:15am
  ['2026-12-02T09:10Z', '2026-12-02T20:05Z', 'mercury', 'sextile', 'Libra'],      // Wed 4:10am – 3:05pm
  ['2026-12-04T22:45Z', '2026-12-05T04:40Z', 'jupiter', 'sextile', 'Scorpio'],    // Fri 5:45pm – 11:40pm
  ['2026-12-07T09:10Z', '2026-12-07T15:10Z', 'jupiter', 'square', 'Sagittarius'], // Mon 4:10am – 10:10am
  ['2026-12-09T21:10Z', '2026-12-10T03:10Z', 'jupiter', 'trine', 'Capricorn'],    // Wed 4:10pm – 10:10pm
] as const

const voc = getVoidOfCourseWindows(new Date('2026-11-30T05:00Z'), new Date('2026-12-10T05:00Z'))
assert.equal(voc.length, VOC_FIXTURE.length, `expected ${VOC_FIXTURE.length} void windows, got ${voc.length}`)
VOC_FIXTURE.forEach(([s, e, planet, aspect, sign], i) => {
  const w = voc[i]
  near(w.start, s, 8, `void ${i} start`)
  near(w.end, e, 8, `void ${i} end`)
  assert.equal(w.lastAspect?.planet, planet, `void ${i} last aspect planet`)
  assert.equal(w.lastAspect?.aspect, aspect, `void ${i} last aspect`)
  assert.equal(w.nextSign, sign, `void ${i} next sign`)
  assert.ok(w.start < w.end, `void ${i} ordered`)
})

// A window that began before the range is returned whole.
const midVoid = getVoidOfCourseWindows(new Date('2026-12-02T12:00Z'), new Date('2026-12-02T13:00Z'))
assert.equal(midVoid.length, 1)
near(midVoid[0].start, '2026-12-02T09:10Z', 8, 'mid-void start')

// No windows in a quiet hour.
assert.equal(getVoidOfCourseWindows(new Date('2026-12-01T12:00Z'), new Date('2026-12-01T13:00Z')).length, 0)

// Share of time void over three months stays in the modern-definition range (~23% in 2026).
{
  const s = new Date('2026-09-01T00:00Z')
  const e = new Date('2026-12-01T00:00Z')
  const total = getVoidOfCourseWindows(s, e).reduce((acc, w) => {
    const a = Math.max(w.start.getTime(), s.getTime())
    const b = Math.min(w.end.getTime(), e.getTime())
    return acc + Math.max(0, b - a)
  }, 0)
  const share = total / (e.getTime() - s.getTime())
  assert.ok(share > 0.15 && share < 0.32, `void share ${share.toFixed(3)} outside the expected range`)
}

// ─── Moon ingresses ─────────────────────────────────────────────────────────
const ingresses = getMoonIngresses(new Date('2026-12-01T00:00Z'), new Date('2026-12-10T05:00Z'))
assert.deepEqual(ingresses.map((x) => x.sign), ['Libra', 'Scorpio', 'Sagittarius', 'Capricorn'])
near(ingresses[0].at, '2026-12-02T20:05Z', 5, 'ingress Libra')
for (const x of ingresses) {
  const lon = getMoonLongitude(msToJDE(x.at.getTime()))
  const offset = Math.min(lon % 30, 30 - (lon % 30))
  assert.ok(offset < 0.02, `ingress ${x.sign} lands ${offset.toFixed(3)}° off the cusp`)
}

// ─── Lunar return (sample natal Moon 26° Virgo = 176°) ─────────────────────
{
  const natal = 176
  const [first] = getLunarReturns(natal, new Date('2026-12-01T00:00Z'), new Date('2026-12-05T00:00Z'))
  assert.ok(first, 'lunar return found')
  // Wed 2 Dec ~7:44am New York. (The mockup said Tue ~8pm: that read a noon-UTC table as midnight.)
  near(first, '2026-12-02T12:44Z', 10, 'lunar return')
  const lon = getMoonLongitude(msToJDE(first.getTime()))
  assert.ok(Math.abs(lon - natal) < 0.02, `lunar return longitude ${lon}`)

  const year = getLunarReturns(natal, new Date('2027-01-01T00:00Z'), new Date('2028-01-01T00:00Z'))
  assert.ok(year.length === 13 || year.length === 14, `13–14 returns a year, got ${year.length}`)
  for (let i = 1; i < year.length; i++) {
    const days = (year[i].getTime() - year[i - 1].getTime()) / 86_400_000
    assert.ok(days > 26.9 && days < 27.8, `return spacing ${days.toFixed(2)} days`)
  }
}

// ─── Wheel of the year ──────────────────────────────────────────────────────
{
  const ny = 'America/New_York'
  const north = getSabbatsForYear(2026, { hemisphere: 'north', timeZone: ny })
  assert.deepEqual(north.map((s) => s.name), ['Imbolc', 'Ostara', 'Beltane', 'Litha', 'Lammas', 'Mabon', 'Samhain', 'Yule'])
  const byName = Object.fromEntries(north.map((s) => [s.name, s]))
  assert.equal(byName.Ostara.date, '2026-03-20')
  assert.equal(byName.Litha.date, '2026-06-21')
  assert.equal(byName.Mabon.date, '2026-09-22') // 23 Sep 00:05 UTC is still the 22nd in New York
  assert.equal(byName.Yule.date, '2026-12-21')
  assert.equal(byName.Samhain.date, '2026-10-31')
  assert.equal(byName.Samhain.at, null)
  near(byName.Ostara.at!, '2026-03-20T14:46Z', 45, 'March equinox')
  near(byName.Litha.at!, '2026-06-21T08:24Z', 45, 'June solstice')
  near(byName.Mabon.at!, '2026-09-23T00:05Z', 45, 'September equinox')
  near(byName.Yule.at!, '2026-12-21T20:50Z', 45, 'December solstice')
  // Sun is exactly at the cardinal point.
  const sunAtYule = getSunLongitude(msToJDE(byName.Yule.at!.getTime()))
  assert.ok(Math.abs(sunAtYule - 270) < 0.01, `Sun at Yule ${sunAtYule}`)

  const south = getSabbatsForYear(2026, { hemisphere: 'south', timeZone: 'Australia/Sydney' })
  const sByName = Object.fromEntries(south.map((s) => [s.name, s]))
  assert.equal(sByName.Yule.kind, 'solstice')
  assert.ok(sByName.Yule.date.startsWith('2026-06-2'), `southern Yule ${sByName.Yule.date}`)
  assert.ok(sByName.Litha.date.startsWith('2026-12-2'), `southern Litha ${sByName.Litha.date}`)
  assert.equal(sByName.Samhain.date, '2026-05-01')

  assert.deepEqual(getNextSabbat('2026-12-01', { hemisphere: 'north', timeZone: ny }).sabbat.name, 'Yule')
  assert.equal(getNextSabbat('2026-12-01', { hemisphere: 'north', timeZone: ny }).daysUntil, 20)
  assert.equal(getNextSabbat('2026-12-01', { hemisphere: 'south', timeZone: 'Australia/Sydney' }).sabbat.name, 'Litha')
  assert.equal(getNextSabbat('2026-12-25', { hemisphere: 'north', timeZone: ny }).sabbat.name, 'Imbolc') // rolls into next year

  assert.equal(hemisphereFromLatitude(40.7), 'north')
  assert.equal(hemisphereFromLatitude(-33.9), 'south')
  assert.equal(hemisphereFromLatitude(null), 'north')
}

// ─── Good today for ─────────────────────────────────────────────────────────
{
  // Tue 1 Dec 2026, noon New York: waning Moon in Virgo, Mars's day.
  const jde = msToJDE(Date.parse('2026-12-01T17:00Z'))
  const phase = moonPhaseDirection(getSunLongitude(jde), getMoonLongitude(jde))
  assert.equal(phase, 'waning')
  const tue = getGoodFor({ phase, moonSign: 'Virgo', dayRuler: DAY_RULER[2] })
  assert.deepEqual(tue.tags, ['sorting', 'editing', 'clearing out', 'courage'])
  assert.ok(tue.favouredIntentions.includes('release'), 'waning Mars day favours release')
  assert.ok(!tue.favouredIntentions.includes('courage'), 'increase kinds are not favoured while waning')

  // Wed 2 Dec: void 4:10am – 3:05pm covers most of the waking day.
  const wed = getGoodFor({ phase: 'waning', moonSign: 'Libra', dayRuler: DAY_RULER[3], voidWakingMinutes: 485 })
  assert.equal(wed.tags[0], 'rest and routine')
  assert.ok(wed.tags.length >= 3 && wed.tags.length <= 4)

  assert.equal(moonPhaseDirection(100, 105), 'dark')
  assert.equal(moonPhaseDirection(100, 285), 'full')
  assert.equal(moonPhaseDirection(100, 190), 'waxing')
  assert.equal(moonPhaseDirection(100, 30), 'waning')
  const fullDay = getGoodFor({ phase: 'full', moonSign: 'Cancer', dayRuler: 'Moon' })
  assert.ok(fullDay.favouredIntentions[0] === 'home' || fullDay.favouredIntentions[0] === 'rest' || fullDay.favouredIntentions[0] === 'begin')
}

// ─── Today loader (New York, sample natal Moon 26° Virgo) ───────────────────
{
  const week = ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']
  const base = { lat: 40.7128, lng: -74.006, timeZone: 'America/New_York', weekDates: week, natalMoonLon: 176, natalMoonSign: 'Virgo' as const, natalMoonDegree: 26 }
  const tue = getAlmanacToday({ ...base, date: '2026-12-01' })
  assert.equal(tue.moonSign, 'Virgo')
  assert.equal(tue.dayRuler, 'Mars')
  assert.equal(tue.voidsToday.length, 0)
  assert.equal(tue.nextVoidLabel, 'Wed 4:12am – 3:05pm')
  assert.deepEqual(tue.weekVoids, { '2026-11-30': '5:11am', '2026-12-02': '4:12am', '2026-12-04': '5:41pm' })
  assert.deepEqual(tue.nextSabbat, { name: 'Yule', date: '2026-12-21', daysUntil: 20, dateLabel: 'Mon 21 Dec' })
  assert.deepEqual(tue.lunarReturn, { atLabel: 'Wed 7:44am', natalMoonLabel: '26° Virgo' })
  assert.ok(tue.hours.length >= 24, 'planetary hours for the day')

  const wed = getAlmanacToday({ ...base, date: '2026-12-02' })
  assert.equal(wed.voidsToday.length, 1)
  assert.equal(wed.voidsToday[0].label, '4:12am – 3:05pm')
  assert.equal(wed.voidsToday[0].nextSign, 'Libra')
  assert.equal(wed.nextVoidLabel, null)
  assert.equal(wed.goodFor.tags[0], 'rest and routine')

  // A void that crosses midnight is labelled from/until on each side.
  const fri = getAlmanacToday({ ...base, date: '2026-12-04' })
  assert.equal(fri.voidsToday[0].label, '5:41pm – 11:36pm')
  const mon = getAlmanacToday({ ...base, date: '2026-11-30', weekDates: week })
  assert.ok(mon.voidsToday[0].label.includes('5:11am'))

  // No chart: no lunar return, everything else still works.
  const noChart = getAlmanacToday({ ...base, date: '2026-12-01', natalMoonLon: null })
  assert.equal(noChart.lunarReturn, null)
  assert.equal(noChart.nextSabbat.name, 'Yule')

  // Southern Hemisphere user gets Litha next.
  const sydney = getAlmanacToday({ ...base, date: '2026-12-01', lat: -33.87, lng: 151.21, timeZone: 'Australia/Sydney' })
  assert.equal(sydney.nextSabbat.name, 'Litha')
}

console.log('sky almanac: void of course, ingresses, lunar return, wheel of the year, good-for, Today loader OK')
