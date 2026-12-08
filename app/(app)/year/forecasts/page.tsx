import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { auth } from '@clerk/nextjs/server'
import { appProfileId, getAppProfile } from '@/lib/app/get-app-profile'
import { isForecastsEnabled } from '@/lib/feature-flags'
import { listForecasts } from '@/lib/forecasts/service'
import { FollowForecastForm } from '@/components/forecasts/FollowForecastForm'
import { ForecastYearTimeline } from '@/components/forecasts/ForecastYearTimeline'

export const metadata = { title: 'Forecasts you follow' }

/** The year to show: the one asked for, else the year most followed forecasts are for (the later one on a tie). */
function chooseYear(years: number[], asked: string | undefined): number | null {
  const wanted = Number(asked)
  if (Number.isInteger(wanted) && years.includes(wanted)) return wanted
  const counts = new Map<number, number>()
  for (const y of years) counts.set(y, (counts.get(y) ?? 0) + 1)
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0]?.[0] ?? null
}

export default async function ForecastsPage({ searchParams }: { searchParams: Promise<{ year?: string; read?: string; long?: string }> }) {
  if (!isForecastsEnabled()) notFound()
  const { userId } = await auth()
  if (!userId) redirect('/sign-in')
  const profileId = appProfileId(await getAppProfile(userId))
  if (!profileId) notFound()

  const [forecasts, params] = await Promise.all([listForecasts(profileId), searchParams])
  const shownYears = forecasts.success ? forecasts.data.filter((f) => f.show_on_calendar).map((f) => f.plan_year) : []
  const year = chooseYear(shownYears, params.year)
  const otherYears = Array.from(new Set(shownYears)).filter((y) => y !== year).sort()

  return (
    <div className="grid gap-6">
      <header className="shell-panel px-6 py-6 md:px-8">
        <p className="text-[0.78rem] font-semibold text-bone-muted/70">
          <Link href="/year" className="hover:text-bone">Calendar</Link> · Forecasts
        </p>
        <h1 className="mt-2 font-serif text-3xl text-bone">Forecasts you follow</h1>
        <p className="mt-3 max-w-2xl text-sm leading-7 text-bone-muted">
          Watching an astrologer&apos;s forecast for the year? Bring it into your planner. Kiaros notes each topic they cover and
          the gist of their take, places it in your own chart, and pins it to its dates, so when the time comes you can go straight
          back to what they said. Their full reading stays in their video, and only you see what you follow.
        </p>
        <div className="mt-5 max-w-2xl">
          <FollowForecastForm />
        </div>
      </header>

      {!forecasts.success ? (
        <p role="alert" className="rounded-2xl border border-red-500/30 bg-red-950/25 p-4 text-sm text-red-100">
          {forecasts.error}
        </p>
      ) : forecasts.data.length === 0 ? (
        <p className="shell-panel px-6 py-6 text-sm leading-7 text-bone-muted md:px-8">
          Nothing followed yet. Paste the link of a yearly or monthly forecast above to begin.
        </p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {forecasts.data.map((f) => (
            <li key={f.id}>
              <Link href={`/year/forecasts/${f.id}`} className="shell-panel block overflow-hidden transition-colors hover:border-leather-400/45">
                {f.thumbnail_url ? (
                  // eslint-disable-next-line @next/next/no-img-element -- YouTube's own thumbnail, shown as is
                  <img src={f.thumbnail_url} alt="" className="aspect-video w-full object-cover" loading="lazy" />
                ) : null}
                <div className="px-5 py-4">
                  <p className="font-medium text-bone">{f.title}</p>
                  <p className="mt-1 text-sm text-bone-muted">
                    {f.channel_name} · for {f.plan_year}
                  </p>
                  <p className="mt-2 text-xs text-bone-muted/70">
                    {f.read_at ? 'Topics found' : 'Ready to find its topics'}
                    {f.show_on_calendar ? '' : ' · hidden from your calendar'}
                  </p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {year ? (
        <>
          {otherYears.length > 0 ? (
            <nav aria-label="Forecast year" className="flex flex-wrap gap-2 text-sm text-bone-muted">
              Also following forecasts for
              {otherYears.map((y) => (
                <Link key={y} href={`/year/forecasts?year=${y}#timeline`} className="text-leather-300 hover:text-leather-200">
                  {y}
                </Link>
              ))}
            </nav>
          ) : null}
          <ForecastYearTimeline profileId={profileId} planYear={year} justRead={params.read ?? null} longTranscript={params.long === '1'} />
        </>
      ) : null}
    </div>
  )
}
