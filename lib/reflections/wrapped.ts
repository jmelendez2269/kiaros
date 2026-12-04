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

/**
 * Below this many recorded days January through November, Unwrapped is led
 * by the sky and the member's own taps instead of their record.
 */
export const LIGHT_RECORD_DAYS = 10

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

export interface WrappedMonth {
  /** YYYY-MM */
  month: string
  name: string
  /** Distinct days with anything recorded. */
  days: number
  /** The first line of the month's look back, once read. */
  line: string | null
  /** Up to two sky events overhead that month, personal first, each with its plain theme. */
  sky: Array<{ title: string; theme: string }>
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

export type TransitResonance = 'yes' | 'not_really' | 'not_sure'

/** What the member told their year in a few taps (year_unwrapped_answers). */
export interface UnwrappedAnswers {
  bestMonth: string | null
  hardestMonth: string | null
  words: string[]
  transitId: string | null
  transitTitle: string | null
  resonance: TransitResonance | null
}

export const EMPTY_ANSWERS: UnwrappedAnswers = { bestMonth: null, hardestMonth: null, words: [], transitId: null, transitTitle: null, resonance: null }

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
  /**
   * record: built from what they kept in the app.
   * sky: they kept little (under LIGHT_RECORD_DAYS days), so the sky leads
   * and they tell the rest in a few taps.
   */
  mode: 'record' | 'sky'
  /** YYYY-MM they joined, when that was after January of this year. */
  arrived: string | null
  /** The biggest personal transit of the year (the longest), for "did this ring true?". */
  feature: WrappedTransit | null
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
  /** YYYY-MM-DD the member joined. */
  joinedOn?: string | null
}

/** The months from January through the month holding `through`, with their recorded days. */
export function wrappedMonths(year: number, through: string, dates: string[], lines: Record<string, string | null>, sky: WrappedInput['sky'] = []): WrappedMonth[] {
  const last = through.startsWith(String(year)) ? Number(through.slice(5, 7)) : 0
  const days = new Set(dates.filter(d => d.startsWith(`${year}-`) && d <= through))
  return Array.from({ length: Math.min(11, last) }, (_, i) => {
    const month = `${year}-${String(i + 1).padStart(2, '0')}`
    return { month, name: MONTH_NAMES[i], days: [...days].filter(d => d.startsWith(month)).length, line: lines[month] ?? null, sky: skyForMonth(sky, month) }
  })
}

/** Up to two events overhead in a month, personal first, then the shortest (the most of that month). */
function skyForMonth(sky: WrappedInput['sky'], month: string): WrappedMonth['sky'] {
  const first = `${month}-01`
  const last = `${month}-31`
  return sky
    .filter(s => s.theme && s.start <= last && s.end >= first)
    .sort((a, b) => Number(b.personal) - Number(a.personal) || spanDays(a) - spanDays(b))
    .slice(0, 2)
    .map(s => ({ title: s.title, theme: s.theme! }))
}

function spanDays(s: { start: string; end: string }): number {
  return (Date.parse(`${s.end}T12:00:00Z`) - Date.parse(`${s.start}T12:00:00Z`)) / 86_400_000
}

/** The longest personal transit inside the window: the one most likely to have been felt. */
export function wrappedFeature(transits: WrappedTransit[]): WrappedTransit | null {
  const personal = transits.filter(t => t.personal && t.theme)
  return personal.sort((a, b) => spanDays(b) - spanDays(a))[0] ?? null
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
  const months = wrappedMonths(input.year, input.through, input.recordedDates, input.monthLines, input.sky)
    .map(m => (reportDays.has(m.month) ? { ...m, days: reportDays.get(m.month)! } : m))
  const story: WrappedData['story'] = {}
  for (const frame of input.storyFrames) story[frame.key] = frame
  const inWindow = (d: string) => d >= `${input.year}-01-01` && d <= input.through
  const observedDays = input.report?.observedDays ?? new Set(input.recordedDates.filter(inWindow)).size
  const transits = wrappedTransits(input.sky, input.recordedDates, input.year, input.through)
  const joined = input.joinedOn?.slice(0, 7) ?? null
  return {
    year: input.year,
    displayName: input.displayName,
    word: input.word?.trim() || null,
    bigThree: input.bigThree,
    observedDays,
    mode: observedDays < LIGHT_RECORD_DAYS ? 'sky' : 'record',
    arrived: joined && joined > `${input.year}-01` && joined <= input.through.slice(0, 7) ? joined : null,
    feature: wrappedFeature(transits),
    months,
    guess: wrappedGuess(months),
    transits,
    rhythm: wrappedRhythm(input.checkIns.filter(r => inWindow(r.log_date))),
    themes: [...input.themes].sort((a, b) => b.distinctDays - a.distinctDays).slice(0, 5),
    story,
  }
}

export function monthName(month: string): string {
  return MONTH_NAMES[Number(month.slice(5, 7)) - 1] ?? month
}
