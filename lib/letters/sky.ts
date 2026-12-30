/** When today's sky comes around again. Calculated from the ephemeris, server side. */
import {
  getDailyLongitudes, getMoonPhasesForYear, getSlowPlanetLongitudeForDate, getSunLongitude,
  getTrueNodeLongitude, msToJDE,
} from '@/lib/ephemeris/astronomia-adapter'
import { findMoonLongitudeCrossings } from '@/lib/ephemeris/moon-events'
import { addDays, angularSep, classifyEclipse, signOf } from '@/lib/sky-cycles/detect'
import { resolveTodayDateISO } from '@/lib/today/mock-today-date'
import type { OpeningSky } from './model'

const DAY = 86_400_000
/** Nothing opens sooner than this, so a letter has time to rest. */
const MIN_DAYS = 14
/** How close a later eclipse has to fall to count as the same part of the sky. */
const ECLIPSE_ORB = 10
const ECLIPSE_YEARS = 20

interface Lunation { ms: number; phase: 'new' | 'full'; lon: number; eclipse: 'solar' | 'lunar' | null }

const lunations = new Map<number, Lunation[]>()
function lunationsIn(year: number): Lunation[] {
  const hit = lunations.get(year)
  if (hit) return hit
  const list = getMoonPhasesForYear(year).flatMap((e): Lunation[] => {
    if (e.phase !== 'new' && e.phase !== 'full') return []
    const ms = Date.parse(`${e.date}T${e.time}:00Z`)
    const eclipse = classifyEclipse({ date: e.date, phase: e.phase, moonLongitude: e.longitude, nodeLongitude: getTrueNodeLongitude(msToJDE(ms)) })
    return [{ ms, phase: e.phase, lon: e.longitude, eclipse }]
  })
  lunations.set(year, list)
  return list
}

function nextLunation(fromMs: number, years: number, match: (l: Lunation) => boolean): Lunation | null {
  const first = new Date(fromMs).getUTCFullYear()
  for (let y = first; y <= first + years; y++) {
    const found = lunationsIn(y).find((l) => l.ms >= fromMs && match(l))
    if (found) return found
  }
  return null
}

const signed = (a: number, b: number) => ((((a - b) % 360) + 540) % 360) - 180
const place = (lon: number) => `${Math.floor(((lon % 360) + 360) % 30)}° ${signOf(lon)}`

function sunReturn(target: number, fromMs: number): number {
  let ms = fromMs + 365.2422 * DAY
  for (let i = 0; i < 6; i++) ms -= signed(getSunLongitude(msToJDE(ms)), target) * 1.0146 * DAY
  return ms
}

/** The first forward crossing after the planet has gone most of the way around. */
export function planetReturn(planet: 'Jupiter' | 'Saturn', target: number, today: string): string | null {
  const at = (d: number) => signed(getSlowPlanetLongitudeForDate(planet, addDays(today, d)), target)
  let day = planet === 'Jupiter' ? 9 * 365 : 25 * 365
  while (at(day) < -20 || at(day) > 0) {
    day += 30
    if (day > 34 * 365) return null
  }
  let prev = at(day)
  for (let i = 0; i < 1500; i += 5) {
    const next = at(day + 5)
    if (prev < 0 && next >= 0) {
      for (let d = day + 1; d <= day + 5; d++) if (at(d) >= 0) return addDays(today, d)
    }
    day += 5
    prev = next
  }
  return null
}

export function openingSkies(now: Date, timeZone: string): OpeningSky[] {
  const ms = now.getTime()
  const local = (t: number) => resolveTodayDateISO({ timeZone, now: new Date(t) })
  const today = local(ms)
  const sky = getDailyLongitudes(msToJDE(ms))
  const earliest = ms + MIN_DAYS * DAY
  const out: OpeningSky[] = []

  const moon = findMoonLongitudeCrossings(sky.moon, earliest, earliest + 30 * DAY)[0]
  if (moon) out.push({ kind: 'moon', label: `When the Moon returns to ${place(sky.moon)}`, detail: 'The Moon comes back to where it stands today.', opensOn: local(moon) })

  const soon = nextLunation(earliest, 1, () => true)
  if (soon) out.push({ kind: 'lunation', label: `The ${soon.phase} moon in ${signOf(soon.lon)}`, detail: 'A short while from now, under a new turn of the Moon.', opensOn: local(soon.ms) })

  // The full moon nearest today, so the return matches the season this was written in.
  const around = [-16, 16].flatMap((d) => lunationsIn(new Date(ms + d * DAY).getUTCFullYear()))
  const near = around.filter((l) => l.phase === 'full').reduce((a, b) => (Math.abs(a.ms - ms) <= Math.abs(b.ms - ms) ? a : b))
  const again = nextLunation(near.ms + 200 * DAY, 3, (l) => l.phase === 'full' && signOf(l.lon) === signOf(near.lon))
  if (again) out.push({ kind: 'same_lunation', label: `The next full moon in ${signOf(near.lon)}`, detail: `The full moon closest to today falls in ${signOf(near.lon)}. This is the next one there.`, opensOn: local(again.ms) })

  out.push({ kind: 'sun', label: `When the Sun returns to ${place(sky.sun)}`, detail: 'One full turn of the year from today.', opensOn: local(sunReturn(sky.sun, ms)) })

  const current = around.find((l) => l.eclipse && Math.abs(l.ms - ms) <= 3 * DAY)
  const target = current?.lon ?? sky.sun
  const eclipse = nextLunation(earliest, ECLIPSE_YEARS, (l) => !!l.eclipse && angularSep(l.lon, target) <= ECLIPSE_ORB)
  if (eclipse) out.push({ kind: 'eclipse', label: `The next eclipse near ${place(target)}`, detail: `A ${eclipse.eclipse} eclipse at ${place(eclipse.lon)}, close to ${current ? "this week's eclipse" : 'where the Sun stands today'}.`, opensOn: local(eclipse.ms) })

  for (const [planet, lon] of [['Jupiter', sky.jupiter], ['Saturn', sky.saturn]] as const) {
    const opensOn = planetReturn(planet, lon, today)
    if (opensOn) out.push({ kind: planet === 'Jupiter' ? 'jupiter' : 'saturn', label: `When ${planet} returns to ${place(lon)}`, detail: `${planet} travels the whole zodiac and comes back to where it stands today.`, opensOn })
  }
  return out.sort((a, b) => a.opensOn.localeCompare(b.opensOn))
}

export function skyToday(now: Date): string {
  const sky = getDailyLongitudes(msToJDE(now.getTime()))
  return `Sun in ${signOf(sky.sun)}, Moon in ${signOf(sky.moon)}`
}
