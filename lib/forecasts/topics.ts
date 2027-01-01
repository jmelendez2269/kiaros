/** Shared, pure helpers for forecast topics across the app. */
import { classify, categories, type Theme } from '../insights/pattern-explorer'
import { validCondition, type Condition } from '../studies/model'
import { coverage, type Period } from './model'
import { yearFromTitle } from './youtube'

export const FORECASTS_PATH = '/forecasts'
export const forecastHref = (id: string) => `/forecasts/${id}`
export const topicHref = (forecastId: string, topicId: string, seconds = 0) =>
  `/forecasts/${forecastId}?${seconds > 0 ? `t=${seconds}&` : ''}topic=${topicId}#topic-${topicId}`

export const asTheme = (value: unknown): Theme | null =>
  categories.find((c) => typeof value === 'string' && c.toLowerCase() === value.trim().toLowerCase()) ?? null
export const themeOf = (t: { theme?: string | null; title: string; take?: string | null }): Theme | null =>
  asTheme(t.theme) ?? classify(t.title)[0] ?? classify(t.take ?? '')[0] ?? null

/** The repeating part of a sky cycle id: "retrograde:Mercury:2027-02-09" → "retrograde:Mercury". */
export function cycleFamily(cycleId: string | null | undefined) {
  if (!cycleId) return null
  const parts = cycleId.split(':')
  if (parts[0] === 'eclipse') return 'eclipse'
  if (parts[0] === 'personal') return parts.slice(0, 4).join(':')
  return parts.slice(0, 2).join(':')
}

/** The Self-discovery / Patterns condition for a forecast topic's sky event. */
export function conditionOfCycle(cycleId: string | null | undefined): Condition | null {
  const [kind, ...rest] = (cycleId ?? '').split(':')
  const c: Condition | null =
    kind === 'retrograde' ? { condition_type: 'retrograde', condition_key: rest[0] }
    : kind === 'personal' ? { condition_type: 'aspect', condition_key: rest.slice(0, 3).join(':') }
    : null
  return c && validCondition(c.condition_type, c.condition_key) ? c : null
}

/** The question a topic suggests. Falls back to a Moon cycle when the event can't be tracked. */
export function studyConditionFor(cycleId: string | null | undefined, theme: Theme | null): Condition {
  const direct = conditionOfCycle(cycleId)
  if (direct) return direct
  const [kind, a, b] = (cycleId ?? '').split(':')
  if (kind === 'eclipse') return { condition_type: 'lunar_phase', condition_key: 'Full' }
  const sign = kind === 'ingress' ? b : kind === 'season' ? a : null
  if (sign && validCondition('lunar_sign', sign)) return { condition_type: 'lunar_sign', condition_key: sign }
  return { condition_type: 'lunar_phase', condition_key: theme === 'Energy' || theme === 'Boundaries' ? 'Waning Crescent' : 'New' }
}

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']
export type Span = { cadence: Period; starts: string; ends: string }

export function spanFor(cadence: Period, day: string): Span | null {
  const range = coverage(day, cadence)
  return range ? { cadence, ...range } : null
}

/** Guess what a forecast covers from its title. The member can change it. */
export function guessSpan(title: string, today: string, plannerYear: number): Span {
  const named = yearFromTitle(title)
  const year = named && Math.abs(named - plannerYear) <= 1 ? named : null
  const month = MONTHS.findIndex((m) => new RegExp(`\\b${m}\\b`, 'i').test(title))
  const yearly = /\b(yearly|annual|year ahead|year forecast|horoscope for the year)\b/i.test(title)
  if (/\b(weekly|week of|this week|week ahead)\b/i.test(title)) {
    const day = title.match(new RegExp(`\\b${MONTHS[month]}\\s+(\\d{1,2})\\b`, 'i'))?.[1]
    const start = month >= 0 && day ? `${year ?? today.slice(0, 4)}-${String(month + 1).padStart(2, '0')}-${day.padStart(2, '0')}` : today
    return spanFor('Week', start) ?? spanFor('Week', today)!
  }
  if (month >= 0 && !yearly) {
    const now = Number(today.slice(0, 4))
    // Without a year, a month well behind us is next year's.
    const y = year ?? (month + 1 < Number(today.slice(5, 7)) - 2 ? now + 1 : now)
    return spanFor('Month', `${y}-${String(month + 1).padStart(2, '0')}-01`)!
  }
  if (/\bmonthly\b/i.test(title)) return spanFor('Month', today)!
  return spanFor('Year', `${year ?? plannerYear}-01-01`)!
}

type Kept = { id: string; title: string; cycle_id: string | null; period_start: string; period_end: string }
type Fresh = { title: string; cycleId: string | null; periodStart: string; periodEnd: string }

/** Fresh topics minus those that repeat a topic kept for its history. */
export function withoutKept<T extends Fresh>(fresh: T[], kept: Kept[]): T[] {
  const open = [...kept]
  return fresh.filter((f) => {
    const i = open.findIndex(
      (k) =>
        k.title.toLowerCase() === f.title.toLowerCase() ||
        (!!f.cycleId && k.cycle_id === f.cycleId && k.period_start <= f.periodEnd && k.period_end >= f.periodStart),
    )
    if (i < 0) return true
    open.splice(i, 1)
    return false
  })
}

/** A forecast topic as other pages show it, always with its astrologer. */
export type TopicBrief = {
  id: string
  forecast_id: string
  title: string
  take: string | null
  astrologer: string
  period_start: string
  period_end: string
  cycle_id: string | null
  theme: Theme | null
  href: string
  when: string
  skyEvent?: string | null
  forSign?: string | null
}
