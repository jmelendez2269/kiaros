/**
 * get-almanac-today.ts
 *
 * Everything the almanac lines on Today need, computed from the ephemeris for
 * the user's planner location and time zone. Pure (no database): the page
 * passes in location and the natal Moon. Labels are pre-formatted in the
 * user's time zone so client components never reformat instants.
 *
 * Plan: docs/planning/sky-timing-almanac-plan.md (Phase 2).
 */

import {
  getLunarReturns,
  getVoidOfCourseWindows,
  type VoidOfCourseWindow,
} from '../ephemeris/moon-events.ts'
import { getMoonLongitude, getSunLongitude, lonToSign, msToJDE } from '../ephemeris/astronomia-adapter.ts'
import {
  computePlanetaryHourBands,
  localMinutesSinceDate,
  type PlanetaryHourBand,
} from '../planetary/planetary-hours.ts'
import { DAY_RULER, getGoodFor, moonPhaseDirection, type GoodForResult, type MoonPhaseDirection } from '../almanac/good-for.ts'
import { getNextSabbat, hemisphereFromLatitude, type SabbatName } from '../almanac/wheel-of-year.ts'
import type { ZodiacSign } from '../../types/blueprint.ts'

const HOUR = 3_600_000
/** Waking day used to weigh how much of a void the user will actually live through. */
const WAKING_START_MIN = 7 * 60
const WAKING_END_MIN = 23 * 60
const LUNAR_RETURN_LOOKAHEAD_H = 48

export interface AlmanacVoidLine {
  /** Minutes since local midnight of the day it is listed under; may be < 0 or > 1440. */
  startMinute: number
  endMinute: number
  /** "4:12am – 3:05pm", or "until 9:13am" / "from 5:41pm" when it crosses midnight. */
  label: string
  nextSign: ZodiacSign
}

export interface AlmanacToday {
  date: string
  moonSign: ZodiacSign
  phase: MoonPhaseDirection
  dayRuler: (typeof DAY_RULER)[number]
  /** Planetary-hour bands for today (empty near the poles). */
  hours: PlanetaryHourBand[]
  voidsToday: AlmanacVoidLine[]
  /** The next void after today, when none falls today: "Wed 4:12am – 3:05pm". */
  nextVoidLabel: string | null
  goodFor: GoodForResult
  /** Week date → short label for the first void that starts that day ("4:12am"). */
  weekVoids: Record<string, string>
  nextSabbat: { name: SabbatName; date: string; daysUntil: number; dateLabel: string }
  lunarReturn: { atLabel: string; natalMoonLabel: string } | null
}

export interface AlmanacTodayInput {
  date: string
  lat: number
  timeZone: string
  lng: number
  /** Dates shown in the week ribbon (Mon–Sun containing `date`). */
  weekDates: string[]
  /** Natal Moon longitude, or null without a chart. */
  natalMoonLon: number | null
  natalMoonSign?: ZodiacSign | null
  natalMoonDegree?: number | null
}

function clock(at: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone })
    .format(at)
    .replace(' AM', 'am')
    .replace(' PM', 'pm')
}

function weekdayClock(at: Date, timeZone: string): string {
  const day = new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone }).format(at)
  return `${day} ${clock(at, timeZone)}`
}

function addDays(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

/** The instant of local noon on `date` in `timeZone`. */
function localNoon(date: string, timeZone: string): Date {
  const utcNoon = new Date(`${date}T12:00:00Z`)
  const offsetMin = localMinutesSinceDate(utcNoon, date, timeZone) - 720
  return new Date(utcNoon.getTime() - offsetMin * 60_000)
}

function voidLine(w: VoidOfCourseWindow, date: string, timeZone: string): AlmanacVoidLine {
  const startMinute = localMinutesSinceDate(w.start, date, timeZone)
  const endMinute = localMinutesSinceDate(w.end, date, timeZone)
  const label =
    startMinute < 0
      ? `until ${clock(w.end, timeZone)}`
      : endMinute > 1440
        ? `from ${clock(w.start, timeZone)}`
        : `${clock(w.start, timeZone)} – ${clock(w.end, timeZone)}`
  return { startMinute, endMinute, label, nextSign: w.nextSign }
}

export function getAlmanacToday(input: AlmanacTodayInput): AlmanacToday {
  const { date, lat, lng, timeZone } = input
  const noon = localNoon(date, timeZone)
  const jde = msToJDE(noon.getTime())
  const moonSign = lonToSign(getMoonLongitude(jde))
  const phase = moonPhaseDirection(getSunLongitude(jde), getMoonLongitude(jde))
  const dayRuler = DAY_RULER[new Date(`${date}T00:00:00Z`).getUTCDay()]

  const dates = [...input.weekDates, date].sort()
  const rangeStart = new Date(Date.parse(`${dates[0]}T00:00:00Z`) - 14 * HOUR)
  const lastDay = dates[dates.length - 1] > addDays(date, 4) ? dates[dates.length - 1] : addDays(date, 4)
  const rangeEnd = new Date(Date.parse(`${lastDay}T00:00:00Z`) + 38 * HOUR)
  const windows = getVoidOfCourseWindows(rangeStart, rangeEnd)

  const voidsToday = windows
    .map((w) => voidLine(w, date, timeZone))
    .filter((v) => v.endMinute > 0 && v.startMinute < 1440)

  const after = windows.find((w) => localMinutesSinceDate(w.start, date, timeZone) >= 1440)
  const nextVoidLabel =
    voidsToday.length === 0 && after ? `${weekdayClock(after.start, timeZone)} – ${clock(after.end, timeZone)}` : null

  const voidWakingMinutes = voidsToday.reduce(
    (acc, v) => acc + Math.max(0, Math.min(v.endMinute, WAKING_END_MIN) - Math.max(v.startMinute, WAKING_START_MIN)),
    0,
  )
  const goodFor = getGoodFor({ phase, moonSign, dayRuler, voidWakingMinutes })

  const weekVoids: Record<string, string> = {}
  for (const d of input.weekDates) {
    const first = windows.find((w) => {
      const m = localMinutesSinceDate(w.start, d, timeZone)
      return m >= 0 && m < 1440
    })
    if (first) weekVoids[d] = clock(first.start, timeZone)
  }

  const next = getNextSabbat(date, { hemisphere: hemisphereFromLatitude(lat), timeZone })
  const dateLabel = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(
    new Date(`${next.sabbat.date}T12:00:00Z`),
  )

  let lunarReturn: AlmanacToday['lunarReturn'] = null
  if (input.natalMoonLon !== null) {
    const dayStart = new Date(noon.getTime() - 12 * HOUR)
    const [at] = getLunarReturns(input.natalMoonLon, dayStart, new Date(dayStart.getTime() + LUNAR_RETURN_LOOKAHEAD_H * HOUR))
    if (at) {
      const sign = input.natalMoonSign ?? lonToSign(input.natalMoonLon)
      const deg = Math.floor(input.natalMoonDegree ?? input.natalMoonLon % 30)
      lunarReturn = { atLabel: weekdayClock(at, timeZone), natalMoonLabel: `${deg}° ${sign}` }
    }
  }

  return {
    date,
    moonSign,
    phase,
    dayRuler,
    hours: computePlanetaryHourBands({ date, lat, lng, timeZone }),
    voidsToday,
    nextVoidLabel,
    goodFor,
    weekVoids,
    nextSabbat: { name: next.sabbat.name, date: next.sabbat.date, daysUntil: next.daysUntil, dateLabel },
    lunarReturn,
  }
}

