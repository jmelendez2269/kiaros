import { CalendarTabs } from '@/components/calendar/CalendarTabs'
import { YearViewSwitcher } from '@/components/year/YearViewSwitcher'
import { AsideLines, ShareRing, SkyHeader } from '@/components/insights/HomeParts'
import { dayOfYear, daysInYear } from '@/lib/reviews/year-timeline'
import { todayISO } from '@/lib/today/get-today-context'
import { isIaJournalEnabled } from '@/lib/feature-flags'

type View = 'year' | 'month' | 'week' | 'review'

const LEDE: Record<View, string> = {
  year: 'Your whole year at a glance: the seasons of your Blueprint over the real sky.',
  month: 'Each day of the month with its moon, its character and what you planned, wrote and noted.',
  week: 'Your week’s sky, goals, study sessions and practical tasks in one place.',
  review: 'Each quarter in your own words: what came, what was hard, what you are carrying on.',
}

/**
 * The Calendar's header: a band of sky in the Calendar's own colour, with a
 * ring for how far through the year it is and the view switcher beside it.
 * Its wrapper (.cal-head) also lets the sections below it fade in.
 */
export function YearPlannerPageHeader({
  current,
  calendarDayEnabled,
}: {
  current: View
  calendarDayEnabled: boolean
}) {
  // By default the shared section tabs (components/app/SectionTabs.tsx) switch views.
  const showSwitcher = calendarDayEnabled ? current !== 'month' : isIaJournalEnabled()
  const today = todayISO()
  const year = Number(today.slice(0, 4))
  const day = dayOfYear(today), length = daysInYear(year)

  return (
    <div className="cal-head flex flex-col gap-3">
      <SkyHeader
        feature="year"
        kicker="Cosmic Plan"
        title="Planner built from your chart and this year’s sky"
        lede={LEDE[current]}
        aside={
          <>
            <div className="flex items-center gap-3">
              <ShareRing count={day} of={length} size={60} feature="year" />
              <AsideLines top={`Day ${day} of ${length}`} bottom={`${Math.round((day / length) * 100)}% through ${year}`} />
            </div>
            {showSwitcher ? <YearViewSwitcher current={current} calendarDayEnabled={calendarDayEnabled} /> : null}
          </>
        }
      />
      {calendarDayEnabled ? <CalendarTabs /> : null}
    </div>
  )
}
