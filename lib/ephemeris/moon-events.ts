/**
 * moon-events.ts
 *
 * Exact-time Moon events from the ephemeris, for the almanac layer:
 *   - findMoonLongitudeCrossings: instants the Moon reaches an ecliptic longitude
 *   - getMoonIngresses: instants the Moon enters each sign
 *   - getVoidOfCourseWindows: void-of-course Moon (modern definition)
 *   - getLunarReturns: instants the Moon returns to a natal longitude
 *
 * Void of course, modern definition (decisions 1 and 2 in
 * docs/planning/sky-timing-almanac-plan.md): the Moon is void from its last exact
 * Ptolemaic aspect (☌ ✶ □ △ ☍) to the Sun, Mercury, Venus, Mars, Jupiter or Saturn
 * until it enters the next sign. Outer planets are excluded by default.
 *
 * Accuracy: the Moon is computed exactly at every step; the slower planets are
 * sampled every 6 hours and interpolated linearly, then crossings are bisected to
 * under a minute. Times match a 5-minute brute-force scan to within a few minutes.
 * Like the rest of the adapter, instants are treated as UT (ΔT ignored, ~1 min).
 */

import {
  getDailyLongitudes,
  getMoonLongitude,
  lonToSign,
  msToJDE,
  normalizeDeg,
  type DailyPlanetLongitudes,
} from './astronomia-adapter.ts'
import type { ZodiacSign } from '../../types/blueprint.ts'

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

export type AspectPlanet = Exclude<keyof DailyPlanetLongitudes, 'moon'>
export type PtolemaicAspect = 'conjunction' | 'sextile' | 'square' | 'trine' | 'opposition'

const ASPECT_ANGLES: Array<[PtolemaicAspect, number]> = [
  ['conjunction', 0],
  ['sextile', 60],
  ['square', 90],
  ['trine', 120],
  ['opposition', 180],
]

const CLASSICAL_PLANETS: AspectPlanet[] = ['sun', 'mercury', 'venus', 'mars', 'jupiter', 'saturn']
const OUTER_PLANETS: AspectPlanet[] = ['uranus', 'neptune', 'pluto']

const moonAt = (ms: number) => getMoonLongitude(msToJDE(ms))

/** Signed difference a − b folded into (−180, 180]. */
function signedDiff(a: number, b: number): number {
  let d = normalizeDeg(a - b)
  if (d > 180) d -= 360
  return d
}

/** Bisect a sign change of f on [lo, hi] (f(lo) < 0 ≤ f(hi)) down to `tolMs`. */
function bisect(f: (ms: number) => number, lo: number, hi: number, tolMs = 20_000): number {
  let flo = f(lo)
  while (hi - lo > tolMs) {
    const mid = (lo + hi) / 2
    const fm = f(mid)
    if ((fm < 0) === (flo < 0)) {
      lo = mid
      flo = fm
    } else {
      hi = mid
    }
  }
  return (lo + hi) / 2
}

/**
 * Instants in [startMs, endMs) at which the Moon's longitude reaches `targetDeg`.
 * The Moon never retrogrades, so each crossing is a single upward zero of
 * moon − target; the jump at the opposite point (+180 → −180) is ignored.
 */
export function findMoonLongitudeCrossings(targetDeg: number, startMs: number, endMs: number): number[] {
  const STEP = 2 * HOUR // ~1.1° of Moon motion
  const f = (ms: number) => signedDiff(moonAt(ms), targetDeg)
  const out: number[] = []
  let prevT = startMs
  let prevF = f(prevT)
  for (let t = startMs + STEP; t < endMs + STEP; t += STEP) {
    const tt = Math.min(t, endMs)
    const ft = f(tt)
    if (prevF < 0 && ft >= 0 && ft - prevF < 90) {
      const at = bisect(f, prevT, tt)
      if (at >= startMs && at < endMs) out.push(at)
    }
    prevT = tt
    prevF = ft
    if (tt === endMs) break
  }
  return out
}

export interface MoonIngress {
  at: Date
  sign: ZodiacSign
}

/** Instants in [start, end) at which the Moon enters a new sign, in time order. */
export function getMoonIngresses(start: Date, end: Date): MoonIngress[] {
  const s = start.getTime()
  const e = end.getTime()
  const all: number[] = []
  for (let k = 0; k < 12; k++) all.push(...findMoonLongitudeCrossings(k * 30, s, e))
  return all
    .sort((a, b) => a - b)
    .map((ms) => ({ at: new Date(ms), sign: lonToSign(normalizeDeg(moonAt(ms + MINUTE))) }))
}

// ─── Planet sampling for aspect search ────────────────────────────────────

interface PlanetTrack {
  start: number
  step: number
  values: Record<AspectPlanet, number[]> // unwrapped longitudes
}

