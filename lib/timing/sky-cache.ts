/**
 * Bounded caches for Find a good time.
 * Keys are the inputs that change the result: instant, place, and day.
 * Oldest entries drop once a cache is full. Pure: no database and no Next imports.
 */

import {
  computeNatalChart,
  getClassicalLongitudes,
  getPlanetLongitude,
  msToJDE,
  type ClassicalLongitudes,
} from '@/lib/ephemeris/astronomia-adapter'
import { getVoidOfCourseWindows, type VoidOfCourseWindow } from '@/lib/ephemeris/moon-events'
import type { NatalChart } from '@/types/blueprint'
import { computeTimingHourBands, type TimingHourBand } from './hours'

const LONGITUDE_MAX = 4000
const PLANET_MAX = 2000
const BAND_MAX = 400
const VOID_MAX = 24
const CHART_MAX = 256

function remember<K, V>(cache: Map<K, V>, key: K, max: number, make: () => V): V {
  const hit = cache.get(key)
  if (hit !== undefined) {
    cache.delete(key)
    cache.set(key, hit)
    return hit
  }
  const value = make()
  cache.set(key, value)
  if (cache.size > max) {
    const oldest = cache.keys().next().value
    if (oldest !== undefined) cache.delete(oldest)
  }
  return value
}

const longitudes = new Map<number, ClassicalLongitudes>()
const planets = new Map<string, number>()
const bands = new Map<string, TimingHourBand[]>()
const voids = new Map<string, VoidOfCourseWindow[]>()
const charts = new Map<string, NatalChart>()

export function cachedClassicalLongitudes(ms: number): ClassicalLongitudes {
  return remember(longitudes, ms, LONGITUDE_MAX, () => getClassicalLongitudes(msToJDE(ms)))
}

export function cachedPlanetLongitude(
  planet: 'Mercury' | 'Venus' | 'Mars' | 'Jupiter' | 'Saturn',
  ms: number,
): number {
  return remember(planets, `${planet}|${ms}`, PLANET_MAX, () => getPlanetLongitude(planet, msToJDE(ms)))
}

export function cachedHourBands(input: {
  date: string
  lat: number
  lng: number
  timeZone: string
}): TimingHourBand[] {
  const key = `${input.date}|${input.lat}|${input.lng}|${input.timeZone}`
  return remember(bands, key, BAND_MAX, () => computeTimingHourBands(input))
}

export function cachedVoidWindows(start: Date, end: Date): VoidOfCourseWindow[] {
  const key = `${start.getTime()}|${end.getTime()}`
  return remember(voids, key, VOID_MAX, () => getVoidOfCourseWindows(start, end))
}

export function cachedMomentChart(input: {
  date: string
  time: string
  timezone: string
  lat: number
  lng: number
}): NatalChart {
  const key = `${input.date}|${input.time}|${input.timezone}|${input.lat}|${input.lng}`
  return remember(charts, key, CHART_MAX, () =>
    computeNatalChart({ ...input, timeUnknown: false }),
  )
}

/** Test helper. Production searches leave the caches in place. */
export function clearTimingCaches(): void {
  longitudes.clear()
  planets.clear()
  bands.clear()
  voids.clear()
  charts.clear()
}

export function timingCacheSizes(): Record<string, number> {
  return {
    longitudes: longitudes.size,
    planets: planets.size,
    bands: bands.size,
    voids: voids.size,
    charts: charts.size,
  }
}
