/**
 * Modest, opt-in ranking nudges from mature Self-discovery results and past
 * date-finder outcomes. Weak or immature records are ignored.
 */

import { finding } from '@/lib/studies/maturity'
import { dateSeries, summarize, type Observation, type Study } from '@/lib/studies/model'
import type { MoonPhaseDirection } from '@/lib/almanac/good-for'
import type { PlanetaryHourRuler } from '@/lib/planetary/planetary-hours'
import type { ZodiacSign } from '@/types/blueprint'
import { ZODIAC_SIGNS } from '@/types/blueprint'
import type { PersonalNudge } from './score-windows'
import type { Outcome, SavedChoice } from './model'

const PHASE_MAP: Record<string, MoonPhaseDirection | undefined> = {
  New: 'dark',
  'Waxing Crescent': 'waxing',
  'First Quarter': 'waxing',
  'Waxing Gibbous': 'waxing',
  Full: 'full',
  'Waning Gibbous': 'waning',
  'Last Quarter': 'waning',
  'Waning Crescent': 'waning',
}

const PLANETS = new Set(['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'])

export interface StudyBundle {
  study: Study
  observations: Observation[]
}

export function nudgesFromStudies(bundles: StudyBundle[], today: string): PersonalNudge[] {
  const out: PersonalNudge[] = []
  for (const { study, observations } of bundles) {
    const end = study.finished ?? today
    const dates = dateSeries(study.started, end)
    const stats = summarize(study, observations, today, dates)
    const read = finding(study, observations, today, dates)
    if (read.stage !== 'Repeated observation') continue
    if (stats.delta == null || Math.abs(stats.delta) < 0.05) continue
    const sign = stats.delta > 0 ? 1 : -1
    const delta = 0.4 * sign
    if (study.condition_type === 'lunar_sign' && ZODIAC_SIGNS.includes(study.condition_key as ZodiacSign)) {
      out.push({
        moonSign: study.condition_key as ZodiacSign,
        delta,
        note: `Your Self-discovery notes nudged this ranking. ${read.headline} That is your own record, not a rule.`,
      })
    } else if (study.condition_type === 'lunar_phase') {
      const phase = PHASE_MAP[study.condition_key]
      if (!phase) continue
      out.push({
        phase,
        delta,
        note: `Your Self-discovery notes nudged this ranking. ${read.headline} That is your own record, not a rule.`,
      })
    } else if (study.condition_type === 'retrograde' && PLANETS.has(study.condition_key)) {
      out.push({
        retrograde: study.condition_key as PlanetaryHourRuler,
        delta,
        note: `Your Self-discovery notes nudged this ranking. ${read.headline} That is your own record, not a rule.`,
      })
    }
  }
  return out
}

export function nudgesFromOutcomes(
  choices: Array<Pick<SavedChoice, 'intention_id' | 'outcome' | 'hour_ruler'>>,
  intentionId: string,
): PersonalNudge[] {
  const recorded = choices.filter((c) => c.intention_id === intentionId && c.outcome && c.outcome !== 'skipped')
  if (recorded.length < 3) return []
  const well = recorded.filter((c) => c.outcome === 'well').length
  const hard = recorded.filter((c) => c.outcome === 'hard').length
  if (well === hard) return []
  const preferWell = well > hard
  const hourHits = new Map<string, { well: number; hard: number }>()
  for (const c of recorded) {
    const hour = c.hour_ruler
    if (!hour) continue
    const row = hourHits.get(hour) ?? { well: 0, hard: 0 }
    if (c.outcome === 'well') row.well += 1
    if (c.outcome === 'hard') row.hard += 1
    hourHits.set(hour, row)
  }
  const nudges: PersonalNudge[] = []
  for (const [hour, row] of hourHits) {
    if (row.well + row.hard < 2) continue
    const delta = preferWell && row.well > row.hard ? 0.35 : !preferWell && row.hard > row.well ? -0.35 : 0
    if (!delta) continue
    nudges.push({
      hourRuler: hour as PlanetaryHourRuler,
      delta,
      note: `Past notes on how these windows went also nudged the ranking. That is your own record, not a rule.`,
    })
  }
  if (!nudges.length && recorded.length >= 3) {
    nudges.push({
      delta: 0,
      note: `You have recorded how ${recorded.length} past windows went. None of those notes yet point to a repeating hour, so the ranking stays with the sky.`,
    })
  }
  return nudges.filter((n) => n.delta !== 0 || n.note)
}

export function matureOutcomeCount(choices: Array<{ outcome: Outcome | null }>): number {
  return choices.filter((c) => c.outcome && c.outcome !== 'skipped').length
}
