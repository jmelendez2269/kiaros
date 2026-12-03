import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { auth } from '@clerk/nextjs/server'
import { appProfileId, getAppProfile } from '@/lib/app/get-app-profile'
import { getPlannerYearWithOverride } from '@/lib/commerce/planner-year'
import { isForecastsEnabled } from '@/lib/feature-flags'
import { getForecast, skyForForecast } from '@/lib/forecasts/service'
import { momentChartNote, momentEvent, momentWhen, signLineFor } from '@/lib/forecasts/present'
import { ForecastView } from '@/components/forecasts/ForecastView'
import { isWholeYear } from '@/lib/forecasts/reading'

export const metadata = { title: 'Forecast' }

export default async function ForecastPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ t?: string }>
}) {
  if (!isForecastsEnabled()) notFound()
  const { userId } = await auth()
  if (!userId) redirect('/sign-in')
  const profileId = appProfileId(await getAppProfile(userId))
  if (!profileId) notFound()

  const [{ id }, { t }] = await Promise.all([params, searchParams])
  const found = await getForecast(profileId, id)
  if (!found.success) {
    if (found.status === 404) notFound()
    return (
      <p role="alert" className="rounded-2xl border border-red-500/30 bg-red-950/25 p-4 text-sm text-red-100">
        {found.error}
      </p>
    )
  }

  const { forecast, moments } = found.data
  const { events, chart } = await skyForForecast(profileId, forecast.plan_year)
  const plannerYear = getPlannerYearWithOverride()
  const yearOptions = Array.from(new Set([plannerYear - 1, plannerYear, plannerYear + 1, forecast.plan_year])).sort()
  const initialStart = Math.max(0, Math.floor(Number(t) || 0))

  return (
    <div className="grid gap-4">
      <p className="text-[0.78rem] font-semibold text-bone-muted/70">
        <Link href="/year" className="hover:text-bone">Calendar</Link> ·{' '}
        <Link href="/year/forecasts" className="hover:text-bone">Forecasts</Link>
      </p>
      <ForecastView
        forecast={{
          id: forecast.id,
          videoId: forecast.video_id,
          title: forecast.title,
          channelName: forecast.channel_name,
          channelUrl: forecast.channel_url,
          planYear: forecast.plan_year,
          notes: forecast.notes,
          readAt: forecast.read_at,
          showOnCalendar: forecast.show_on_calendar,
        }}
        moments={moments.map((m) => {
          const event = momentEvent(m.cycle_id, events)
          return {
            id: m.id,
            startSeconds: m.start_seconds,
            title: m.title,
            take: m.take,
            eventTitle: event && event.title !== m.title ? event.title : null,
            when: isWholeYear(m.period_start, m.period_end) ? `All of ${forecast.plan_year}` : momentWhen(m.period_start, m.period_end),
            wholeYear: isWholeYear(m.period_start, m.period_end),
            chartNote: momentChartNote(m.cycle_id, events, chart, forecast.for_sign),
            source: m.source,
          }
        })}
        signLine={signLineFor(forecast.for_sign, chart)}
        yearOptions={yearOptions}
        initialStart={initialStart}
      />
    </div>
  )
}
