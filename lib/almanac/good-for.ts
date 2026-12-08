/**
 * good-for.ts
 *
 * Deterministic "Good today for" tags and the task kinds the day favours,
 * from the Moon's phase direction, the Moon's sign and the day's planetary ruler.
 * Static and explainable: no AI, same inputs always give the same tags.
 *
 * Plan: docs/planning/sky-timing-almanac-plan.md (Phase 1).
 */

import type { ZodiacSign } from '../../types/blueprint.ts'
import type { PlanetaryHourRuler } from '../planetary/planetary-hours.ts'
import { TIMING_INTENTIONS, type TimingIntentionId, type TimingPolarity } from '../timing/intentions.ts'

/** dark = within 12° of the Sun; full = within 12° of opposition (report factor M2). */
export type MoonPhaseDirection = 'dark' | 'waxing' | 'full' | 'waning'

export function moonPhaseDirection(sunLon: number, moonLon: number): MoonPhaseDirection {
  const elong = (((moonLon - sunLon) % 360) + 360) % 360
  if (elong < 12 || elong > 348) return 'dark'
  if (Math.abs(elong - 180) < 12) return 'full'
  return elong < 180 ? 'waxing' : 'waning'
}

/** Traditional sign rulers. */
export const SIGN_RULER: Record<ZodiacSign, PlanetaryHourRuler> = {
  Aries: 'Mars',
  Taurus: 'Venus',
  Gemini: 'Mercury',
  Cancer: 'Moon',
  Leo: 'Sun',
  Virgo: 'Mercury',
  Libra: 'Venus',
  Scorpio: 'Mars',
  Sagittarius: 'Jupiter',
  Capricorn: 'Saturn',
  Aquarius: 'Saturn',
  Pisces: 'Jupiter',
}

/** Planetary day rulers, Sunday = 0. */
export const DAY_RULER: PlanetaryHourRuler[] = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn']

const PHASE_TAGS: Record<MoonPhaseDirection, string[]> = {
  dark: ['rest', 'setting intentions'],
  waxing: ['beginning things', 'building'],
  full: ['celebrating', 'seeing clearly'],
  waning: ['clearing out', 'finishing'],
}

const SIGN_TAGS: Record<ZodiacSign, string[]> = {
  Aries: ['starting fast', 'physical effort'],
  Taurus: ['slow building', 'money matters'],
  Gemini: ['messages', 'learning'],
  Cancer: ['home', 'family'],
  Leo: ['creative work', 'being seen'],
  Virgo: ['sorting', 'editing', 'health routines'],
  Libra: ['mending', 'making peace', 'shared decisions'],
  Scorpio: ['honest conversations', 'boundaries'],
  Sagittarius: ['planning trips', 'big-picture thinking'],
  Capricorn: ['structure', 'long projects'],
  Aquarius: ['original ideas', 'friends'],
  Pisces: ['dreamwork', 'art'],
}

const DAY_TAGS: Record<PlanetaryHourRuler, string> = {
  Saturn: 'endings and boundaries',
  Jupiter: 'asking and generosity',
  Mars: 'courage',
  Sun: 'being seen',
  Venus: 'love and mending',
  Mercury: 'writing and messages',
  Moon: 'home and intuition',
}

export interface GoodForInput {
  phase: MoonPhaseDirection
  moonSign: ZodiacSign
  /** Ruler of the civil day (DAY_RULER[weekday]). */
  dayRuler: PlanetaryHourRuler
  /** Minutes of void-of-course Moon inside the user's waking day (default 0). */
  voidWakingMinutes?: number
}

export interface GoodForResult {
  /** 3–4 short lower-case tags, most specific first. */
  tags: string[]
  /** Task kinds the day favours, strongest match first (feeds the correspondence picker). */
  favouredIntentions: TimingIntentionId[]
}

const VOID_TAG_THRESHOLD_MIN = 6 * 60

function polarityFits(polarity: TimingPolarity, phase: MoonPhaseDirection): boolean {
  if (polarity === 'still') return true
  if (polarity === 'increase') return phase === 'waxing' || phase === 'full'
  return phase === 'waning' || phase === 'dark'
}

export function getGoodFor(input: GoodForInput): GoodForResult {
  const tags: string[] = []
  const add = (t: string) => {
    if (!tags.includes(t)) tags.push(t)
  }
  const longVoid = (input.voidWakingMinutes ?? 0) >= VOID_TAG_THRESHOLD_MIN
  if (longVoid) add('rest and routine')
  for (const t of SIGN_TAGS[input.moonSign].slice(0, longVoid ? 1 : 2)) add(t)
  add(PHASE_TAGS[input.phase][0])
  if (!longVoid) add(DAY_TAGS[input.dayRuler])
  if (tags.length < 4) for (const t of SIGN_TAGS[input.moonSign]) if (tags.length < 4) add(t)

  const signRuler = SIGN_RULER[input.moonSign]
  const scored = TIMING_INTENTIONS.filter((i) => polarityFits(i.polarity, input.phase))
    .map((i) => {
      const planets = [i.planets.primary, i.planets.secondary].filter(Boolean)
      let score = 0
      if (i.planets.primary === input.dayRuler) score += 2
      else if (planets.includes(input.dayRuler)) score += 1
      if (i.planets.primary === signRuler) score += 2
      else if (planets.includes(signRuler)) score += 1
      if (longVoid && i.polarity === 'increase') score -= 1
      return { id: i.id, score }
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)

  return { tags: tags.slice(0, 4), favouredIntentions: scored.map((x) => x.id) }
}
