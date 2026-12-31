import Link from 'next/link'
import { TopicList } from '@/components/forecasts/TopicList'
import { isForecastsEnabled } from '@/lib/feature-flags'
import { loadTopics } from '@/lib/forecasts/load-topics'
import { momentsForDay } from '@/lib/forecasts/today'
import { getTodayContext } from '@/lib/today/get-today-context'

const PHASE_LABEL: Record<string, string> = {
  new: 'New moon',
  'waxing-crescent': 'Waxing crescent',
  'first-quarter': 'First quarter',
  'waxing-gibbous': 'Waxing gibbous',
  full: 'Full moon',
  'waning-gibbous': 'Waning gibbous',
  'last-quarter': 'Last quarter',
  'waning-crescent': 'Waning crescent',
}

/** The sky and the forecast topics that belong to one planner day. */
export async function DayForecastPanel({
  profileId,
  date,
}: {
  profileId: string
  date: string
}) {
  const sky = getTodayContext({ dateISO: date })
  const phase = PHASE_LABEL[sky.today.moonPhase] ?? 'Moon'
  const topics = isForecastsEnabled()
    ? momentsForDay(await loadTopics(profileId, date, date, 80), date)
    : []

  return (
    <section className="grid gap-3 rounded-2xl border border-border bg-stone-900/70 px-5 py-4">
      <p className="text-sm text-bone">
        {phase} · Moon in {sky.today.moon.sign}
      </p>
      {topics.length > 0 ? (
        <TopicList heading="From the forecasts you follow" topics={topics} fullTake />
      ) : isForecastsEnabled() ? (
        <p className="text-sm text-bone-muted">
          Nothing from the forecasts you follow was placed on this date.{' '}
          <Link href="/forecasts" className="text-leather-200 underline underline-offset-4">
            Open forecasts
          </Link>
        </p>
      ) : null}
    </section>
  )
}
