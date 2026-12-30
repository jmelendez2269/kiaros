import {
  getDailyLongitudes,
  getDailyLongitudesForDate,
  getMoonPhasesForYear,
  getTrueNodeLongitude,
  msToJDE,
  type DailyPlanetLongitudes,
} from '@/lib/ephemeris/astronomia-adapter'
import type { Planet } from '@/types/blueprint'
import { addDays, type LongitudeSeries, type MoonEvent } from './detect'

// Longitudes for a date never change, so a warm server instance reuses them.
const lonCache = new Map<string, DailyPlanetLongitudes>()
const MAX_CACHE = 4000

function lonsFor(date: string): DailyPlanetLongitudes {
  const hit = lonCache.get(date)
  if (hit) return hit
  const lons = getDailyLongitudesForDate(date)
  if (lonCache.size >= MAX_CACHE) lonCache.clear()
  lonCache.set(date, lons)
  return lons
}

export function buildLongitudeSeries(from: string, to: string): LongitudeSeries {
  const series: LongitudeSeries = []
  for (let d = from; d <= to; d = addDays(d, 1)) {
    series.push({ date: d, lons: lonsFor(d) })
  }
  return series
}

export function buildMoonEvents(from: string, to: string): MoonEvent[] {
  const events: MoonEvent[] = []
  const firstYear = Number(from.slice(0, 4))
  const lastYear = Number(to.slice(0, 4))
  for (let year = firstYear; year <= lastYear; year++) {
    for (const e of getMoonPhasesForYear(year)) {
      if (e.phase !== 'new' && e.phase !== 'full') continue
      if (e.date < from || e.date > to) continue
      const jde = msToJDE(Date.parse(`${e.date}T${e.time}:00Z`))
      events.push({
        date: e.date,
        phase: e.phase,
        moonLongitude: e.longitude,
        nodeLongitude: getTrueNodeLongitude(jde),
      })
    }
  }
  return events
}

const HOUR_MS = 3_600_000

function hourlyDelta(prev: number, cur: number): number {
  let diff = cur - prev
  if (diff > 180) diff -= 360
  if (diff < -180) diff += 360
  return diff
}

function localDate(ms: number, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(ms))
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? ''
  return `${get('year')}-${get('month')}-${get('day')}`
}

/**
 * The calendar day in `timeZone` on which a planet stations, found to the hour.
 * `keyDate` is the first noon (UTC) the planet is seen moving the new way, so
 * the station lies in the two days before it. Falls back to the day before
 * `keyDate` if no change of direction is found in that span.
 */
export function stationLocalDate(planet: Planet, keyDate: string, timeZone: string): string {
  const key = planet.toLowerCase() as keyof DailyPlanetLongitudes
  const end = Date.parse(`${keyDate}T12:00:00Z`)
  const start = end - 48 * HOUR_MS
  const lonAt = (ms: number) => getDailyLongitudes(msToJDE(ms))[key]
  if (typeof lonAt(start) !== 'number') return addDays(keyDate, -1)

  let prevLon = lonAt(start)
  let prevDelta: number | null = null
  for (let ms = start + HOUR_MS; ms <= end; ms += HOUR_MS) {
    const lon = lonAt(ms)
    const delta = hourlyDelta(prevLon, lon)
    if (prevDelta !== null && delta !== 0 && Math.sign(delta) !== Math.sign(prevDelta)) {
      // Each delta is the speed at the middle of its hour; the station is where it crosses zero.
      const crossed = prevDelta / (prevDelta - delta)
      return localDate(ms - 1.5 * HOUR_MS + crossed * HOUR_MS, timeZone)
    }
    if (delta !== 0) prevDelta = delta
    prevLon = lon
  }
  return addDays(keyDate, -1)
}

