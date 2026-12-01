/**
 * Where a course's sessions land in the calendar. Pure, so it is unit-tested.
 *
 * A course week follows the energy of the Blueprint week it falls in: push and
 * initiate weeks gather sessions closer together, a reflect week spreads them
 * over the working week, and a rest week spreads them over all seven days so no
 * day carries much. Review sessions move onto Mercury retrograde days when that
 * keeps the course in order. The member's weekly hours set a gentle daily cap,
 * so long sessions are not stacked. Dates never go backwards within a course:
 * Today shows the earliest unfinished session, so order must follow dates.
 */

import type { CurriculumSessionType, CurriculumDraftWeek } from '@/types/curriculum'
import type { EnergyType } from '@/types/blueprint'

export interface ScheduleSession {
  weekNumber: number
  order: number
  type: CurriculumSessionType
  minutes: number
}

export interface EnergyWeek {
  startDate: string
  endDate: string
  energyType: EnergyType
}

export interface DateRange {
  start: string
  end: string
}

export interface ScheduledSlot {
  weekNumber: number
  order: number
  date: string
}

/** Which days of a course week (0 = its first day) sessions may use, by the week's energy. */
const DAYS_FOR_ENERGY: Record<EnergyType | 'none', number[]> = {
  push: [0, 1, 2, 3],
  initiate: [0, 1, 2, 3],
  reflect: [0, 1, 2, 3, 4],
  rest: [0, 1, 2, 3, 4, 5, 6],
  none: [0, 1, 2, 3, 4],
}

export function addDaysISO(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

/** The Blueprint energy for the week starting on `weekStart`: the Blueprint week that contains its middle. */
export function energyForWeek(weekStart: string, energyWeeks: EnergyWeek[]): EnergyType | null {
  const mid = addDaysISO(weekStart, 3)
  return energyWeeks.find((w) => w.startDate <= mid && mid <= w.endDate)?.energyType ?? null
}

function inRanges(date: string, ranges: DateRange[]): boolean {
  return ranges.some((r) => r.start <= date && date <= r.end)
}

/** Picks `count` evenly spread days from the allowed ones, never repeating a day while there are days to spare. */
function spread(days: number[], count: number): number[] {
  if (count <= 0) return []
  if (count === 1) return [days[0]]
  if (count <= days.length) {
    return Array.from({ length: count }, (_, i) => days[Math.round((i * (days.length - 1)) / (count - 1))])
  }
  // More sessions than days: share them out in order.
  return Array.from({ length: count }, (_, i) => days[Math.floor((i * days.length) / count)])
}

/**
 * Dates for every session, week by week from `startDate`. `weekStarts`
 * (optional) gives a week's own first day, which re-flow uses; by default week
 * n starts (n-1) weeks after `startDate`.
 */
export function scheduleCourse(opts: {
  sessions: ScheduleSession[]
  startDate: string
  weeklyHours: number
  energyWeeks?: EnergyWeek[]
  mercuryRetrograde?: DateRange[]
  weekStarts?: Map<number, string>
}): ScheduledSlot[] {
  const { sessions, startDate, weeklyHours, energyWeeks = [], mercuryRetrograde = [] } = opts
  const byWeek = new Map<number, ScheduleSession[]>()
  for (const s of sessions) byWeek.set(s.weekNumber, [...(byWeek.get(s.weekNumber) ?? []), s])
  const weeks = [...byWeek.keys()].sort((a, b) => a - b)
  const firstWeek = weeks[0] ?? 1

  const slots: ScheduledSlot[] = []
  let last = addDaysISO(startDate, -1)
  for (const weekNumber of weeks) {
    const weekSessions = (byWeek.get(weekNumber) ?? []).sort((a, b) => a.order - b.order)
    const weekStart = opts.weekStarts?.get(weekNumber) ?? addDaysISO(startDate, (weekNumber - firstWeek) * 7)
    const energy = energyForWeek(weekStart, energyWeeks)
    const days = DAYS_FOR_ENERGY[energy ?? 'none']
    const planned = spread(days, weekSessions.length).map((d) => addDaysISO(weekStart, d))

    // A gentle daily cap from the weekly hours, over the days this week uses.
    const dayCap = Math.max(30, Math.round((Math.max(1, weeklyHours) * 60) / days.length))
    const minutesOn = new Map<string, number>()
    const weekEnd = addDaysISO(weekStart, 6)

    weekSessions.forEach((session, i) => {
      let date = planned[i] < last ? last : planned[i]
      // Move off a day that is already full, if a later day in this week is free.
      while ((minutesOn.get(date) ?? 0) > 0 && (minutesOn.get(date) ?? 0) + session.minutes > dayCap && date < weekEnd) {
        date = addDaysISO(date, 1)
      }
      // A review lands on a Mercury retrograde day when one sits between its neighbours.
      if (session.type === 'review' && !inRanges(date, mercuryRetrograde)) {
        const next = planned[i + 1] ?? weekEnd
        for (let d = date < last ? last : addDaysISO(last, 1); d <= next && d <= weekEnd; d = addDaysISO(d, 1)) {
          if (d >= weekStart && inRanges(d, mercuryRetrograde)) { date = d; break }
        }
      }
      minutesOn.set(date, (minutesOn.get(date) ?? 0) + session.minutes)
      slots.push({ weekNumber, order: session.order, date })
      last = date
    })
  }
  return slots
}

/** The sessions of a curriculum draft, in the shape the scheduler reads. */
export function draftSessions(weeks: CurriculumDraftWeek[]): ScheduleSession[] {
  return weeks.flatMap((week) => week.sessions.map((s, i) => ({ weekNumber: week.weekNumber, order: i + 1, type: s.type, minutes: s.minutes })))
}

/**
 * Re-flow: the unfinished sessions, moved so the next one is tomorrow and the
 * rest keep their week-by-week rhythm. Weeks that still have sessions start one
 * week apart from `from`. Finished sessions are left where they were.
 */
export function reflowCourse(opts: {
  remaining: ScheduleSession[]
  from: string
  weeklyHours: number
  energyWeeks?: EnergyWeek[]
  mercuryRetrograde?: DateRange[]
}): ScheduledSlot[] {
  const weeks = [...new Set(opts.remaining.map((s) => s.weekNumber))].sort((a, b) => a - b)
  const weekStarts = new Map(weeks.map((w, i) => [w, addDaysISO(opts.from, i * 7)]))
  return scheduleCourse({ sessions: opts.remaining, startDate: opts.from, weeklyHours: opts.weeklyHours, energyWeeks: opts.energyWeeks, mercuryRetrograde: opts.mercuryRetrograde, weekStarts })
}
