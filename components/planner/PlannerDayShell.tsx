import type { ReactNode } from 'react'
import { PlannerHeader } from './PlannerHeader'
import { DayPlanner } from '@/components/planner/DayPlanner'
import { DayForecastPanel } from '@/components/planner/DayForecastPanel'
import type { DayPlan } from '@/lib/planner/get-day-plan'
import {
  plannerDayTabHref,
  plannerDayViewNextHref,
  plannerDayViewPrevHref,
  plannerDayViewTodayHref,
} from '@/lib/calendar/calendar-day-routes'

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

export function addDays(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

export function formatLongDate(dateStr: string): string {
  return new Date(`${dateStr}T12:00:00`).toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  })
}

export type PlannerShellBasePath = '/planner' | '/calendar'

interface PlannerDayShellProps {
  basePath: PlannerShellBasePath
  date: string
  today: string
  dayPlan: DayPlan
  profileId: string
  /** Shell kicker above the title (e.g. Planner vs Calendar). */
  kicker: string
  /** When set, show Day / Week / Month toggles (planner only). */
  showViewToggles?: boolean
  activeView?: 'day' | 'week' | 'month'
  /** Calendar Day grid scroll anchoring (not used on /planner). */
  dayGridScrollMode?: 'calendar'
  /** Rendered directly under the page title (e.g. calendar tab row). */
  belowTitle?: ReactNode
}

function plannerWeekHref(basePath: PlannerShellBasePath, date: string): string {
  return basePath === '/calendar'
    ? `/calendar?view=week&date=${date}`
    : `/planner?view=week&date=${date}`
}

function plannerMonthHref(date: string): string {
  return `/planner?view=month&date=${date}`
}

export function PlannerDayShell({
  basePath,
  date,
  today,
  dayPlan,
  profileId,
  kicker,
  showViewToggles = false,
  activeView = 'day',
  dayGridScrollMode,
  belowTitle,
}: PlannerDayShellProps) {
  const safeDate = DATE_RE.test(date) ? date : today
  const prevHref =
    basePath === '/calendar'
      ? `/calendar?view=day&date=${addDays(safeDate, -1)}`
      : plannerDayViewPrevHref(addDays(safeDate, -1))
  const nextHref =
    basePath === '/calendar'
      ? `/calendar?view=day&date=${addDays(safeDate, 1)}`
      : plannerDayViewNextHref(addDays(safeDate, 1))
  const todayHref =
    basePath === '/calendar' ? '/calendar?view=day' : plannerDayViewTodayHref()
  const title = formatLongDate(safeDate)

  return (
    <div className="mx-auto max-w-6xl space-y-4 px-4 py-8 md:space-y-6">
      <PlannerHeader
        kicker={kicker}
        title={title}
        prevHref={prevHref}
        todayHref={todayHref}
        nextHref={nextHref}
        below={belowTitle}
        tabs={showViewToggles ? [
          { label: 'Day', href: plannerDayTabHref(safeDate), active: activeView === 'day' },
          { label: 'Week', href: plannerWeekHref(basePath, safeDate), active: activeView === 'week' },
          ...(basePath === '/planner' ? [{ label: 'Month', href: plannerMonthHref(safeDate), active: activeView === 'month' }] : []),
        ] : undefined}
      />

      <DayForecastPanel profileId={profileId} date={safeDate} />

      <DayPlanner
        date={safeDate}
        isToday={safeDate === today}
        initialPlanItems={dayPlan.planItems}
        windows={dayPlan.windows}
        planetaryHourBands={dayPlan.planetaryHourBands}
        dayGridScrollMode={dayGridScrollMode}
      />
    </div>
  )
}
