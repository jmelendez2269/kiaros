import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { auth } from '@clerk/nextjs/server'
import { appProfileId, getAppProfile } from '@/lib/app/get-app-profile'
import { getPlannerYearWithOverride } from '@/lib/commerce/planner-year'
import { isForecastsEnabled } from '@/lib/feature-flags'
import { requireOracleAccess } from '@/lib/commerce/access'
import { loadTopicHistory } from '@/lib/forecasts/load-topic-history'
import { themeOf } from '@/lib/forecasts/topics'
import { listForecastFiles } from '@/lib/forecasts/files'
import { getForecast, linkToLibrary, skyForForecast } from '@/lib/forecasts/service'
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
  const libraryId = await linkToLibrary(profileId, forecast)
  const [past, denied, files] = await Promise.all([
    loadTopicHistory(moments.map((m) => m.id)),
    requireOracleAccess(userId),
    listForecastFiles(profileId, forecast.id),
  ])
  const initialStart = Math.max(0, Math.floor(Number(t) || 0))

  return (
    <div className="grid gap-4">
      <p className="text-[0.78rem] font-semibold text-bone-muted/70">
        <Link href={`/forecasts?year=${forecast.plan_year}`} className="inline-block py-2 hover:text-bone">← All forecasts</Link>
      </p>
      <ForecastView
        forecast={{
          id: forecast.id,
          videoId: forecast.video_id,
          libraryId,
          covers: forecast.cadence !== 'Year' && forecast.starts && forecast.ends ? momentWhen(forecast.starts, forecast.ends) : String(forecast.plan_year),
          title: forecast.title,
          channelName: forecast.channel_name,
          channelUrl: forecast.channel_url,
          planYear: forecast.plan_year,
          notes: forecast.notes,
          readAt: forecast.read_at,
          showOnCalendar: forecast.show_on_calendar,
          sourceText: forecast.source_text,
          files: files.success ? files.data : [],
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
            chartNote: momentChartNote(m.cycle_id, events, chart, m.for_sign ?? forecast.for_sign),
            timed: m.timed && !!forecast.video_id,
            theme: themeOf(m),
            start: m.period_start,
            history: past.history[m.id],
            source: m.source,
          }
        })}
        signLine={signLineFor(forecast.for_sign, chart)}
        yearOptions={yearOptions}
        initialStart={initialStart}
        context={{ memories: past.memories, oracle: !denied }}
        historyFailed={past.failed}
      />
    </div>
  )
}
