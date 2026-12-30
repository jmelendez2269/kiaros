import Link from 'next/link'
import { loadComparisons, skyForForecast, yearMoments, type MomentInRange } from '@/lib/forecasts/service'
import { skyEventMeetings } from '@/lib/forecasts/meetings'
import { momentChartNote, momentWhen } from '@/lib/forecasts/present'
import { isWholeYear } from '@/lib/forecasts/reading'
import { chartNoteFor } from '@/lib/forecasts/sky-events'
import { formatTimestamp, watchUrl } from '@/lib/forecasts/youtube'
import { themeOf, topicHref } from '@/lib/forecasts/topics'
import type { CSSProperties } from 'react'
import { CompareTakes } from './CompareTakes'
import { LandedNotice } from './LandedNotice'

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

function MomentLink({
  moment,
  showChannel = true,
  landIndex,
}: {
  moment: MomentInRange
  showChannel?: boolean
  /** Its place in the arrival order, for a topic that just landed. */
  landIndex?: number
}) {
  const landing = landIndex !== undefined
  const theme = themeOf(moment)
  return (
    <div
      className={`grid gap-1 rounded-2xl border bg-stone-950/40 px-4 py-3 transition-colors hover:border-leather-400/45 ${
        landing ? 'forecast-land border-leather-400/40' : 'border-border/60'
      }`}
      style={landing ? ({ '--land-i': landIndex } as CSSProperties) : undefined}
    >
      <Link href={topicHref(moment.forecast.id, moment.id, moment.start_seconds)} className="grid gap-1">
      <span className="font-medium text-bone">{moment.title}</span>
      <span className="text-xs text-bone-muted/80">
        {showChannel ? `${moment.forecast.channel_name} · ` : ''}
        {isWholeYear(moment.period_start, moment.period_end) ? 'Through the year' : momentWhen(moment.period_start, moment.period_end)}
        {theme ? ` · ${theme}` : ''}
      </span>
      {moment.take ? <span className="text-sm leading-6 text-bone-muted">{moment.take}</span> : null}
      <span className="text-xs font-semibold text-leather-300">Open topic →</span>
      </Link>
      {moment.timed && moment.forecast.video_id ? (
        <a href={watchUrl(moment.forecast.video_id, moment.start_seconds)} target="_blank" rel="noopener noreferrer" className="w-fit py-1 text-xs text-bone-muted hover:text-bone">
          ▶ Watch from {formatTimestamp(moment.start_seconds)} ↗
        </a>
      ) : null}
    </div>
  )
}

/**
 * One year across every forecast a member shows on their calendar: where
 * the astrologers meet on the same sky event (with their takes side by side
 * and, on request, where they agree and differ), the themes they give for
 * the whole year, then month by month.
 */
