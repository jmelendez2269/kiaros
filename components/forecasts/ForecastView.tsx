'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { embedUrl, formatTimestamp, parseTimestamp, watchUrl } from '@/lib/forecasts/youtube'

export interface ForecastViewMoment {
  id: string
  startSeconds: number
  /** The topic, in the astrologer's framing (or the member's own words). */
  title: string
  /** The astrologer's take, credited to them; null for the member's own moments. */
  take: string | null
  /** Our name for the sky event the topic is about, when it differs from the title. */
  eventTitle: string | null
  when: string
  /** A theme they gave no timing for, across the whole year. */
  wholeYear: boolean
  chartNote: string | null
  source: 'reading' | 'member'
}

export interface ForecastViewProps {
  forecast: {
    id: string
    videoId: string
    title: string
    channelName: string
    channelUrl: string | null
    planYear: number
    notes: string | null
    readAt: string | null
    showOnCalendar: boolean
  }
  moments: ForecastViewMoment[]
  /** A gentle line about a sign-by-sign video and the member's own signs. */
  signLine: string | null
  yearOptions: number[]
  initialStart: number
}

const ERROR_CLASS = 'rounded-2xl border border-red-500/30 bg-red-950/25 p-4 text-sm text-red-100'
const INPUT_CLASS =
  'w-full rounded-xl border border-border/80 bg-stone-950/70 px-4 py-3 text-bone placeholder:text-bone-muted/45 focus:outline-none focus:ring-2 focus:ring-leather-400'
const PRIMARY_BUTTON =
  'rounded-2xl border border-leather-400/50 bg-leather-500/35 px-5 py-3 text-sm font-semibold text-bone disabled:opacity-50'
const QUIET_BUTTON =
  'inline-flex min-h-11 items-center rounded-full border border-border/70 px-4 text-sm text-bone-muted transition-colors hover:border-leather-400/45 hover:text-bone disabled:opacity-50'

