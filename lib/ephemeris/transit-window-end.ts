/**
 * transit-window-end.ts
 *
 * The year ephemeris stops on Dec 31, so a slow transit window built from
 * it looks like it ends on Dec 31 too ("17d left" on a Pluto transit that
 * runs another two years). This scans past the cached year, one planet at
 * a time, to find the day the transit really leaves orb.
 *
 * Server-only: pulls in the VSOP87 data through the astronomia adapter.
 */

import { getSlowPlanetLongitudeForDate, normalizeDeg } from './astronomia-adapter'
import type { AspectType, Planet } from '@/types/blueprint'
import type { SkyTimelineEntry } from '@/lib/human-design'

type SlowPlanet = 'Jupiter' | 'Saturn' | 'Uranus' | 'Neptune' | 'Pluto'

const SLOW: ReadonlySet<Planet> = new Set<Planet>(['Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto'])

const ASPECT_ANGLE: Record<AspectType, number> = {
  conjunction: 0,
  sextile: 60,
  square: 90,
  trine: 120,
  opposition: 180,
}

/** Coarse step while scanning ahead. Slow planets move < 0.25°/day. */
const STEP_DAYS = 4
/** How far ahead to look at most. Pluto windows at 3° can run ~3 years. */
const MAX_SCAN_DAYS = 6 * 365
/**
 * After the last in-orb day, keep looking this long before calling the
 * window closed: a retrograde loop can carry the planet back into orb
 * months later, and buildSkyTimeline treats those passes as one window.
 */
const REENTRY_GAP_DAYS = 400

function addDays(date: string, n: number): string {
  const d = new Date(`${date}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

function orbOn(planet: SlowPlanet, natalLon: number, angle: number, date: string): number {
  const diff = Math.abs(normalizeDeg(getSlowPlanetLongitudeForDate(planet, date) - natalLon))
  const sep = diff > 180 ? 360 - diff : diff
  return Math.abs(sep - angle)
}

/**
 * Returns the real last in-orb date for a window whose cached data ends on
 * `cachedEnd`, or `cachedEnd` itself if the transit does not carry on past
 * it (or the planet is too fast for this to matter).
 */
export function findTransitWindowEnd(opts: {
  planet: Planet
  natalLongitude: number
  aspect: AspectType
  cachedEnd: string
  orbThreshold?: number
}): string {
  const { planet, natalLongitude, aspect, cachedEnd } = opts
  if (!SLOW.has(planet)) return cachedEnd
  const slow = planet as SlowPlanet
  const threshold = opts.orbThreshold ?? 3
  const angle = ASPECT_ANGLE[aspect]

  let lastHit = cachedEnd
  for (let offset = STEP_DAYS; offset <= MAX_SCAN_DAYS; offset += STEP_DAYS) {
    const date = addDays(cachedEnd, offset)
    if (orbOn(slow, natalLongitude, angle, date) <= threshold) {
      lastHit = date
    } else if (offset - daysBetween(cachedEnd, lastHit) > REENTRY_GAP_DAYS) {
      break
    }
  }

  // Refine the coarse hit to the day.
  let refined = lastHit
  for (let d = 1; d < STEP_DAYS; d++) {
    const date = addDays(lastHit, d)
    if (orbOn(slow, natalLongitude, angle, date) <= threshold) refined = date
    else break
  }
  return refined
}

function daysBetween(a: string, b: string): number {
  return Math.round(
    (new Date(`${b}T12:00:00Z`).getTime() - new Date(`${a}T12:00:00Z`).getTime()) / 86_400_000,
  )
}

/**
 * The cached ephemeris stops at the end of the year, so a sky-timeline
 * window still in orb on that day looks like it closes then. Returns the
 * entry with its real end, duration and days-left.
 */
export function withRealWindowEnd(
  e: SkyTimelineEntry,
  today: string,
  lastCachedDay: string | null,
): SkyTimelineEntry {
  if (!lastCachedDay || e.endDate !== lastCachedDay) return e
  const endDate = findTransitWindowEnd({
    planet: e.planet,
    natalLongitude: e.natalLongitude,
    aspect: e.aspect,
    cachedEnd: e.endDate,
  })
  if (endDate === e.endDate) return e
  return {
    ...e,
    endDate,
    durationDays: daysBetween(e.startDate, endDate) + 1,
    daysFromTodayToEnd: daysBetween(today, endDate),
  }
}
