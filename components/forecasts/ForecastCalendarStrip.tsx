import Link from 'next/link'
import { isForecastsEnabled } from '@/lib/feature-flags'
import { momentsInRange, type MomentInRange } from '@/lib/forecasts/service'
import { momentWhen } from '@/lib/forecasts/present'
import { isWholeYear } from '@/lib/forecasts/reading'
import { skyEventTitle } from '@/lib/forecasts/sky-event-title'
import { themeOf, topicHref } from '@/lib/forecasts/topics'
import { formatTimestamp } from '@/lib/forecasts/youtube'

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

/** The group a moment shows under: its first day inside the range, or that day's month. */
function groupKey(moment: MomentInRange, from: string, groupBy: 'day' | 'month'): string {
  const start = moment.period_start < from ? from : moment.period_start
  return groupBy === 'month' ? start.slice(0, 7) : start
}

function groupLabel(key: string, groupBy: 'day' | 'month'): string {
  if (groupBy === 'month') return MONTHS[Number(key.slice(5, 7)) - 1] ?? key
  return new Date(`${key}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' })
}

function MomentLink({ moment }: { moment: MomentInRange }) {
  const theme = themeOf(moment)
  const skyEvent = skyEventTitle(moment.cycle_id)
  const sign = moment.for_sign ?? moment.forecast.for_sign
  return (
    <Link
      href={topicHref(moment.forecast.id, moment.id, moment.timed ? moment.start_seconds : 0)}
      className="grid gap-1 rounded-2xl border border-leather-400/25 bg-leather-500/10 px-4 py-3 transition-colors hover:border-leather-400/50"
    >
      <span className="font-medium text-bone">{moment.title}</span>
      <span className="text-xs text-bone-muted/80">
        {moment.forecast.channel_name} · {momentWhen(moment.period_start, moment.period_end)}
        {theme ? ` · ${theme}` : ''}
        {sign ? ` · for ${sign}` : ''}
      </span>
      {skyEvent ? <span className="text-xs text-bone-muted/80">{skyEvent}</span> : null}
      {moment.take ? <span className="text-sm leading-6 text-bone-muted">{moment.take}</span> : null}
      <span className="text-xs font-semibold text-leather-300">{moment.timed ? `▶ Hear it from ${formatTimestamp(moment.start_seconds)}` : 'Open topic →'}</span>
    </Link>
  )
}

/**
 * On the calendar: what the forecasts a member follows say about the dates
 * on screen, each opening the video at that topic. Nothing when the flag is
 * off or there is nothing to show; it never breaks the calendar.
 */
export async function ForecastCalendarStrip({
  profileId,
  from,
  to,
  groupBy,
  heading,
  includeWholeYear = false,
}: {
  profileId: string | null
  from: string
  to: string
  groupBy: 'day' | 'month'
  heading: string
  /** Year view: keep topics the astrologer gave no timing for, in their own group. */
  includeWholeYear?: boolean
}) {
  if (!isForecastsEnabled() || !profileId) return null
  let moments: MomentInRange[]
  try {
    moments = await momentsInRange(profileId, from, to, 120)
  } catch {
    return null
  }
  const wholeYear = includeWholeYear
    ? moments.filter((m) => isWholeYear(m.period_start, m.period_end))
    : []
  const dated = moments.filter((m) => !isWholeYear(m.period_start, m.period_end))
  if (dated.length === 0 && wholeYear.length === 0) return null

  const groups = new Map<string, MomentInRange[]>()
  for (const moment of dated) {
    const key = groupKey(moment, from, groupBy)
    groups.set(key, [...(groups.get(key) ?? []), moment])
  }
  const keys = [...groups.keys()].sort()

  return (
    <section className="shell-panel px-5 py-5 md:px-7 md:py-6" aria-labelledby={`forecast-strip-${from}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 id={`forecast-strip-${from}`} className="text-lg font-semibold text-bone">
          {heading}
        </h2>
        <Link href="/forecasts" className="text-sm text-leather-300 hover:text-leather-200">
          Your forecasts →
        </Link>
      </div>
      <div className="mt-4 grid gap-5">
        {keys.map((key) => (
          <div key={key}>
            <p className="text-[0.78rem] font-semibold text-bone-muted/70">{groupLabel(key, groupBy)}</p>
            <ul className="mt-2 grid gap-2">
              {(groups.get(key) ?? []).map((moment) => (
                <li key={moment.id}>
                  <MomentLink moment={moment} />
                </li>
              ))}
            </ul>
          </div>
        ))}
        {wholeYear.length > 0 ? (
          <div>
            <p className="text-[0.78rem] font-semibold text-bone-muted/70">Through the year</p>
            <ul className="mt-2 grid gap-2">
              {wholeYear.map((moment) => (
                <li key={moment.id}>
                  <MomentLink moment={moment} />
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </section>
  )
}
