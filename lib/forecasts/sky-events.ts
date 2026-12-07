/**
 * The sky events a followed forecast can point at, and what each means in
 * the member's own chart. Built from our own sky tables (lib/sky-cycles), so
 * every title, date and house here is ours: nothing is taken from the video.
 *
 * Pure functions; the server wrapper that loads the cycles is in load.ts.
 * Run tests: npx tsx --test lib/forecasts/__tests__/sky-events.test.ts
 */

import { eclipsesOf, ordinal, wholeSignHouse } from '@/lib/look-ahead/sky'
import { HOUSE_AREAS } from '@/lib/sky-cycles/copy'
import type { SkyCycle } from '@/lib/sky-cycles/types'
import type { NatalChart, ZodiacSign } from '@/types/blueprint'

export interface ForecastSkyEvent {
  id: string
  kind: SkyCycle['kind']
  title: string
  subtitle: string
  startDate: string
  endDate: string
  /** Signs the event happens in, for placing it in the member's houses. */
  signs: ZodiacSign[]
  /** Personal transits are already about the member's own chart. */
  personal: boolean
}

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

export function monthLabel(month: number, year: number): string {
  return `${MONTHS[month - 1] ?? 'Month'} ${year}`
}

export function monthRange(month: number, year: number): { start: string; end: string } {
  const mm = String(month).padStart(2, '0')
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate()
  return { start: `${year}-${mm}-01`, end: `${year}-${mm}-${String(last).padStart(2, '0')}` }
}

function toEvent(cycle: SkyCycle): ForecastSkyEvent {
  const signs =
    cycle.kind === 'eclipse'
      ? Array.from(new Set(eclipsesOf(cycle).map((e) => e.sign)))
      : cycle.sign
        ? [cycle.sign]
        : []
  return {
    id: cycle.id,
    kind: cycle.kind,
    title: cycle.title,
    subtitle: cycle.subtitle,
    startDate: cycle.startDate,
    endDate: cycle.endDate,
    signs,
    personal: cycle.kind === 'personal_transit',
  }
}

/** Every event that touches the year, shared ones first, in date order. */
export function skyEventsForYear(
  collective: SkyCycle[],
  personal: SkyCycle[],
  year: number,
): ForecastSkyEvent[] {
  const inYear = (c: SkyCycle) => c.startDate <= `${year}-12-31` && c.endDate >= `${year}-01-01`
  const byDate = (a: ForecastSkyEvent, b: ForecastSkyEvent) => a.startDate.localeCompare(b.startDate)
  const seen = new Set<string>()
  const events: ForecastSkyEvent[] = []
  for (const cycle of [...collective.filter(inYear), ...personal.filter((c) => c.kind === 'personal_transit' && inYear(c))]) {
    if (seen.has(cycle.id)) continue
    seen.add(cycle.id)
    events.push(toEvent(cycle))
  }
  return [...events.filter((e) => !e.personal).sort(byDate), ...events.filter((e) => e.personal).sort(byDate)]
}

/**
 * One line on where an event falls in the member's chart, or null when there
 * is nothing to place (a personal transit says it in its own title).
 */
export function chartNoteFor(event: Pick<ForecastSkyEvent, 'signs' | 'personal'>, chart: NatalChart | null): string | null {
  if (event.personal || event.signs.length === 0) return null
  if (!chart || chart.birthTimeUnknown) {
    return 'Add your birth time to see which part of your chart this lights.'
  }
  const houses = event.signs
    .map((sign) => wholeSignHouse(sign, chart))
    .filter((house): house is number => house !== null)
  if (houses.length === 0) return null
  const parts = Array.from(new Set(houses)).map((house) => `your ${ordinal(house)} house (${HOUSE_AREAS[house]})`)
  return `For you, this falls in ${parts.join(' and ')}.`
}

/** The sign a member's chart answers to for a sign-by-sign video. */
export function signMatch(
  forSign: string | null,
  chart: NatalChart | null,
): 'rising' | 'sun' | 'other' | null {
  if (!forSign || !chart) return null
  if (!chart.birthTimeUnknown && chart.rising === forSign) return 'rising'
  if (chart.sun.sign === forSign) return 'sun'
  return 'other'
}
