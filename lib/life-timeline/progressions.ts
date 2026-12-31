/**
 * Secondary progressions: a day for a year, after the modern revival of
 * Ptolemy's day-for-a-year measure (used by Kepler and later by Alan Leo).
 *
 * Age in tropical years (365.2422 days) is added as days to the birth instant.
 * The progressed Moon is the Moon at that progressed instant. The progressed
 * lunation phase is the elongation of progressed Moon from progressed Sun,
 * named with the same eight phases the rest of Kairos uses.
 *
 * Needs a birth time: the Moon moves about half a degree an hour, and a
 * day of progression is a year of life.
 */

import {
  birthLocalToUTC,
  getLunarPhaseLabel,
  getMoonLongitude,
  getSunLongitude,
  lonToDegreeInSign,
  lonToSign,
  msToJDE,
  normalizeDeg,
} from '@/lib/ephemeris/astronomia-adapter'
import { addUtcDays, isoFromUtc } from './dates'
import type { LunarPhase, ZodiacSign } from '@/types/blueprint'

export const TROPICAL_YEAR_DAYS = 365.2422

export interface BirthInstantInput {
  date: string
  time: string
  timezone: string
}

export interface ProgressedSnapshot {
  date: string
  ageYears: number
  progressedUtc: string
  moonLongitude: number
  moonSign: ZodiacSign
  moonDegree: number
  sunLongitude: number
  sunSign: ZodiacSign
  lunationPhase: LunarPhase
  lunationElongation: number
}

export interface ProgressedMoonSpan {
  sign: ZodiacSign
  start: string
  end: string
  lunationPhase: LunarPhase
}

export function birthUtc(input: BirthInstantInput): Date {
  return birthLocalToUTC(input.date, input.time, input.timezone)
}

export function progressedInstant(birth: Date, at: Date): Date {
  const ageYears = (at.getTime() - birth.getTime()) / (TROPICAL_YEAR_DAYS * 86_400_000)
  return new Date(birth.getTime() + ageYears * 86_400_000)
}

export function progressedSnapshot(birth: Date, at: Date, dateIso: string): ProgressedSnapshot {
  const progressed = progressedInstant(birth, at)
  const jde = msToJDE(progressed.getTime())
  const moonLongitude = getMoonLongitude(jde)
  const sunLongitude = getSunLongitude(jde)
  const lunationElongation = normalizeDeg(moonLongitude - sunLongitude)
  const ageYears = (at.getTime() - birth.getTime()) / (TROPICAL_YEAR_DAYS * 86_400_000)
  return {
    date: dateIso,
    ageYears,
    progressedUtc: progressed.toISOString(),
    moonLongitude,
    moonSign: lonToSign(moonLongitude),
    moonDegree: lonToDegreeInSign(moonLongitude),
    sunLongitude,
    sunSign: lonToSign(sunLongitude),
    lunationPhase: getLunarPhaseLabel(sunLongitude, moonLongitude),
    lunationElongation,
  }
}

/** Coarse progressed Moon sign spans, sampled every `stepDays` of life. */
export function progressedMoonSpans(
  birth: Date,
  from: string,
  to: string,
  stepDays = 20,
): ProgressedMoonSpan[] {
  const spans: ProgressedMoonSpan[] = []
  let cursor = from
  let current: ProgressedMoonSpan | null = null
  while (cursor <= to) {
    const snap = progressedSnapshot(birth, new Date(`${cursor}T12:00:00.000Z`), cursor)
    if (!current || current.sign !== snap.moonSign || current.lunationPhase !== snap.lunationPhase) {
      if (current) {
        current.end = cursor
        spans.push(current)
      }
      current = { sign: snap.moonSign, start: cursor, end: cursor, lunationPhase: snap.lunationPhase }
    } else {
      current.end = cursor
    }
    const next = addUtcDays(cursor, stepDays)
    if (next <= cursor) break
    cursor = next > to && cursor < to ? to : next
  }
  if (current) {
    current.end = addUtcDays(to, 1)
    spans.push(current)
  }
  return spans
}

export function formatDegree(degree: number): string {
  const d = Math.floor(degree)
  const m = Math.round((degree - d) * 60)
  if (m === 60) return `${d + 1}°00′`
  return `${d}°${String(m).padStart(2, '0')}′`
}

export function snapshotDate(at: Date): string {
  return isoFromUtc(at)
}
