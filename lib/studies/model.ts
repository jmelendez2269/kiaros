import { ZODIAC_SIGNS } from '../../types/blueprint'
import { patternTitle, toRuns, type PatternKind } from '../insights/pattern-sky'
import { addDays } from '../reflections/periods'
export const conditions = {
  lunar_sign: 'Moon sign',
  lunar_phase: 'Moon phase',
  retrograde: 'Retrograde',
  aspect: 'Transit to my chart',
} as const
export const planets = [
  'Sun',
  'Moon',
  'Mercury',
  'Venus',
  'Mars',
  'Jupiter',
  'Saturn',
  'Uranus',
  'Neptune',
  'Pluto',
]
export const aspects = ['conjunction', 'opposition', 'square', 'trine', 'sextile']
export const options: Record<PatternKind, string[]> = {
  lunar_sign: ZODIAC_SIGNS,
  lunar_phase: [
    'New',
    'Waxing Crescent',
    'First Quarter',
    'Waxing Gibbous',
    'Full',
    'Waning Gibbous',
    'Last Quarter',
    'Waning Crescent',
  ],
  retrograde: planets.slice(2),
  aspect: planets.flatMap((p) => aspects.flatMap((a) => planets.map((n) => [p, a, n].join(':')))),
}
export type Condition = { condition_type: PatternKind; condition_key: string }
export type Study = Condition & {
  id: string
  title: string
  started: string
  finished: string | null
  direction: 'more' | 'less' | 'unknown'
  metric?: string
  threshold?: number | null
  conclusion?: string
  mode?: 'compare' | 'reflect'
  shared?: boolean
}
export type Observation = {
  value?: number | null
  day: string
  outcome: 'yes' | 'no' | 'unsure'
  note: string
  matched: boolean
}
export const label = (study: Condition) => patternTitle(study.condition_type, study.condition_key)
export function validCondition(type: string, key: string) {
  return Object.prototype.hasOwnProperty.call(options, type) && options[type as PatternKind].includes(key)
}
export function summarize(study: Study, records: Observation[], today: string, dates: string[]) {
  const end = study.finished ?? today
  const entries = records.filter((r) => r.day >= study.started && r.day <= end)
  const days = Math.max(0, Math.round((Date.parse(end) - Date.parse(study.started)) / 86400000) + 1)
  const recorded = new Set(entries.filter((e) => e.matched && e.outcome !== 'unsure').map((e) => e.day))
  const windows = toRuns(dates.filter((d) => d >= study.started && d <= end)).filter(([a, b]) =>
    [...recorded].some((d) => a <= d && d <= b),
  )
  const group = (matched: boolean) => {
    const set = entries.filter((r) => r.matched === matched)
    const yes = set.filter((r) => r.outcome === 'yes').length
    const no = set.filter((r) => r.outcome === 'no').length
    return {
      yes,
      no,
      known: yes + no,
      unsure: set.length - yes - no,
      rate: yes + no ? yes / (yes + no) : null,
    }
  }
  const inside = group(true),
    outside = group(false)
  const delta = inside.rate === null || outside.rate === null ? null : inside.rate - outside.rate
  const sufficient = inside.known >= 3 && outside.known >= 3 && windows.length >= 2
  const direction =
    delta === null || !sufficient
      ? 'Keep observing'
      : Math.abs(delta) < 0.005
        ? 'Similar rates'
        : study.direction === 'unknown'
          ? delta > 0
            ? 'More often'
            : 'Less often'
          : delta > 0 === (study.direction === 'more')
            ? 'In the expected direction'
            : 'In the opposite direction'
  return { inside, outside, windows, delta, direction, missing: Math.max(0, days - entries.length), days }
}
export function dateSeries(start: string, end: string) {
  const dates: string[] = []
  for (let day = start; day <= end; day = addDays(day, 1)) dates.push(day)
  return dates
}