async function send(url: string, method: string, body?: unknown): Promise<{ ok: true; data: unknown } | { ok: false; error: string }> {
  try {
    const res = await fetch(url, {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    const json = (await res.json().catch(() => null)) as { success?: boolean; data?: unknown; error?: string } | null
    if (!res.ok || !json?.success) return { ok: false, error: json?.error ?? 'Something went wrong. Please try again.' }
    return { ok: true, data: json.data }
  } catch {
    return { ok: false, error: "We couldn't reach Kiaros. Check your connection and try again." }
  }
}

export function ForecastView({ forecast, moments, signLine, yearOptions, initialStart }: ForecastViewProps) {
  const router = useRouter()
  const playerRef = useRef<HTMLDivElement>(null)
  const [player, setPlayer] = useState({ start: initialStart, autoplay: false, key: 0 })
  const [onCalendar, setOnCalendar] = useState(forecast.showOnCalendar)
  const hasTopics = moments.length > 0
  // Once read, the topics rest as a summary card; open it to edit or read again.
  const [expanded, setExpanded] = useState(false)
  const [readerOpen, setReaderOpen] = useState(!hasTopics)
  const datedCount = moments.filter((m) => !m.wholeYear).length
  const memberCount = moments.filter((m) => m.source === 'member').length

  function playFrom(seconds: number) {
    setPlayer((p) => ({ start: seconds, autoplay: true, key: p.key + 1 }))
    playerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const youtubeLink = watchUrl(forecast.videoId)

  return (
    <div className="grid gap-6">
      {/* The video, and who made it */}
      <section className="shell-panel grid gap-5 px-5 py-5 md:px-7 md:py-6" ref={playerRef}>
        <div className="aspect-video w-full overflow-hidden rounded-2xl bg-stone-950">
          <iframe
            key={player.key}
            src={embedUrl(forecast.videoId, player.start, player.autoplay)}
            title={`${forecast.title}, by ${forecast.channelName}`}
            className="h-full w-full"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            referrerPolicy="strict-origin-when-cross-origin"
            allowFullScreen
          />
        </div>
        <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div className="min-w-0">
            <h1 className="font-serif text-2xl text-bone md:text-3xl">{forecast.title}</h1>
            <p className="mt-1 text-sm text-bone-muted">
              A forecast by{' '}
              {forecast.channelUrl ? (
                <a href={forecast.channelUrl} target="_blank" rel="noopener noreferrer" className="font-medium text-bone underline decoration-leather-400/60 underline-offset-4 hover:decoration-leather-300">
                  {forecast.channelName}
                </a>
              ) : (
                <span className="font-medium text-bone">{forecast.channelName}</span>
              )}
              . Kiaros keeps the gist of their take on each topic; their full reading is in the video.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <a href={youtubeLink} target="_blank" rel="noopener noreferrer" className={QUIET_BUTTON}>
              Watch on YouTube ↗
            </a>
            {forecast.channelUrl ? (
              <a href={`${forecast.channelUrl}?sub_confirmation=1`} target="_blank" rel="noopener noreferrer" className={QUIET_BUTTON}>
                Subscribe to {forecast.channelName} ↗
              </a>
            ) : null}
          </div>
        </div>
        {signLine ? <p className="rounded-xl bg-stone-950/60 p-3 text-sm text-bone-muted">{signLine}</p> : null}
      </section>

      {/* Topics: a summary card once read, opened to edit or read again */}
      <section className="shell-panel px-5 py-5 md:px-7 md:py-6" aria-labelledby="topics-title">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h2 id="topics-title" className="text-lg font-semibold text-bone">
            {forecast.channelName}&apos;s {forecast.planYear}, through your chart
          </h2>
          {hasTopics ? (
            <CalendarToggle
              forecastId={forecast.id}
              initial={forecast.showOnCalendar}
              onChanged={(next) => {
                setOnCalendar(next)
                router.refresh()
              }}
            />
          ) : null}
        </div>
        {!onCalendar ? (
          <p role="status" className="mt-3 rounded-xl bg-stone-950/60 p-3 text-sm text-bone-muted">
            Hidden from your calendar and Today. Turn &ldquo;On my calendar&rdquo; back on to bring these topics back.
          </p>
        ) : null}

        {hasTopics ? (
          <>
            <p className="mt-2 text-sm leading-6 text-bone-muted">
              <span className="font-semibold text-bone">{moments.length}</span> {moments.length === 1 ? 'topic' : 'topics'}
              {datedCount > 0 ? ` · ${datedCount} pinned to dates` : ''}
              {moments.length - datedCount > 0 ? ` · ${moments.length - datedCount} through the year` : ''}
              {memberCount > 0 ? ` · ${memberCount} marked by you` : ''}
            </p>

            {!expanded ? (
              <ul className={`mt-4 grid gap-2 transition-opacity duration-500 ${onCalendar ? 'opacity-100' : 'opacity-50'}`}>
                {moments.slice(0, 3).map((moment) => (
                  <li key={moment.id} className="flex items-center gap-3 rounded-2xl border border-border/60 bg-stone-950/40 px-4 py-3">
                    <button
                      type="button"
                      onClick={() => playFrom(moment.startSeconds)}
                      className="shrink-0 rounded-full border border-leather-400/50 bg-leather-500/20 px-3 py-1 text-xs font-semibold text-bone hover:bg-leather-500/35"
                      aria-label={`Play from ${formatTimestamp(moment.startSeconds)}: ${moment.title}`}
                    >
                      ▶ {formatTimestamp(moment.startSeconds)}
                    </button>
                    <span className="min-w-0 truncate text-sm text-bone">{moment.title}</span>
                    <span className="ml-auto hidden shrink-0 text-xs text-bone-muted/70 sm:inline">{moment.when}</span>
                  </li>
                ))}
                {moments.length > 3 ? (
                  <li className="px-1 text-xs text-bone-muted/70">and {moments.length - 3} more</li>
                ) : null}
              </ul>
            ) : (
              <ol className={`mt-4 grid gap-2 transition-opacity duration-500 ${onCalendar ? 'opacity-100' : 'opacity-50'}`}>
                {moments.map((moment) => (
                  <MomentRow
                    key={moment.id}
                    forecastId={forecast.id}
                    channelName={forecast.channelName}
                    moment={moment}
                    onPlay={playFrom}
                    onChanged={() => router.refresh()}
                  />
                ))}
              </ol>
            )}

            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" onClick={() => setExpanded((e) => !e)} className={QUIET_BUTTON} aria-expanded={expanded}>
                {expanded ? 'Close the topics' : 'Show all topics'}
              </button>
              <button type="button" onClick={() => setReaderOpen((o) => !o)} className={QUIET_BUTTON} aria-expanded={readerOpen}>
                {readerOpen ? 'Close' : 'Read the transcript again'}
              </button>
              <a href={`/year/forecasts?year=${forecast.planYear}#timeline`} className={QUIET_BUTTON}>
                See them across your {forecast.planYear} →
              </a>
            </div>
          </>
        ) : (
          <p className="mt-2 text-sm leading-6 text-bone-muted">
            {forecast.readAt
              ? `We didn't find topics about ${forecast.planYear} in the transcript. Try it again, or mark moments yourself below.`
              : `Paste the transcript and Kiaros will note each topic ${forecast.channelName} covers, with the gist of their take, through your chart.`}
          </p>
        )}

        {readerOpen ? (
          <TranscriptReader
            forecastId={forecast.id}
            channelName={forecast.channelName}
            planYear={forecast.planYear}
            hasRead={Boolean(forecast.readAt)}
            onRead={() => {
              setReaderOpen(false)
              setExpanded(false)
              router.refresh()
            }}
          />
        ) : null}

        {expanded || !hasTopics ? (
          <OwnMomentForm forecastId={forecast.id} planYear={forecast.planYear} onAdded={() => router.refresh()} />
        ) : null}
      </section>

      <NotesAndYear forecast={forecast} yearOptions={yearOptions} onSaved={() => router.refresh()} />
    </div>
  )
}

function MomentRow({
  forecastId,
  channelName,
  moment,
  onPlay,
  onChanged,
}: {
  forecastId: string
  channelName: string
  moment: ForecastViewMoment
  onPlay: (seconds: number) => void
  onChanged: () => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function remove() {
    setBusy(true)
    setError(null)
    const result = await send(`/api/forecasts/${forecastId}/moments/${moment.id}`, 'DELETE')
    setBusy(false)
    if (!result.ok) setError(result.error)
    else onChanged()
  }

  return (
    <li className="grid gap-2 rounded-2xl border border-border/60 bg-stone-950/40 p-4 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:items-start sm:gap-4">
      <button
        type="button"
        onClick={() => onPlay(moment.startSeconds)}
        className="inline-flex min-h-11 items-center gap-2 self-start rounded-full border border-leather-400/50 bg-leather-500/20 px-4 text-sm font-semibold text-bone hover:bg-leather-500/35"
        aria-label={`Play from ${formatTimestamp(moment.startSeconds)}: ${moment.title}`}
      >
        ▶ {formatTimestamp(moment.startSeconds)}
      </button>
      <div className="min-w-0">
        <p className="font-medium text-bone">{moment.title}</p>
        <p className="text-xs text-bone-muted/70">
          {moment.when}
          {moment.eventTitle ? ` · ${moment.eventTitle}` : ''}
          {moment.source === 'member' ? ' · marked by you' : ''}
        </p>
        {moment.take ? (
          <p className="mt-2 text-sm leading-6 text-bone">
            <span className="font-semibold text-leather-300">{channelName}&apos;s take: </span>
            {moment.take}
          </p>
        ) : null}
        {moment.chartNote ? (
          <p className="mt-1 text-sm leading-6 text-bone-muted">
            <span className="font-semibold text-bone-muted">In your chart: </span>
            {moment.chartNote}
          </p>
        ) : null}
        {error ? <p role="alert" className={`mt-2 ${ERROR_CLASS}`}>{error}</p> : null}
      </div>
      <button type="button" onClick={remove} disabled={busy} className="self-start text-xs text-bone-muted/70 hover:text-bone" aria-label={`Remove ${moment.title}`}>
        {busy ? 'Removing…' : 'Remove'}
      </button>
    </li>
  )
}

function CalendarToggle({
  forecastId,
  initial,
  onChanged,
}: {
  forecastId: string
  initial: boolean
  onChanged: (next: boolean) => void
}) {
  const [on, setOn] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function toggle() {
    const next = !on
    setBusy(true)
    setError(null)
    const result = await send(`/api/forecasts/${forecastId}`, 'PATCH', { showOnCalendar: next })
    setBusy(false)
    if (!result.ok) {
      setError(result.error)
      return
    }
    setOn(next)
    onChanged(next)
  }

  return (
    <div className="grid justify-items-end gap-1">
      <button
        type="button"
        role="switch"
        aria-checked={on}
        onClick={toggle}
        disabled={busy}
        className="inline-flex min-h-11 items-center gap-3 rounded-full border border-border/70 px-4 text-sm text-bone transition-colors hover:border-leather-400/45 disabled:opacity-50"
      >
        <span
          aria-hidden="true"
          className={`relative h-5 w-9 rounded-full transition-colors ${on ? 'bg-leather-400' : 'bg-stone-700'}`}
        >
          <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-bone transition-all ${on ? 'left-[1.125rem]' : 'left-0.5'}`} />
        </span>
        On my calendar
      </button>
      {error ? <p role="alert" className="text-xs text-red-200">{error}</p> : null}
    </div>
  )
}

function TranscriptReader({
  forecastId,
  channelName,
  planYear,
  hasRead,
  onRead,
}: {
  forecastId: string
  channelName: string
  planYear: number
  hasRead: boolean
  /** After a reading: the card closes the reader, then the member is taken to their year. */
  onRead: () => void
}) {
  const router = useRouter()
  const timelineHref = `/year/forecasts?year=${planYear}&read=${forecastId}#timeline`
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function read() {
    if (!text.trim() || busy) return
    setBusy(true)
    setError(null)
    const result = await send(`/api/forecasts/${forecastId}/reading`, 'POST', { transcript: text })
    setBusy(false)
    if (!result.ok) {
      setError(result.error)
      return
    }
    const data = result.data as { moments: unknown[]; unreadTail: boolean }
    setText('')
    onRead()
    // Take the member to watch the topics land in their year.
    if (data.moments.length > 0) router.push(data.unreadTail ? timelineHref.replace('#timeline', '&long=1#timeline') : timelineHref)
  }

  return (
    <div className="mt-5 grid gap-3 rounded-2xl border border-border/60 bg-stone-950/40 p-4">
      <p className="text-sm leading-6 text-bone-muted">
        On YouTube, open the video&apos;s description and choose <span className="text-bone">Show transcript</span>. Select all of it,
        times included, and paste it here. Kiaros reads it once to note each topic {channelName} covers and the gist of their take,
        then lets it go: the transcript itself isn&apos;t kept. Their full reading stays in their video, one press of play away, and
        only you see this forecast.
      </p>
      <label htmlFor="forecast-transcript" className="sr-only">
        Transcript
      </label>
      <textarea
        id="forecast-transcript"
        rows={8}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={'0:00\nWelcome back…\n0:12\n…'}
        className={`${INPUT_CLASS} font-mono text-sm`}
      />
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={read} disabled={busy || !text.trim()} className={PRIMARY_BUTTON}>
          {busy ? 'Reading… this takes up to a minute' : hasRead ? 'Read again' : 'Find the topics'}
        </button>
        {hasRead ? <span className="text-xs text-bone-muted/70">Reading again replaces the topics Kiaros found. Yours stay.</span> : null}
      </div>
      {error ? <p role="alert" className={ERROR_CLASS}>{error}</p> : null}
    </div>
  )
}

function OwnMomentForm({ forecastId, planYear, onAdded }: { forecastId: string; planYear: number; onAdded: () => void }) {
  const [time, setTime] = useState('')
  const [title, setTitle] = useState('')
  const [date, setDate] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function add(event: React.FormEvent) {
    event.preventDefault()
    const startSeconds = parseTimestamp(time)
    if (startSeconds === null) {
      setError('Add the time in the video, like 14:32 or 1:02:03.')
      return
    }
    setBusy(true)
    setError(null)
    const result = await send(`/api/forecasts/${forecastId}/moments`, 'POST', { startSeconds, title, date })
    setBusy(false)
    if (!result.ok) {
      setError(result.error)
      return
    }
    setTime('')
    setTitle('')
    setDate('')
    onAdded()
  }

  return (
    <section className="shell-panel px-5 py-5 md:px-7 md:py-6">
      <h2 className="text-lg font-semibold text-bone">Mark a moment yourself</h2>
      <p className="mt-1 text-sm leading-6 text-bone-muted">For a part of the video you want to come back to on a certain day.</p>
      <form onSubmit={add} className="mt-4 grid gap-3 sm:grid-cols-[8rem_minmax(0,1fr)_11rem_auto] sm:items-end">
        <label className="grid gap-1 text-sm text-bone">
          Time
          <input value={time} onChange={(e) => setTime(e.target.value)} placeholder="14:32" inputMode="numeric" className={INPUT_CLASS} />
        </label>
        <label className="grid gap-1 text-sm text-bone">
          What it&apos;s about
          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder="In your own words" className={INPUT_CLASS} />
        </label>
        <label className="grid gap-1 text-sm text-bone">
          Day
          <input
            type="date"
            value={date}
            min={`${planYear}-01-01`}
            max={`${planYear}-12-31`}
            onChange={(e) => setDate(e.target.value)}
            className={INPUT_CLASS}
          />
        </label>
        <button type="submit" disabled={busy || !time || !title.trim() || !date} className={PRIMARY_BUTTON}>
          {busy ? 'Adding…' : 'Add'}
        </button>
      </form>
      {error ? <p role="alert" className={`mt-3 ${ERROR_CLASS}`}>{error}</p> : null}
    </section>
  )
}

function NotesAndYear({
  forecast,
  yearOptions,
  onSaved,
}: {
  forecast: ForecastViewProps['forecast']
  yearOptions: number[]
  onSaved: () => void
}) {
  const router = useRouter()
  const [notes, setNotes] = useState(forecast.notes ?? '')
  const [year, setYear] = useState(forecast.planYear)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  async function save() {
    setBusy(true)
    setError(null)
    setSaved(false)
    const result = await send(`/api/forecasts/${forecast.id}`, 'PATCH', { notes, planYear: year })
    setBusy(false)
    if (!result.ok) {
      setError(result.error)
      return
    }
    setSaved(true)
    window.setTimeout(() => setSaved(false), 2500)
    onSaved()
  }

  async function unfollow() {
    if (!window.confirm(`Stop following "${forecast.title}"? Its moments leave your calendar too.`)) return
    setBusy(true)
    setError(null)
    const result = await send(`/api/forecasts/${forecast.id}`, 'DELETE')
    setBusy(false)
    if (!result.ok) {
      setError(result.error)
      return
    }
    router.push('/year/forecasts')
    router.refresh()
  }

  return (
    <section className="shell-panel px-5 py-5 md:px-7 md:py-6">
      <h2 className="text-lg font-semibold text-bone">Your notes</h2>
      <p className="mt-1 text-sm leading-6 text-bone-muted">What stayed with you from this forecast. Only you see these.</p>
      <label htmlFor="forecast-notes" className="sr-only">
        Notes
      </label>
      <textarea id="forecast-notes" rows={4} maxLength={4000} value={notes} onChange={(e) => setNotes(e.target.value)} className={`mt-3 ${INPUT_CLASS}`} />
      <div className="mt-3 flex flex-wrap items-end gap-3">
        <label className="grid gap-1 text-sm text-bone">
          The year it&apos;s for
          <select value={year} onChange={(e) => setYear(Number(e.target.value))} className={INPUT_CLASS}>
            {yearOptions.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </label>
        <button type="button" onClick={save} disabled={busy} className={PRIMARY_BUTTON}>
          {busy ? 'Saving…' : 'Save'}
        </button>
        <span role="status" aria-live="polite" className="text-sm text-bone">
          {saved ? (
            <>
              <span aria-hidden="true" className="forecast-saved mr-1 text-leather-300">
                ✓
              </span>
              Saved
            </>
          ) : null}
        </span>
        <button type="button" onClick={unfollow} disabled={busy} className={`${QUIET_BUTTON} sm:ml-auto`}>
          Stop following
        </button>
      </div>
      {year !== forecast.planYear ? (
        <p className="mt-2 text-xs text-bone-muted/70">After changing the year, read the transcript again to find that year&apos;s moments.</p>
      ) : null}
      {error ? <p role="alert" className={`mt-3 ${ERROR_CLASS}`}>{error}</p> : null}
    </section>
  )
}
