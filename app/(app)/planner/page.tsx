import { auth } from '@clerk/nextjs/server'
import { redirect } from 'next/navigation'
import { getAppProfile } from '@/lib/app/get-app-profile'
import { DataUnavailable } from '@/components/shared/DataUnavailable'
import { todayISO } from '@/lib/today/get-today-context'
import { getDayPlan } from '@/lib/planner/get-day-plan'
import { getWeekPlan } from '@/lib/planner/get-week-plan'
import { getMonthPlan } from '@/lib/planner/get-month-plan'
import { getWeekDates, MONTH_NAMES } from '@/components/calendar/utils'
import { WeekBoard } from '@/components/planner/WeekBoard'
import { MonthBoard } from '@/components/planner/MonthBoard'
import { isCalendarDayEnabled } from '@/lib/feature-flags'
import {
  buildCalendarDayRedirectFromPlanner,
  parsePlannerView,
  shouldRedirectPlannerToCalendar,
} from '@/lib/calendar/calendar-day-routes'
import { PlannerDayShell, addDays, formatLongDate } from '@/components/planner/PlannerDayShell'
import { PlannerHeader } from '@/components/planner/PlannerHeader'

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
type View = 'day' | 'week' | 'month'

/** Steps by a full calendar month, handling day-of-month overflow (Jan 31 + 1mo -> Feb 1, not Mar 3). */
function addMonths(dateStr: string, months: number): string {
  const [y, m] = dateStr.split('-').map(Number)
  const total = y * 12 + (m - 1) + months
  const nextYear = Math.floor(total / 12)
  const nextMonth = (total % 12) + 1
  return `${nextYear}-${String(nextMonth).padStart(2, '0')}-01`
}

function formatWeekRange(weekDates: string[]): string {
  const opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }
  const first = new Date(`${weekDates[0]}T12:00:00`)
  const last = new Date(`${weekDates[weekDates.length - 1]}T12:00:00`)
  return `${first.toLocaleDateString('en-US', opts)} – ${last.toLocaleDateString('en-US', opts)}`
}

export default async function PlannerPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string; view?: string }>
}) {
  const params = await searchParams
  const plannerView = parsePlannerView(params.view)
  if (isCalendarDayEnabled() && shouldRedirectPlannerToCalendar(plannerView)) {
    redirect(buildCalendarDayRedirectFromPlanner(params))
  }

  const { userId } = await auth()
  if (!userId) redirect('/sign-in')

  const profileResult = await getAppProfile(userId)
  if (profileResult.status === 'unavailable') return <DataUnavailable />
  if (profileResult.status === 'missing') redirect('/onboarding')
  const profile = profileResult.profile

  const today = todayISO()
  const date = params.date && DATE_RE.test(params.date) ? params.date : today
  const view: View = params.view === 'week' ? 'week' : params.view === 'month' ? 'month' : 'day'

  const weekDates = view === 'week' ? getWeekDates(date) : null
  const monthParts =
    view === 'month' ? { year: Number.parseInt(date.slice(0, 4), 10), month: Number.parseInt(date.slice(5, 7), 10) } : null

  const [dayPlan, weekPlan, monthPlan] = await Promise.all([
    view === 'day' ? getDayPlan(profile.id, date) : null,
    weekDates ? getWeekPlan(profile.id, weekDates) : null,
    monthParts ? getMonthPlan(profile.id, monthParts.year, monthParts.month) : null,
  ])

  if (view === 'day' && dayPlan) {
    return (
      <PlannerDayShell
        basePath="/planner"
        date={date}
        today={today}
        dayPlan={dayPlan}
        profileId={profile.id}
        kicker="Planner"
        showViewToggles
        activeView="day"
      />
    )
  }

  const prevHref =
    view === 'month'
      ? `/planner?view=month&date=${addMonths(date, -1)}`
      : `/planner?view=${view}&date=${addDays(date, view === 'week' ? -7 : -1)}`
  const nextHref =
    view === 'month'
      ? `/planner?view=month&date=${addMonths(date, 1)}`
      : `/planner?view=${view}&date=${addDays(date, view === 'week' ? 7 : 1)}`

  let title: string
  if (view === 'week' && weekDates) title = formatWeekRange(weekDates)
  else if (view === 'month' && monthParts) title = `${MONTH_NAMES[monthParts.month - 1]} ${monthParts.year}`
  else title = formatLongDate(date)

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8">
      <PlannerHeader
        kicker="Planner"
        title={title}
        prevHref={prevHref}
        todayHref={`/planner?view=${view}`}
        nextHref={nextHref}
        tabs={[
          { label: 'Day', href: `/planner?date=${date}`, active: view === 'day' },
          { label: 'Week', href: `/planner?view=week&date=${date}`, active: view === 'week' },
          { label: 'Month', href: `/planner?view=month&date=${date}`, active: view === 'month' },
        ]}
      />

      {view === 'week' && weekPlan ? (
        <WeekBoard days={weekPlan.days} weekGoals={weekPlan.weekGoals} today={today} />
      ) : view === 'month' && monthPlan ? (
        <MonthBoard plan={monthPlan} today={today} />
      ) : null}
    </div>
  )
}
