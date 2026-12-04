/**
 * The interactive Yearly Unwrapped: everything its frames show, built from
 * what is already recorded. Pure, so it is unit-testable; the loader lives
 * in lib/threshold/load-wrapped.ts.
 *
 * Only dates, counts, names and the sky cross into these frames. The written
 * lines come from the year report itself (already consent-checked when it
 * was prepared) and from each month's own look back, shown as that month's.
 */

import { checkInRhythms, phaseOverview, rhythmLineForPhase, MIN_CHECK_INS, type CheckInRow, type PhaseOverview } from '../insights/check-in-rhythms'
import type { StoryFrame } from './story'

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

export interface WrappedMonth {
  /** YYYY-MM */
  month: string
  name: string
  /** Distinct days with anything recorded. */
  days: number
  /** The first line of the month's look back, once read. */
  line: string | null
}

export interface WrappedGuess {
  /** Months to choose from, in calendar order; the answer is one of them. */
  options: string[]
  /** YYYY-MM of the fullest month. */
  answer: string
}

export interface WrappedTransit {
  id: string
  title: string
  subtitle: string
  start: string
  end: string
  personal: boolean
  /** One plain line on what it is usually about. */
  theme?: string
  /** The longer read of what it is often taken to mean. */
  meaning?: string
  /** Distinct days recorded while it was overhead. */
  daysRecorded: number
}

export interface WrappedRhythm {
  phases: PhaseOverview[]
  /** The phase with the highest average energy, when one stands clear. */
  brightest: string | null
  /** One line per phase with something to say, keyed by phase. */
  lines: Record<string, string>
  total: number
}

export interface WrappedTheme {
  key: string
  label: string
  distinctDays: number
  recurring: boolean
}

export interface WrappedCarryItem {
  key: 'word' | 'vision' | 'release'
  label: string
  text: string
}

export interface WrappedData {
  year: number
  displayName: string | null
  word: string | null
  bigThree: { sun: string; moon: string; rising: string | null } | null
  observedDays: number
  months: WrappedMonth[]
  guess: WrappedGuess | null
  transits: WrappedTransit[]
  rhythm: WrappedRhythm | null
  themes: WrappedTheme[]
  /** Written frames from the year report, keyed by their StoryFrame key. Empty until it is prepared. */
  story: Partial<Record<StoryFrame['key'], StoryFrame>>
}

export interface WrappedInput {
  year: number
  displayName: string | null
  word: string | null
  bigThree: WrappedData['bigThree']
  /** Last day covered (inclusive), YYYY-MM-DD: November 30, or yesterday while that is earlier. */
  through: string
  /** Every date with something recorded (journal entries, check-ins), duplicates allowed. */
  recordedDates: string[]
  checkIns: CheckInRow[]
  monthLines: Record<string, string | null>
  sky: Array<{ id: string; title: string; subtitle: string; start: string; end: string; personal: boolean; theme?: string; meaning?: string }>
  themes: WrappedTheme[]
  storyFrames: StoryFrame[]
  /** From the prepared year report: its own counts, which read every kind of record. */
  report?: { observedDays: number; months: Array<{ month: string; days: number }> } | null
}

/** The months from January through the month holding `through`, with their recorded days. */
export function wrappedMonths(year: number, through: string, dates: string[], lines: Record<string, string | null>): WrappedMonth[] {
  const last = through.startsWith(String(year)) ? Number(through.slice(5, 7)) : 0
  const days = new Set(dates.filter(d => d.startsWith(`${year}-`) && d <= through))
  return Array.from({ length: Math.min(11, last) }, (_, i) => {
    const month = `${year}-${String(i + 1).padStart(2, '0')}`
    return { month, name: MONTH_NAMES[i], days: [...days].filter(d => d.startsWith(month)).length, line: lines[month] ?? null }
  })
}

/**
 * "Which month do you think you showed up most?" Only asked when one month
 * stands clearly first, so the reveal is true. Four options in calendar
 * order: the answer and the next fullest months.
 */
export function wrappedGuess(months: WrappedMonth[]): WrappedGuess | null {
  const ranked = [...months].sort((a, b) => b.days - a.days || a.month.localeCompare(b.month))
  if (ranked.length < 4 || ranked[0].days < 3 || ranked[0].days === ranked[1].days) return null
  const options = ranked.slice(0, 4).map(m => m.month).sort()
  return { options, answer: ranked[0].month }
}

/** Up to four transits: personal ones first (earliest first), then the collective sky to fill. */
export function wrappedTransits(sky: WrappedInput['sky'], dates: string[], year: number, through: string): WrappedTransit[] {
  const from = `${year}-01-01`
  const days = [...new Set(dates)]
  const inYear = sky.filter(s => s.end >= from && s.start <= through)
  const pick = [...inYear.filter(s => s.personal), ...inYear.filter(s => !s.personal)].slice(0, 4)
  return pick
    .map(s => ({ ...s, daysRecorded: days.filter(d => d >= s.start && d <= s.end && d >= from && d <= through).length }))
    .sort((a, b) => Number(b.personal) - Number(a.personal) || a.start.localeCompare(b.start))
}

export function wrappedRhythm(rows: CheckInRow[]): WrappedRhythm | null {
  const rhythms = checkInRhythms(rows)
  if (rhythms.total < MIN_CHECK_INS) return null
  const phases = phaseOverview(rows)
  const scored = phases.filter((p): p is PhaseOverview & { energy: number } => p.energy !== null).sort((a, b) => b.energy - a.energy)
  // Only called brightest when it sits clearly above the next.
  const brightest = scored.length >= 2 && scored[0].energy - scored[1].energy >= 0.3 ? scored[0].phase : null
  const lines: Record<string, string> = {}
  for (const p of phases) {
    const line = rhythmLineForPhase(rhythms, p.phase)
    if (line) lines[p.phase] = line
  }
  return { phases, brightest, lines, total: rhythms.total }
}

export function buildWrapped(input: WrappedInput): WrappedData {
  const reportDays = new Map((input.report?.months ?? []).map(m => [m.month, m.days]))
  const months = wrappedMonths(input.year, input.through, input.recordedDates, input.monthLines)
    .map(m => (reportDays.has(m.month) ? { ...m, days: reportDays.get(m.month)! } : m))
  const story: WrappedData['story'] = {}
  for (const frame of input.storyFrames) story[frame.key] = frame
  const inWindow = (d: string) => d >= `${input.year}-01-01` && d <= input.through
  return {
    year: input.year,
    displayName: input.displayName,
    word: input.word?.trim() || null,
    bigThree: input.bigThree,
    observedDays: input.report?.observedDays ?? new Set(input.recordedDates.filter(inWindow)).size,
    months,
    guess: wrappedGuess(months),
    transits: wrappedTransits(input.sky, input.recordedDates, input.year, input.through),
    rhythm: wrappedRhythm(input.checkIns.filter(r => inWindow(r.log_date))),
    themes: [...input.themes].sort((a, b) => b.distinctDays - a.distinctDays).slice(0, 5),
    story,
  }
}

export function monthName(month: string): string {
  return MONTH_NAMES[Number(month.slice(5, 7)) - 1] ?? month
}
