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

/** The sky event a moment is about, if it names one we know. */
export function momentEvent(cycleId: string | null, events: ForecastSkyEvent[]): ForecastSkyEvent | null {
  return cycleId ? events.find((e) => e.id === cycleId) ?? null : null
}

/**
 * Where a moment's sky event falls in the member's own chart. A sign-by-sign
 * video reads every event for that sign, so when it isn't the member's rising
 * sign, say so first: the houses they hear in the video won't be theirs.
 */
export function momentChartNote(
  cycleId: string | null,
  events: ForecastSkyEvent[],
  chart: NatalChart | null,
  forSign: string | null = null,
): string | null {
  const event = momentEvent(cycleId, events)
  const note = event ? chartNoteFor(event, chart) : null
  if (!note) return null
  const readForAnother = forSign && chart && !chart.birthTimeUnknown && chart.rising !== forSign
  return readForAnother ? `They read this for ${forSign}. ${note}` : note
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
