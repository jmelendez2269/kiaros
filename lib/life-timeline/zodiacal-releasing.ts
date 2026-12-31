/**
 * Zodiacal releasing from the Lot of Spirit, after Vettius Valens (Anthology IV).
 *
 * Period lengths follow the lesser years of each sign's domicile lord:
 * Sun 19, Moon 25, Mercury 20, Venus 8, Mars 15, Jupiter 12, Saturn 30,
 * with Capricorn taking 27 in releasing (Project Hindsight; Brennan).
 * A releasing year is 360 days; a releasing month is 30 days.
 *
 * Level 1 walks sign by sign from Spirit. Level 2 subdivides each level 1
 * period, starting in the same sign. After 211 releasing months the bond
 * is loosed: the next level 2 period jumps to the sign opposite the level 1
 * sign (Schmidt; Brennan). Peak periods are the angular places from Fortune
 * (1st, 4th, 7th, 10th). The 10th from Fortune is the strongest peak.
 *
 * When Fortune and Spirit share a sign, Valens starts Spirit releasing from
 * the next sign (Black, Project Hindsight, on John Kerry).
 *
 * Software calculates the periods. Interpretation stays with the tradition.
 */

import { addUtcDays, daysBetween } from './dates'
import { placeFrom, signFromIndex, signIndex, type NatalLots } from './lots'
import type { ZodiacSign } from '@/types/blueprint'

export const ZR_YEAR_DAYS = 360
export const ZR_MONTH_DAYS = 30
/** Twelve level 2 periods add to 211 months of 30 days. */
export const ZR_CIRCUIT_MONTHS = 211

export const ZR_SIGN_YEARS: Record<ZodiacSign, number> = {
  Aries: 15,
  Taurus: 8,
  Gemini: 20,
  Cancer: 25,
  Leo: 19,
  Virgo: 20,
  Libra: 8,
  Scorpio: 15,
  Sagittarius: 12,
  Capricorn: 27,
  Aquarius: 30,
  Pisces: 12,
}

export type PeakKind = 'first' | 'fourth' | 'seventh' | 'tenth'

export interface ZrPeriod {
  level: 1 | 2
  sign: ZodiacSign
  start: string
  end: string
  days: number
  peak: PeakKind | null
  loosingOfBond: boolean
  parentSign?: ZodiacSign
}

export interface ZodiacalReleasing {
  spiritSign: ZodiacSign
  fortuneSign: ZodiacSign
  startSign: ZodiacSign
  startedFromNextSign: boolean
  level1: ZrPeriod[]
  level2: ZrPeriod[]
}

const PEAK_PLACE: Record<number, PeakKind> = {
  1: 'first',
  4: 'fourth',
  7: 'seventh',
  10: 'tenth',
}

export function peakFromFortune(fortuneSign: ZodiacSign, sign: ZodiacSign): PeakKind | null {
  return PEAK_PLACE[placeFrom(fortuneSign, sign)] ?? null
}

export function releasingStartSign(lots: NatalLots): { startSign: ZodiacSign; startedFromNextSign: boolean } {
  if (lots.spirit.sign === lots.fortune.sign) {
    return { startSign: signFromIndex(signIndex(lots.spirit.sign) + 1), startedFromNextSign: true }
  }
  return { startSign: lots.spirit.sign, startedFromNextSign: false }
}

function periodEnd(start: string, days: number): string {
  return addUtcDays(start, days)
}

function buildLevel2(
  parent: ZrPeriod,
  fortuneSign: ZodiacSign,
): ZrPeriod[] {
  const out: ZrPeriod[] = []
  let cursor = parent.start
  let signIdx = signIndex(parent.sign)
  let monthsUsed = 0
  let loosed = false
  let nextIsLoosing = false
  const parentDays = parent.days

  while (daysBetween(parent.start, cursor) < parentDays) {
    const sign = signFromIndex(signIdx)
    const months = ZR_SIGN_YEARS[sign]
    const remaining = parentDays - daysBetween(parent.start, cursor)
    const days = Math.min(months * ZR_MONTH_DAYS, remaining)
    if (days <= 0) break
    const start = cursor
    const end = periodEnd(start, days)
    out.push({
      level: 2,
      sign,
      start,
      end,
      days,
      peak: peakFromFortune(fortuneSign, sign),
      loosingOfBond: nextIsLoosing,
      parentSign: parent.sign,
    })
    nextIsLoosing = false
    cursor = end
    monthsUsed += months
    if (!loosed && monthsUsed >= ZR_CIRCUIT_MONTHS) {
      loosed = true
      nextIsLoosing = true
      signIdx = signIndex(parent.sign) + 6
    } else {
      signIdx += 1
    }
  }
  return out
}

/**
 * Level 1 and 2 periods from birth through `until` (inclusive of periods that start before until).
 * Caps at 12 level 1 circuits so a far horizon cannot run unbounded.
 */
export function computeZodiacalReleasing(opts: {
  birthDate: string
  lots: NatalLots
  until: string
}): ZodiacalReleasing {
  const { startSign, startedFromNextSign } = releasingStartSign(opts.lots)
  const fortuneSign = opts.lots.fortune.sign
  const spiritSign = opts.lots.spirit.sign
  const level1: ZrPeriod[] = []
  const level2: ZrPeriod[] = []

  let cursor = opts.birthDate
  let signIdx = signIndex(startSign)
  for (let i = 0; i < 24 && cursor <= opts.until; i += 1) {
    const sign = signFromIndex(signIdx)
    const days = ZR_SIGN_YEARS[sign] * ZR_YEAR_DAYS
    const start = cursor
    const end = periodEnd(start, days)
    const period: ZrPeriod = {
      level: 1,
      sign,
      start,
      end,
      days,
      peak: peakFromFortune(fortuneSign, sign),
      loosingOfBond: false,
    }
    level1.push(period)
    level2.push(...buildLevel2(period, fortuneSign))
    cursor = end
    signIdx += 1
  }

  return {
    spiritSign,
    fortuneSign,
    startSign,
    startedFromNextSign,
    level1,
    level2: level2.filter((p) => p.start <= opts.until),
  }
}

export function periodAt(periods: readonly ZrPeriod[], date: string): ZrPeriod | null {
  return periods.find((p) => p.start <= date && date < p.end) ?? periods.find((p) => p.start <= date && date <= p.end) ?? null
}
