import Link from 'next/link'
import { createServerSupabase } from '@/lib/supabase/server'
import { agenda, nextReview } from '@/lib/forecasts/reviews'
import { loadTopics } from '@/lib/forecasts/load-topics'
import { momentsForDay, momentsForToday } from '@/lib/forecasts/today'
import { addDays } from '@/lib/sky-cycles/detect'
import { TopicList } from './TopicList'
export async function ForecastToday({ today, todayFirst = false, profileId = null }: { today: string; todayFirst?: boolean; profileId?: string | null }) {
  const db = await createServerSupabase()
  const weekEnd = addDays(today, 6)
  const [{ data, error }, topics] = await Promise.all([
    db.from('forecasts').select('id,title,astrologer,starts,ends,revisit,reviewed_on,outcome'),
    loadTopics(profileId, today, weekEnd, 60),
  ])
  const week = momentsForToday(topics, today, weekEnd)
  const coveringToday = momentsForDay(topics, today)
  if (error) return <Link href="/forecasts">Forecasts couldn’t load. Open the library →</Link>
  const { due, active, upcoming } = agenda(data, today)
  if (todayFirst) due.sort((a, b) => Number(nextReview(b) === today) - Number(nextReview(a) === today))
  const groups = [
    { name: 'Ready to review', items: due },
    { name: 'Covering today', items: active },
    { name: 'Coming up', items: upcoming },
  ]
  if (todayFirst && !data.length && !week.length && !coveringToday.length) return null
  const library = (
    <section className="grid min-w-0 gap-3 rounded-2xl border border-border bg-stone-900 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-2xl">Your forecasts</h2>
        <Link className="py-2 text-sm text-leather-200" href="/forecasts">
          Open forecasts →
        </Link>
      </div>
      <TopicList heading="Forecast topics this week" topics={week} />
      {!week.length && groups.every((g) => !g.items.length) && (
        <p className="text-sm text-bone-muted">
          {data.length
            ? 'You’re caught up. Save another forecast when you’re ready.'
            : 'Save a weekly, monthly or yearly forecast to see it here and return when it ends.'}
        </p>
      )}
      {groups.map(
        ({ name, items }) =>
          !!items.length && (
            <div key={name} className="border-t border-border pt-3">
              <h3 className="text-xs uppercase tracking-widest text-moss-200">
                {name} · {items.length}
              </h3>
              {items.slice(0, 2).map((s) => (
                <Link
                  key={s.id}
                  href={'/forecasts?open=' + s.id + '#forecast-' + s.id}
                  className="grid gap-1 py-2 text-sm [overflow-wrap:anywhere]"
                >
                  <span>{s.title} →</span>
                  <span className="text-bone-muted">
                    {s.astrologer} ·{' '}
                    {items === due
                      ? nextReview(s) === today
                        ? 'Due today'
                        : 'Overdue since ' + nextReview(s)
                      : items === active
                        ? 'Through ' + s.ends
                        : 'Starts ' + s.starts}
                  </span>
                </Link>
              ))}
              {items === due && items.length > 2 && (
                <Link className="inline-block py-3 text-sm text-moss-200 underline" href="/forecasts?due=1">
                  See all {items.length} due reviews →
                </Link>
              )}
            </div>
          ),
      )}
      <Link className="py-2 text-sm text-moss-200" href="/forecasts/compare">
        {todayFirst ? 'Compare forecasts with your chart' : 'Forecast Intelligence →'}
      </Link>
    </section>
  )
  if (!todayFirst) return library
  return (
    <div className="grid gap-3">
      {coveringToday.length > 0 ? (
        <TopicList heading="From the forecasts you follow, today" topics={coveringToday} fullTake />
      ) : null}
      <details className="rounded-2xl border border-border bg-stone-900">
        <summary className="cursor-pointer px-4 py-3 text-sm">
          Forecasts
          {week.length > 0 && <span className="ml-2 text-leather-200">{week.length} this week</span>}
          {due.length > 0 && <span className="ml-2 text-moss-200">{due.length} ready to review</span>}
        </summary>
        {library}
      </details>
    </div>
  )
}