function buildPlanetTrack(startMs: number, endMs: number, planets: AspectPlanet[]): PlanetTrack {
  const step = 6 * HOUR
  const values = {} as Record<AspectPlanet, number[]>
  for (const p of planets) values[p] = []
  for (let t = startMs; t <= endMs + step; t += step) {
    const lons = getDailyLongitudes(msToJDE(t))
    for (const p of planets) {
      const arr = values[p]
      let v = lons[p]
      if (arr.length) {
        const prev = arr[arr.length - 1]
        while (v - prev > 180) v -= 360
        while (v - prev < -180) v += 360
      }
      arr.push(v)
    }
  }
  return { start: startMs, step, values }
}

function planetAt(track: PlanetTrack, p: AspectPlanet, ms: number): number {
  const x = (ms - track.start) / track.step
  const i = Math.max(0, Math.min(track.values[p].length - 2, Math.floor(x)))
  const f = x - i
  const arr = track.values[p]
  return normalizeDeg(arr[i] * (1 - f) + arr[i + 1] * f)
}

export interface ExactAspect {
  at: Date
  planet: AspectPlanet
  aspect: PtolemaicAspect
}

/** Exact Moon aspects to `planets` in [startMs, endMs). */
function findMoonAspects(track: PlanetTrack, planets: AspectPlanet[], startMs: number, endMs: number): ExactAspect[] {
  const STEP = HOUR // relative motion ≤ ~0.6°/h
  const out: ExactAspect[] = []
  for (const p of planets) {
    for (const [aspect, angle] of ASPECT_ANGLES) {
      const targets = angle === 0 || angle === 180 ? [angle] : [angle, 360 - angle]
      for (const a of targets) {
        const f = (ms: number) => signedDiff(moonAt(ms) - planetAt(track, p, ms), a)
        let prevT = startMs
        let prevF = f(prevT)
        for (let t = startMs + STEP; ; t += STEP) {
          const tt = Math.min(t, endMs)
          const ft = f(tt)
          if (prevF < 0 && ft >= 0 && ft - prevF < 30) {
            out.push({ at: new Date(bisect(f, prevT, tt)), planet: p, aspect })
          }
          prevT = tt
          prevF = ft
          if (tt >= endMs) break
        }
      }
    }
  }
  return out.sort((x, y) => x.at.getTime() - y.at.getTime())
}

// ─── Void of course ───────────────────────────────────────────────────────

export interface VoidOfCourseOptions {
  /** Only 'modern' is implemented; Lilly's definition is a later advanced option. */
  definition?: 'modern'
  /** Count Uranus, Neptune and Pluto aspects (decision 2: off). */
  includeOuterPlanets?: boolean
}

export interface VoidOfCourseWindow {
  /** When the Moon went void (its last exact aspect in the sign). */
  start: Date
  /** When the Moon enters the next sign. */
  end: Date
  /** The aspect that ended the Moon's business in the sign; null if it made none. */
  lastAspect: ExactAspect | null
  /** The sign the Moon enters at `end`. */
  nextSign: ZodiacSign
}

/**
 * Void-of-course windows that overlap [start, end), unclipped, in time order.
 * A window that began before `start` is included whole, so callers can say
 * "void since …".
 */
export function getVoidOfCourseWindows(start: Date, end: Date, opts: VoidOfCourseOptions = {}): VoidOfCourseWindow[] {
  const planets = opts.includeOuterPlanets ? [...CLASSICAL_PLANETS, ...OUTER_PLANETS] : CLASSICAL_PLANETS
  const s = start.getTime()
  const e = end.getTime()
  // Look back far enough to find the ingress that opens the first sign stay,
  // and forward to the ingress that closes the last one (a stay is ≤ ~2.8 days).
  const from = s - 3 * DAY
  const to = e + 3 * DAY
  const ingresses = getMoonIngresses(new Date(from), new Date(to))
  if (ingresses.length < 2) return []
  const track = buildPlanetTrack(from, to, planets)
  const out: VoidOfCourseWindow[] = []
  for (let i = 0; i + 1 < ingresses.length; i++) {
    const stayStart = ingresses[i].at.getTime()
    const stayEnd = ingresses[i + 1].at.getTime()
    if (stayEnd <= s || stayStart >= e) continue
    const aspects = findMoonAspects(track, planets, stayStart, stayEnd)
    const last = aspects.length ? aspects[aspects.length - 1] : null
    const voidStart = last ? last.at : new Date(stayStart)
    if (stayEnd <= s || voidStart.getTime() >= e) continue
    out.push({ start: voidStart, end: new Date(stayEnd), lastAspect: last, nextSign: ingresses[i + 1].sign })
  }
  return out
}

// ─── Lunar return ─────────────────────────────────────────────────────────

/** Instants in [start, end) at which the Moon returns to `natalMoonLon` (~every 27.3 days). */
export function getLunarReturns(natalMoonLon: number, start: Date, end: Date): Date[] {
  return findMoonLongitudeCrossings(normalizeDeg(natalMoonLon), start.getTime(), end.getTime()).map((ms) => new Date(ms))
}
