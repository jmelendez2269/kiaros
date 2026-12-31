/**
 * Major transits: Jupiter through Pluto in conjunction, square, or opposition
 * to natal Sun, Moon, and (when known) the Ascendant. Coarse sampling for a
 * lifetime; daily sampling only for a short visible window.
 */

import {
  getSlowPlanetLongitudeForDate,
  lonToSign,
  normalizeDeg,
} from '@/lib/ephemeris/astronomia-adapter'
import type { NatalChart, Planet, ZodiacSign } from '@/types/blueprint'
import { addUtcDays, daysBetween } from './dates'

export interface MajorTransit {
  planet: Planet
  natal: 'Sun' | 'Moon' | 'Ascendant'
  aspect: 'conjunction' | 'square' | 'opposition'
  orb: number
  date: string
  sign: ZodiacSign
}

export interface TransitWindow {
  planet: Planet
  natal: 'Sun' | 'Moon' | 'Ascendant'
  aspect: 'conjunction' | 'square' | 'opposition'
  start: string
  end: string
  peakDate: string
  peakOrb: number
}

const SLOW: Array<'Jupiter' | 'Saturn' | 'Uranus' | 'Neptune' | 'Pluto'> = [
  'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto',
]

const ASPECTS: Array<{ aspect: MajorTransit['aspect']; angle: number }> = [
  { aspect: 'conjunction', angle: 0 },
  { aspect: 'square', angle: 90 },
  { aspect: 'opposition', angle: 180 },
]

function sep(a: number, b: number): number {
  const d = Math.abs(normalizeDeg(a - b))
  return d > 180 ? 360 - d : d
}

function natalPoints(chart: NatalChart): Array<{ natal: MajorTransit['natal']; lon: number }> {
  const points: Array<{ natal: MajorTransit['natal']; lon: number }> = [
    { natal: 'Sun', lon: chart.sun.longitude },
    { natal: 'Moon', lon: chart.moon.longitude },
  ]
  if (!chart.birthTimeUnknown && chart.ascendantLongitude != null) {
    points.push({ natal: 'Ascendant', lon: chart.ascendantLongitude })
  }
  return points
}

function hitsOnDate(date: string, chart: NatalChart, orbLimit: number): MajorTransit[] {
  const hits: MajorTransit[] = []
  const points = natalPoints(chart)
  for (const planet of SLOW) {
    const lon = getSlowPlanetLongitudeForDate(planet, date)
    for (const point of points) {
      const distance = sep(lon, point.lon)
      for (const { aspect, angle } of ASPECTS) {
        const orb = Math.abs(distance - angle)
        if (orb <= orbLimit) {
          hits.push({
            planet,
            natal: point.natal,
            aspect,
            orb,
            date,
            sign: lonToSign(lon),
          })
        }
      }
    }
  }
  return hits
}

export function majorTransitsOnDate(date: string, chart: NatalChart): MajorTransit[] {
  return hitsOnDate(date, chart, 3).sort((a, b) => a.orb - b.orb)
}

function keyOf(hit: Pick<MajorTransit, 'planet' | 'natal' | 'aspect'>): string {
  return `${hit.planet}|${hit.natal}|${hit.aspect}`
}

/** Merge sampled hits into windows. `stepDays` is the sample spacing. */
export function transitWindows(
  chart: NatalChart,
  from: string,
  to: string,
  stepDays: number,
  orbLimit = 3,
): TransitWindow[] {
  const open = new Map<string, TransitWindow>()
  const done: TransitWindow[] = []
  let cursor = from
  const closeMissing = (seen: Set<string>, date: string) => {
    for (const [key, window] of open) {
      if (!seen.has(key)) {
        window.end = date
        done.push(window)
        open.delete(key)
      }
    }
  }

  while (cursor <= to) {
    const hits = hitsOnDate(cursor, chart, orbLimit)
    const seen = new Set<string>()
    for (const hit of hits) {
      const key = keyOf(hit)
      seen.add(key)
      const existing = open.get(key)
      if (!existing) {
        open.set(key, {
          planet: hit.planet,
          natal: hit.natal,
          aspect: hit.aspect,
          start: cursor,
          end: cursor,
          peakDate: cursor,
          peakOrb: hit.orb,
        })
      } else {
        existing.end = cursor
        if (hit.orb < existing.peakOrb) {
          existing.peakOrb = hit.orb
          existing.peakDate = cursor
        }
      }
    }
    closeMissing(seen, cursor)
    const next = addUtcDays(cursor, stepDays)
    if (next <= cursor) break
    cursor = next > to && cursor < to ? to : next
  }
  for (const window of open.values()) {
    window.end = to
    done.push(window)
  }
  return done.sort((a, b) => a.start.localeCompare(b.start) || a.planet.localeCompare(b.planet))
}

export function coarseTransitWindows(chart: NatalChart, from: string, to: string): TransitWindow[] {
  const span = daysBetween(from, to)
  const step = span > 365 * 40 ? 45 : 30
  return transitWindows(chart, from, to, step, 3)
}

export function detailTransitWindows(chart: NatalChart, from: string, to: string): TransitWindow[] {
  const span = daysBetween(from, to)
  if (span > 400) return coarseTransitWindows(chart, from, to)
  return transitWindows(chart, from, to, span > 90 ? 3 : 1, 3)
}