export async function ForecastYearTimeline({
  profileId,
  planYear,
  justRead,
  longTranscript = false,
}: {
  profileId: string
  planYear: number
  /** Set right after a reading, to welcome the member to what just landed. */
  justRead: string | null
  /** The reading left the end of a very long transcript unread. */
  longTranscript?: boolean
}) {
  const [moments, comparisons, sky] = await Promise.all([
    yearMoments(profileId, planYear),
    loadComparisons(profileId, planYear),
    skyForForecast(profileId, planYear),
  ])

  if (!moments.success) {
    return (
      <p role="alert" className="rounded-2xl border border-red-500/30 bg-red-950/25 p-4 text-sm text-red-100">
        {moments.error}
      </p>
    )
  }
  if (moments.data.length === 0) return null

  const all = moments.data
  const meetings = skyEventMeetings(all)
  const themes = all.filter((m) => isWholeYear(m.period_start, m.period_end))
  const dated = all.filter((m) => !isWholeYear(m.period_start, m.period_end))
  const byMonth = new Map<number, MomentInRange[]>()
  for (const m of dated) {
    // A moment that began last year shows under January.
    const month = m.period_start < `${planYear}-01-01` ? 1 : Number(m.period_start.slice(5, 7))
    byMonth.set(month, [...(byMonth.get(month) ?? []), m])
  }
  const channels = Array.from(new Set(all.map((m) => m.forecast.channel_name)))
  const justReadMoment = justRead ? all.find((m) => m.forecast.id === justRead) : undefined
  // The order new topics rise in: the year's themes, then month by month.
  const landOrder = new Map<string, number>()
  if (justReadMoment) {
    const months = [...byMonth.keys()].sort((a, b) => a - b)
    for (const m of [...themes, ...months.flatMap((month) => byMonth.get(month) ?? [])]) {
      if (m.forecast.id === justRead) landOrder.set(m.id, landOrder.size)
    }
  }

  return (
    <section id="timeline" className="grid gap-6" aria-labelledby="timeline-title">
      <header className="shell-panel px-6 py-6 md:px-8">
        <h2 id="timeline-title" className="font-serif text-3xl text-bone">
          Your {planYear} in forecasts
        </h2>
        <p className="mt-3 max-w-2xl text-sm leading-7 text-bone-muted">
          {all.length} {all.length === 1 ? 'topic' : 'topics'} from {channels.join(', ')}, through your chart and pinned to their dates. They
          show on your calendar and Today as the year unfolds; hide a forecast from its page whenever you like.
        </p>
        {justReadMoment ? (
          <LandedNotice
            count={landOrder.size}
            channelName={justReadMoment.forecast.channel_name}
            planYear={planYear}
            note={longTranscript ? 'The transcript was very long, so its last part was left unread.' : null}
          />
        ) : null}
      </header>

      {meetings.length > 0 ? (
        <section className="shell-panel px-5 py-5 md:px-7 md:py-6" aria-labelledby="meet-title">
          <h3 id="meet-title" className="text-lg font-semibold text-bone">
            Where your astrologers meet
          </h3>
          <p className="mt-1 text-sm leading-6 text-bone-muted">
            The same moment of the sky, read by more than one of them. Each take is theirs; Kairos only sets them side by side.
          </p>
          <div className="mt-5 grid gap-6">
            {meetings.map((meeting) => {
              const event = sky.events.find((e) => e.id === meeting.cycleId)
              const stored = comparisons.get(meeting.cycleId)
              const note = event ? chartNoteFor(event, sky.chart) : null
              const takes = meeting.takes.map((t) => all.find((m) => m.forecast.id === t.forecastId && m.cycle_id === meeting.cycleId))
              return (
                <article key={meeting.cycleId} className="grid gap-3 rounded-2xl border border-leather-400/25 p-4">
                  <div>
                    <p className="font-semibold text-bone">{event?.title ?? meeting.takes[0]?.title}</p>
                    {event ? <p className="text-xs text-bone-muted/80">{momentWhen(event.startDate, event.endDate)}</p> : null}
                    {note ? <p className="mt-1 text-sm leading-6 text-bone-muted">In your chart: {note}</p> : null}
                  </div>
                  <ul className="grid gap-2 md:grid-cols-2">
                    {takes.map((m) => (m ? <li key={m.id}><MomentLink moment={m} /></li> : null))}
                  </ul>
                  <CompareTakes
                    planYear={planYear}
                    cycleId={meeting.cycleId}
                    initialSummary={stored?.summary ?? null}
                    stale={Boolean(stored && stored.inputsHash !== meeting.inputsHash)}
                  />
                </article>
              )
            })}
          </div>
        </section>
      ) : channels.length === 1 ? (
        <p className="shell-panel px-6 py-5 text-sm leading-7 text-bone-muted md:px-8">
          Add a second astrologer&apos;s {planYear} forecast to see where their readings meet and part ways.
        </p>
      ) : null}

      {themes.length > 0 ? (
        <section className="shell-panel px-5 py-5 md:px-7 md:py-6" aria-labelledby="themes-title">
          <h3 id="themes-title" className="text-lg font-semibold text-bone">
            Through the year
          </h3>
          <ul className="mt-4 grid gap-2 md:grid-cols-2">
            {themes.map((m) => (
              <li key={m.id}>
                <MomentLink moment={m} landIndex={landOrder.get(m.id)} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {[...byMonth.keys()].sort((a, b) => a - b).map((month) => (
        <section key={month} className="shell-panel px-5 py-5 md:px-7 md:py-6" aria-labelledby={`month-${month}`}>
          <h3 id={`month-${month}`} className="text-lg font-semibold text-bone">
            {MONTHS[month - 1]}
          </h3>
          <ul className="mt-4 grid gap-2 md:grid-cols-2">
            {(byMonth.get(month) ?? []).map((m) => (
              <li key={m.id}>
                <MomentLink moment={m} landIndex={landOrder.get(m.id)} />
                {momentChartNote(m.cycle_id, sky.events, sky.chart, m.for_sign ?? m.forecast.for_sign) ? (
                  <p className="mt-1 px-1 text-xs leading-5 text-bone-muted/80">
                    In your chart: {momentChartNote(m.cycle_id, sky.events, sky.chart, m.for_sign ?? m.forecast.for_sign)}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </section>
  )
}
