/**
 * What course and lesson generation read about the learner's chart and year.
 * Pure text builders, unit-tested; the loaders live in learner-context-load.ts.
 */

import { ZODIAC_SIGNS, type EnergyType, type NatalChart, type QuarterBlueprint, type ZodiacSign } from '@/types/blueprint'
import type { DateRange, EnergyWeek } from './schedule'

/** The sign on a whole-sign house, counted from the rising sign. */
export function signOnHouse(rising: ZodiacSign, house: number): ZodiacSign {
  const start = ZODIAC_SIGNS.indexOf(rising)
  return ZODIAC_SIGNS[(start + house - 1) % 12]
}

function niceDate(date: string): string {
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`))
}

/** How the learner's chart learns: Mercury, and the 3rd (study, practice) and 9th (deep study, meaning) houses. */
export function learningChartText(natal: NatalChart | null): string | null {
  if (!natal?.mercury) return null
  const lines = [`- Mercury in ${natal.mercury.sign}${natal.birthTimeUnknown ? '' : `, ${ordinalHouse(natal.mercury.house)}`}: how they take in and order ideas.`]
  if (!natal.birthTimeUnknown && natal.rising) {
    lines.push(`- 3rd house (daily study, practice, small steps) in ${signOnHouse(natal.rising, 3)}.`)
    lines.push(`- 9th house (deep study, meaning, the long arc) in ${signOnHouse(natal.rising, 9)}.`)
  }
  return lines.join('\n')
}

function ordinalHouse(house: number): string {
  const suffix = house === 1 ? 'st' : house === 2 ? 'nd' : house === 3 ? 'rd' : 'th'
  return `${house}${suffix} house`
}

/** The year the course runs through: Blueprint quarters, the shape of its weeks' energy, Mercury retrogrades. */
export function courseYearText(opts: {
  from: string
  to: string
  quarters: Array<Pick<QuarterBlueprint, 'quarter' | 'theme' | 'intention'>>
  energyWeeks: EnergyWeek[]
  mercuryRetrograde: DateRange[]
}): string | null {
  const lines: string[] = []
  for (const q of opts.quarters) lines.push(`- Q${q.quarter}: ${q.theme}. Intention: ${q.intention}`)
  if (opts.energyWeeks.length) {
    const sorted = [...opts.energyWeeks].sort((a, b) => a.startDate.localeCompare(b.startDate))
    const counts = new Map<EnergyType, number>()
    for (const w of sorted) counts.set(w.energyType, (counts.get(w.energyType) ?? 0) + 1)
    lines.push(`- Weeks in this span by energy: ${[...counts.entries()].map(([k, v]) => `${v} ${k}`).join(', ')}.`)
    const rest = sorted.filter((w) => w.energyType === 'rest').map((w) => niceDate(w.startDate))
    if (rest.length) lines.push(`- Rest weeks begin: ${rest.join(', ')}. Keep those course weeks light; consolidation, not new material.`)
  }
  for (const r of opts.mercuryRetrograde) {
    lines.push(`- Mercury retrograde ${niceDate(r.start)} – ${niceDate(r.end)}: good for review and revision weeks.`)
  }
  return lines.length ? lines.join('\n') : null
}

/** The sky on the day a lesson is scheduled for, and where it sits in the learner's year. */
export function sessionDayText(opts: {
  date: string
  moonPhase: string
  moonSign: ZodiacSign
  mercuryRetrograde: boolean
  week?: { theme: string; energyType: EnergyType } | null
}): string {
  const lines = [`- ${niceDate(opts.date)}: the Moon is ${opts.moonPhase.replace(/-/g, ' ')} in ${opts.moonSign}.`]
  if (opts.mercuryRetrograde) lines.push('- Mercury is retrograde: lean towards going back over material.')
  if (opts.week) lines.push(`- Their Blueprint week: "${opts.week.theme}", a ${opts.week.energyType} week.`)
  return lines.join('\n')
}

/** The themes a course's journal entries are saved under: the course page uses its title, a lesson page its session title. */
export function courseThemes(planTitle: string, draft: { weeks: Array<{ sessions: Array<{ title: string }> }> }): string[] {
  return [...new Set([planTitle, ...draft.weeks.flatMap((w) => w.sessions.map((s) => s.title))].filter(Boolean))]
}
