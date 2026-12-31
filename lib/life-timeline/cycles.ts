/**
 * Long cycles for a whole life: zodiacal releasing, secondary progressions,
 * and solar returns. Hidden techniques that need a birth time stay hidden
 * when the time is unknown, with a plain reason.
 */

import type { NatalChart } from '@/types/blueprint'
import { addUtcDays, yearOf } from './dates'
import { computeNatalLots, type NatalLots } from './lots'
import { birthUtc, progressedMoonSpans, progressedSnapshot, type BirthInstantInput, type ProgressedMoonSpan, type ProgressedSnapshot } from './progressions'
import { solarReturnsBetween, type SolarReturnMark } from './solar-returns'
import { computeZodiacalReleasing, periodAt, type ZodiacalReleasing, type ZrPeriod } from './zodiacal-releasing'

export interface HiddenTechnique {
  id: 'zodiacal-releasing' | 'progressions'
  reason: string
}

export interface LongCycles {
  birthTimeKnown: boolean
  hidden: HiddenTechnique[]
  lots: NatalLots | null
  releasing: ZodiacalReleasing | null
  solarReturns: SolarReturnMark[]
  progressedMoon: ProgressedMoonSpan[]
  solarReturnNote: string | null
}

export interface CycleBirth {
  date: string
  time: string | null
  timeUnknown: boolean
  timezone: string | null
}

export function birthTimeKnown(birth: CycleBirth): boolean {
  return !birth.timeUnknown && !!birth.time && !!birth.timezone
}

export function computeLongCycles(opts: {
  chart: NatalChart
  birth: CycleBirth
  from: string
  to: string
}): LongCycles {
  const known = birthTimeKnown(opts.birth)
  const hidden: HiddenTechnique[] = []
  const lots = known ? computeNatalLots(opts.chart) : null
  if (!known) {
    hidden.push({
      id: 'zodiacal-releasing',
      reason: 'Zodiacal releasing starts from the Lot of Spirit, and that lot needs the Ascendant. The Ascendant needs a birth time.',
    })
    hidden.push({
      id: 'progressions',
      reason: 'Secondary progressions count a day for a year from the birth moment. Without a birth time the progressed Moon can sit months away from its true place.',
    })
  }

  const releasing = lots
    ? computeZodiacalReleasing({ birthDate: opts.birth.date, lots, until: opts.to })
    : null

  const fromYear = yearOf(opts.from)
  const toYear = yearOf(opts.to)
  const solarReturns = solarReturnsBetween(opts.chart.sun.longitude, opts.birth.date, fromYear, toYear)

  let progressedMoon: ProgressedMoonSpan[] = []
  if (known && opts.birth.time && opts.birth.timezone) {
    const instant = birthUtc({
      date: opts.birth.date,
      time: opts.birth.time,
      timezone: opts.birth.timezone,
    })
    progressedMoon = progressedMoonSpans(instant, opts.from, opts.to)
  }

  return {
    birthTimeKnown: known,
    hidden,
    lots,
    releasing,
    solarReturns,
    progressedMoon,
    solarReturnNote: known
      ? null
      : 'Solar return dates use the Sun at noon on the birth date, because the birth time is unknown. The calendar day can shift.',
  }
}

export function progressedAt(
  birth: BirthInstantInput,
  date: string,
): ProgressedSnapshot {
  return progressedSnapshot(birthUtc(birth), new Date(`${date}T12:00:00.000Z`), date)
}

export function releasingAt(releasing: ZodiacalReleasing | null, date: string): {
  level1: ZrPeriod | null
  level2: ZrPeriod | null
} {
  if (!releasing) return { level1: null, level2: null }
  return {
    level1: periodAt(releasing.level1, date),
    level2: periodAt(releasing.level2, date),
  }
}

export function lifeHorizon(birthDate: string, today: string, extraYears = 30): { from: string; to: string } {
  const endYear = yearOf(today) + extraYears
  return { from: birthDate, to: `${endYear}-12-31` }
}

export function defaultVisibleRange(today: string, birthDate: string, horizon: string): { from: string; to: string } {
  const from = addUtcDays(today, -180)
  const to = addUtcDays(today, 180)
  return {
    from: from < birthDate ? birthDate : from,
    to: to > horizon ? horizon : to,
  }
}
