/**
 * Presenting followed-forecast moments: when they are, and where they fall in
 * the member's chart. Pure, shared by the forecast page and Today.
 */

import { dateRange, shortDate } from '@/lib/sky-cycles/detect'
import type { NatalChart } from '@/types/blueprint'
import { chartNoteFor, signMatch, type ForecastSkyEvent } from './sky-events'

export function momentWhen(periodStart: string, periodEnd: string): string {
  return periodStart === periodEnd ? shortDate(periodStart) : dateRange(periodStart, periodEnd)
}

/** The chart line for a moment, from the sky event it points at (none for months or the member's own). */
export function momentChartNote(cycleId: string | null, events: ForecastSkyEvent[], chart: NatalChart | null): string | null {
  if (!cycleId) return null
  const event = events.find((e) => e.id === cycleId)
  return event ? chartNoteFor(event, chart) : null
}

/** A gentle line when a video is made for one sign. */
export function signLineFor(forSign: string | null, chart: NatalChart | null): string | null {
  const match = signMatch(forSign, chart)
  if (!forSign || !chart || !match) return null
  const rising = chart.birthTimeUnknown ? null : chart.rising
  if (match === 'rising') return `Made for ${forSign}, your rising sign.`
  if (match === 'sun') {
    return rising
      ? `Made for ${forSign}, your Sun sign. Many astrologers suggest the video for your rising sign too (yours is ${rising}).`
      : `Made for ${forSign}, your Sun sign.`
  }
  return rising
    ? `Made for ${forSign}. Your rising sign is ${rising} and your Sun is in ${chart.sun.sign}, if you'd like to look for those videos too.`
    : `Made for ${forSign}. Your Sun is in ${chart.sun.sign}, if you'd like to look for that video too.`
}
