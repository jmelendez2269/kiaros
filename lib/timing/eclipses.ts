/**
 * Eclipses near a local calendar day, for Find a good time.
 * Uses the Blueprint eclipse list (Meeus, via lib/blueprint/year-anchors.ts).
 * The local date is taken in the member's time zone, and the year on either
 * side is loaded so an eclipse just across New Year is not missed.
 */

import { eclipsesInYear, type YearEclipse } from '@/lib/blueprint/year-anchors'

export interface NearbyEclipse extends YearEclipse {
  /** Calendar date of the eclipse instant in the member's time zone. */
  localDate: string
}

function localDateOf(at: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(at)
}

function dayNumber(date: string): number {
  return Math.round(Date.parse(`${date}T00:00:00Z`) / 86_400_000)
}

function eclipseInstant(eclipse: YearEclipse): Date {
  return new Date(`${eclipse.date}T${eclipse.timeUtc}:00Z`)
}

/** Eclipses whose local date is the given day, or the day before or after. */
export function eclipsesNearLocalDate(date: string, timeZone: string): NearbyEclipse[] {
  const year = Number(date.slice(0, 4))
  const found: NearbyEclipse[] = []
  for (const y of [year - 1, year, year + 1]) {
    for (const eclipse of eclipsesInYear(y)) {
      const localDate = localDateOf(eclipseInstant(eclipse), timeZone)
      if (Math.abs(dayNumber(date) - dayNumber(localDate)) <= 1) {
        found.push({ ...eclipse, localDate })
      }
    }
  }
  return found.sort((a, b) => a.localDate.localeCompare(b.localDate))
}

export function eclipseCautionText(eclipse: NearbyEclipse): string {
  const kind = `${eclipse.type} ${eclipse.kind} eclipse`
  if (eclipse.faint) {
    return `A faint penumbral eclipse falls on ${eclipse.localDate}. Some astrologers still hold beginnings and commitments back for a day on either side of an eclipse.`
  }
  const article = /^[aeiou]/i.test(eclipse.type) ? 'An' : 'A'
  return `${article} ${kind} falls on ${eclipse.localDate}. Astrologers often hold beginnings and commitments back for a day on either side of an eclipse.`
}
