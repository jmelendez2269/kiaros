/**
 * Solar returns: the instant the Sun comes back to its natal longitude.
 * Reuses findSolarReturnExactUtc from the Year Ahead calculation.
 *
 * Tradition: annual revolutions, read with the birthday year. Without a birth
 * time the natal Sun is taken at noon UTC, so the calendar day can shift.
 */

import { findSolarReturnExactUtc } from '@/lib/artifacts/year-ahead/calculation'
import { isoFromUtc, yearOf } from './dates'

export interface SolarReturnMark {
  year: number
  exactUtc: string
  date: string
}

export function solarReturnsBetween(
  natalSunLongitude: number,
  birthDate: string,
  fromYear: number,
  toYear: number,
): SolarReturnMark[] {
  const birthYear = yearOf(birthDate)
  const start = Math.max(fromYear, birthYear)
  const end = Math.max(start, toYear)
  const marks: SolarReturnMark[] = []
  for (let year = start; year <= end; year += 1) {
    const exact = findSolarReturnExactUtc(natalSunLongitude, birthDate, year)
    marks.push({
      year,
      exactUtc: exact.toISOString(),
      date: isoFromUtc(exact),
    })
  }
  return marks
}
