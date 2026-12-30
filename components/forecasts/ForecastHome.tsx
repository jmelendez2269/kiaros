import Link from 'next/link'
import { ShareSwitch } from '@/components/shared/ShareSwitch'
import { setForecastSharing } from '@/app/(app)/forecasts/sharing-actions'
import { includesForecasts } from '@/lib/context/load'
import { getPlannerYearWithOverride } from '@/lib/commerce/planner-year'
import { listForecasts } from '@/lib/forecasts/service'
import { forecastHref } from '@/lib/forecasts/topics'
import { FollowForecastForm, PlaceImportButton } from './FollowForecastForm'
import { ForecastYearTimeline } from './ForecastYearTimeline'

export type LibraryImport = { id: string; title: string; astrologer: string; starts: string; video: string | null }

/** /forecasts: add a forecast, see the year, then the forecasts behind it. */
export async function ForecastHome({ profileId, today, params, imports }: {
  profileId: string; today: string; imports: LibraryImport[]
  params: { year?: string; read?: string; long?: string }
}) {
  const plannerYear = getPlannerYearWithOverride()
  const [forecasts, sharing] = await Promise.all([listForecasts(profileId), includesForecasts(profileId)])
  if (!forecasts.success)
    return (
      <div className="mx-auto grid max-w-6xl gap-3 p-4">
        <p role="alert" className="rounded-2xl border border-red-500/30 bg-red-950/25 p-4 text-sm text-red-100">{forecasts.error}</p>
        <Link href="/forecasts?tab=library" className="text-sm text-leather-200">Open your library →</Link>
      </div>
    )
  const years = Array.from(new Set(forecasts.data.filter((f) => f.show_on_calendar).map((f) => f.plan_year))).sort()
  const asked = Number(params.year)
  const year = years.includes(asked) ? asked : years.includes(plannerYear) || !years.length ? plannerYear : years[years.length - 1]
  const linked = new Set(forecasts.data.map((f) => f.library_id))
  const waiting = imports.filter((i) => !linked.has(i.id) && Math.abs(Number(i.starts.slice(0, 4)) - plannerYear) <= 2).slice(0, 6)
  return (
    <div className="mx-auto grid w-full min-w-0 max-w-6xl gap-5 px-3 pb-24 sm:px-6">
      <header className="shell-panel grid justify-items-start gap-4 px-5 py-6 md:px-8 [&>form]:w-full">
        <h1 className="font-serif text-3xl text-bone md:text-4xl">Forecasts</h1>
        <p className="max-w-2xl text-sm leading-7 text-bone-muted">
          Bring in an astrologer&apos;s forecast. Their topics land across your year, credited to them and placed in your own chart, so you can come back and see what happened.
        </p>
        <FollowForecastForm today={today} plannerYear={plannerYear} startOpen={!forecasts.data.length} />
      </header>
      {years.length > 1 && (
        <nav aria-label="Forecast year" className="flex flex-wrap gap-3 text-sm">
          {years.map((y) => (
            <Link key={y} href={`/forecasts?year=${y}`} aria-current={y === year ? 'page' : undefined}
              className="rounded-full border border-border px-4 py-2 text-bone-muted aria-[current=page]:border-leather-300 aria-[current=page]:text-bone">{y}</Link>
          ))}
        </nav>
      )}
      {years.length > 0 && <ForecastYearTimeline profileId={profileId} planYear={year} justRead={params.read ?? null} longTranscript={params.long === '1'} />}
      {forecasts.data.length > 0 && (
        <section aria-labelledby="sources-title" className="grid gap-3">
          <h2 id="sources-title" className="text-lg font-semibold text-bone">Your forecasts</h2>
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {forecasts.data.map((f) => (
              <li key={f.id}>
                <Link href={forecastHref(f.id)} className="shell-panel flex h-full gap-3 overflow-hidden p-3 transition-colors hover:border-leather-400/45">
                  {f.thumbnail_url && (
                    // eslint-disable-next-line @next/next/no-img-element -- YouTube's own thumbnail, shown as is
                    <img src={f.thumbnail_url} alt="" className="aspect-video w-28 self-start rounded-lg object-cover" loading="lazy" />
                  )}
                  <span className="grid min-w-0 content-start gap-1">
                    <span className="font-medium text-bone">{f.title}</span>
                    <span className="text-sm text-bone-muted">{f.channel_name} · {f.cadence === 'Year' ? f.plan_year : `${f.cadence} of ${f.starts}`}</span>
                    <span className="text-xs text-bone-muted/70">{f.read_at ? 'Topics found' : 'Add the transcript to find its topics'}{f.show_on_calendar ? '' : ' · hidden from your calendar'}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {waiting.length > 0 && (
        <section className="shell-panel grid gap-3 p-5 md:px-7">
          <h2 className="text-lg font-semibold text-bone">From your library</h2>
          <p className="text-sm text-bone-muted">Forecasts you imported earlier. AI reads the imported text once to place its topics.</p>
          {waiting.map((i) => (
            <div key={i.id} className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
              <p className="min-w-0 text-sm text-bone">{i.title}<span className="block text-bone-muted">{i.astrologer}</span></p>
              <PlaceImportButton libraryId={i.id} />
            </div>
          ))}
        </section>
      )}
      {forecasts.data.length > 0 && (
        <div className="shell-panel p-5 md:px-7">
          <ShareSwitch initial={sharing} save={setForecastSharing} label="Let Stelloquy and look backs use these forecasts"
            hint="They see the astrologer’s topics and takes, always credited, and how you marked a topic. What you wrote about what happened stays private." />
        </div>
      )}
    </div>
  )
}
