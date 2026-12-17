'use client'

import { ImportText } from './ImportText'
import { CreatorBadge, SourceLink } from './SourceCredit'
import { ForecastReview } from './ForecastReview'
import { useRouter } from 'next/navigation'
import { reviewState, nextReview, verdict } from '@/lib/forecasts/reviews'
import Link from 'next/link'
import { bookmarkHref, compareHref, monday, type Span } from '@/lib/forecasts/compare'
import { useEffect, useState, type FormEvent } from 'react'
import { BookOpen, CalendarDays, Check, ExternalLink, Plus, Youtube } from 'lucide-react'
import { changeForecast, recentUploads, type ForecastCommand } from '@/app/(app)/forecasts/actions'
import {
  channelUrl,
  demoChannel,
  coverage,
  forDay,
  periods,
  stamp,
  watch,
  type Bookmark,
  type Channel,
  type Period,
  type Upload,
} from '@/lib/forecasts/model'

const card = 'min-w-0 rounded-2xl border border-border bg-stone-900 p-5 sm:p-6'
const btn =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-stone-700 px-4 py-2 text-sm font-semibold text-bone transition hover:border-leather-300 disabled:opacity-60'
const primary = btn + ' bg-leather-300 !text-stone-950 hover:bg-leather-200'
const field =
  'block mt-1 w-full min-w-0 rounded-xl border border-stone-700 bg-stone-950 px-3 py-2.5 text-base text-bone'
const title = 'font-display text-2xl leading-tight text-bone'
const row = 'flex flex-wrap items-center gap-2'
const label = 'text-sm font-semibold text-bone-muted'
type Draft = { channel?: Channel; upload?: Upload; edit?: Bookmark }
function returnHref(day: string, span: Span) {
  return compareHref(day, span) + (span === 'Week' && monday(day) !== day ? '&rolling=1' : '')
}
function Chips({
  label,
  all,
  value,
  options,
  change,
}: {
  label: string
  all: string
  value: string
  options: string[]
  change: (name: string) => void
}) {
  return (
    <div role="group" aria-label={label} className="flex w-full min-w-0 gap-2 overflow-x-auto pb-1">
      {['', ...options].map((name) => (
        <button
          key={name}
          type="button"
          className={(name === value ? primary : btn) + ' shrink-0'}
          aria-pressed={name === value}
          onClick={() => change(name)}
        >
          {name || all}
        </button>
      ))}
    </div>
  )
}

function ChannelCard({
  item,
  start,
  remove,
  busy,
}: {
  item: Channel
  start: (d: Draft) => void
  remove: () => void
  busy: boolean
}) {
  const [uploads, setUploads] = useState<Awaited<ReturnType<typeof recentUploads>>>()
  const [loading, setLoading] = useState(false)
  async function browse() {
    if (uploads) {
      setUploads(undefined)
      return
    }
    setLoading(true)
    try {
      setUploads(await recentUploads(item.id))
    } catch {
      setUploads({ items: [], error: 'Could not load videos. Try opening YouTube directly.' })
    } finally {
      setLoading(false)
    }
  }
  return (
    <article className={card + ' space-y-4'}>
      <div className={row + ' justify-between'}>
        <div>
          <h3 className={title}>
            <CreatorBadge name={item.name} />
            {item.name}
          </h3>
          {demoChannel(item.channel) ? (
            <p className={label}>Fictional demo astrologer</p>
          ) : (
            <a
              className="inline-flex items-center gap-1 py-2 text-sm text-leather-200"
              href={channelUrl(item.channel)}
              target="_blank"
              rel="noreferrer"
            >
              YouTube · {item.channel} <ExternalLink size={14} />
            </a>
          )}
        </div>
        <button disabled={busy} className={btn} onClick={remove}>
          Unfollow
        </button>
      </div>
      {!demoChannel(item.channel) && (
        <div className={row}>
          <button className={primary} onClick={() => start({ channel: item })}>
            Save a forecast
          </button>
          <button className={btn} disabled={loading} aria-expanded={!!uploads} onClick={browse}>
            {loading ? 'Checking YouTube…' : uploads ? 'Hide videos' : 'Recent uploads'}
          </button>
        </div>
      )}
      {uploads && (
        <div className="grid gap-3" aria-live="polite">
          {uploads.items.length === 0 ? (
            <p>{uploads.error || 'No recent uploads found.'}</p>
          ) : (
            <p className={label}>Recent videos on YouTube</p>
          )}
          {uploads.items.map((u) => (
            <div key={u.video} className={row + ' justify-between border-t border-border pt-3'}>
              <a
                href={watch(u.video)}
                target="_blank"
                rel="noreferrer"
                className="min-w-0 flex-1 text-leather-200 underline"
              >
                {u.title}
              </a>
              <button className={btn} onClick={() => start({ channel: item, upload: u })}>
                Track
              </button>
            </div>
          ))}
        </div>
      )}
    </article>
  )
}

export function ForecastLibrary({
  channels,
  bookmarks,
  today,
  selected,
  initialCreator,
  fromComparison,
  dueOnly,
  oracle,
}: {
  channels: Channel[]
  bookmarks: Bookmark[]
  today: string
  selected?: string
  initialCreator?: string
  fromComparison?: { day: string; span: Span }
  dueOnly: boolean
  oracle: boolean
}) {
  const router = useRouter()
  const [draft, setDraft] = useState<Draft | undefined>(fromComparison ? {} : undefined)
  const [importing, mode] = useState(true)
  const [reading, wait] = useState(false)
  const [tab, setTab] = useState<'saved' | 'following'>('saved')
  const [filter, setFilter] = useState<Period | 'All'>('All')
  const [day, setDay] = useState('')
  const [period, setPeriod] = useState<Period>(
    fromComparison && fromComparison.span !== 'Day' ? fromComparison.span : 'Week',
  )
  const [date, setDate] = useState(fromComparison?.day ?? today)
  const [source, setSource] = useState('')
  const [author, setAuthor] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  useEffect(() => {
    if (!message) return
    const timer = window.setTimeout(() => setMessage(''), 3000)
    return () => window.clearTimeout(timer)
  }, [message])
  const [review, setReview] = useState(selected ?? '')
  const [query, search] = useState(''),
    [creator, choose] = useState(initialCreator ?? ''),
    [state, filterState] = useState(dueOnly ? 'Ready to review' : '')
  function reset() {
    setFilter('All')
    setDay('')
    search('')
    choose('')
    filterState('')
  }
  const [revealed, setRevealed] = useState('')
  const [focus, setFocus] = useState(selected)
  const edit = draft?.edit
  const authors = channels.filter((c) => !demoChannel(c.channel))
  if (edit?.channel && !demoChannel(edit.channel) && !authors.some((c) => c.channel === edit.channel))
    authors.push({ id: edit.id, name: edit.astrologer, channel: edit.channel })
  const span = coverage(date, period)
  const scoped = day ? forDay(bookmarks, day) : bookmarks
  const visible = scoped.filter(
    (b) =>
      (filter === 'All' || b.cadence === filter) &&
      (!creator || creator === b.astrologer) &&
      (!state ||
        (state === 'Ready to review'
          ? ['Overdue', 'Due today'].includes(reviewState(b, today))
          : reviewState(b, today) === state)) &&
      [b.astrologer, b.title, b.note, b.channel].join(' ').toLowerCase().includes(query.trim().toLowerCase()),
  )
  const ordered = [...visible].sort((a, b) => Number(b.id === focus) - Number(a.id === focus))
  function top() {
    window.scrollTo({ top: 0 })
    setError('')
    setMessage('')
  }
  function start(d: Draft) {
    mode(d.edit ? d.edit.origin === 'import' : !d.upload)
    setDraft(d)
    setSource(d.channel?.channel ?? d.edit?.channel ?? '')
    setAuthor(d.channel?.name ?? d.edit?.astrologer ?? '')
    setPeriod(d.edit?.cadence ?? 'Week')
    setDate(d.edit?.starts ?? today)
    top()
  }
  async function run(c: ForecastCommand, success: string) {
    if (busy) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const problem = await changeForecast(c)
      if (problem) {
        setError(problem)
        return
      }
      if (c.op === 'save') {
        if (fromComparison) {
          router.replace(returnHref(c.day, c.cadence))
          return
        }
        setDraft(undefined)
        setTab('saved')
        reset()
        setFocus(c.id)
        top()
      }

      setMessage(success)
    } catch {
      setError('Could not confirm the change. Check your connection and retry.')
    } finally {
      setBusy(false)
    }
  }
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const value = (k: string) => String(form.get(k) ?? '')
    void run(
      {
        op: 'save',
        id: edit?.id,
        title: value('title'),
        link: value('link'),
        stamp: value('stamp'),
        channel: source,
        astrologer: author,
        cadence: period,
        day: date,
        revisit: value('revisit'),
        note: value('note'),
        origin: importing ? 'import' : 'note',
      },
      'Forecast saved.',
    )
  }

  return (
    <div className="mx-auto grid max-w-5xl gap-5 px-1 py-4 text-bone [overflow-wrap:anywhere] sm:p-6">
      <header className="rounded-3xl border border-leather-400/25 bg-gradient-to-br from-leather-500/20 via-stone-900 to-moss-500/10 p-6 sm:p-9">
        <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-leather-200">
          <CalendarDays size={18} /> Your calendar · {today}
        </div>
        <h1 className="font-display text-4xl sm:text-5xl">Forecasts</h1>
        <p className="mb-5 mt-3 max-w-xl leading-7 text-bone-muted">
          Import a forecast or save a video. Keep the astrologer’s work and your reflections together.
        </p>
        {!draft && (
          <div className={row}>
            <button className={primary} onClick={() => start({})}>
              <Plus size={17} /> Import or save a forecast
            </button>
            <button
              className={btn}
              onClick={() => {
                setTab('following')
                top()
              }}
            >
              Follow an astrologer
            </button>
            <Link className={btn} href="/forecasts/compare">
              Forecast Intelligence →
            </Link>
            <Link className={btn} href="/insights">
              Insights →
            </Link>
          </div>
        )}
      </header>
      {(error || message) && (
        <div
          className="sticky top-3 z-10 rounded-xl border border-border bg-stone-850 p-3"
          role={error ? 'alert' : 'status'}
        >
          {error || message}
        </div>
      )}
      {draft ? (
        <form key={edit?.id ?? 'new'} onSubmit={save} className={card + ' grid gap-5'}>
          <h2 className={title}>{edit ? 'Edit forecast' : 'Add a forecast'}</h2>
          {!edit && (
            <div className={row}>
              <button
                type="button"
                disabled={reading}
                aria-pressed={importing}
                className={importing ? primary : btn}
                onClick={() => mode(true)}
              >
                Upload or paste
              </button>
              <button
                type="button"
                disabled={reading}
                aria-pressed={!importing}
                className={!importing ? primary : btn}
                onClick={() => mode(false)}
              >
                YouTube bookmark
              </button>
            </div>
          )}
          <fieldset disabled={busy} className="grid min-w-0 gap-4 sm:grid-cols-2">
            <div hidden={!importing} className="sm:col-span-2">
              <fieldset disabled={!importing} className="min-w-0">
                <ImportText initial={edit?.origin === 'import' ? edit.note : ''} pending={wait} />
              </fieldset>
            </div>
            {!!authors.length && (
              <div className="grid min-w-0 gap-2 sm:col-span-2">
                <span className={label}>Choose a channel</span>
                <div role="group" aria-label="Choose a channel" className="flex gap-2 overflow-x-auto pb-1">
                  {[{ id: '', channel: '', name: 'Other astrologer' }, ...authors].map((c) => (
                    <button
                      type="button"
                      key={c.id}
                      className={(source === c.channel ? primary : btn) + ' shrink-0'}
                      aria-pressed={source === c.channel}
                      onClick={() => {
                        if (source !== c.channel) {
                          setSource(c.channel)
                          setAuthor(c.channel ? c.name : '')
                        }
                      }}
                    >
                      {c.channel && <CreatorBadge name={c.name} />}
                      <span className="text-left">
                        {c.name}
                        {c.channel && <span className="block text-xs">{c.channel}</span>}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
            <label className={label}>
              Astrologer or show
              <input
                className={field}
                required
                maxLength={100}
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
              />
            </label>
            <label className={label}>
              {importing ? 'Original source URL (optional)' : 'YouTube video URL'}
              <input
                className={field}
                name="link"
                type="url"
                required={!importing}
                placeholder="https://…"
                defaultValue={
                  edit
                    ? edit.video
                      ? watch(edit.video)
                      : (edit.source_url ?? '')
                    : draft.upload
                      ? watch(draft.upload.video)
                      : ''
                }
              />
            </label>
            <label className={label}>
              YouTube time (optional)
              <input
                className={field}
                name="stamp"
                placeholder="1:23:47 or use the time in the URL"
                defaultValue={edit ? stamp(edit.seconds) : ''}
              />
            </label>
            <label className={label + ' sm:col-span-2'}>
              Forecast title
              <input
                required
                maxLength={180}
                name="title"
                className={field}
                defaultValue={edit?.title ?? draft.upload?.title}
              />
            </label>
            <div className={label}>
              Timeframe
              <div
                role="group"
                aria-label="Timeframe"
                className="mt-1 grid grid-cols-3 rounded-xl border border-stone-700 bg-stone-950 p-1"
              >
                {periods.map((p) => (
                  <button
                    key={p}
                    type="button"
                    aria-pressed={period === p}
                    className="min-h-11 rounded-lg text-sm aria-pressed:bg-leather-300 aria-pressed:text-stone-950"
                    onClick={() => setPeriod(p)}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
            <label className={label}>
              {period === 'Week' ? 'First day' : 'Any date in the forecast ' + period.toLowerCase()}
              <input
                required
                type="date"
                className={field}
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </label>
            <div className="self-center text-leather-200">
              {span && (
                <>
                  Covers {span.starts} through {span.ends}
                </>
              )}
            </div>
            <label className={label}>
              Revisit on Today and Insights (optional)
              <input name="revisit" type="date" className={field} defaultValue={edit?.revisit ?? ''} />
            </label>
            <label hidden={importing} className={label + ' sm:col-span-2'}>
              Private note · excluded from AI and pattern counts
              <textarea
                className={field}
                rows={3}
                name="note"
                disabled={importing}
                maxLength={4000}
                defaultValue={edit?.origin === 'import' ? '' : edit?.note}
                placeholder="What stood out? Add #work or #relationships to compare themes across forecasts."
              />
            </label>
          </fieldset>
          <div className={row}>
            <button disabled={busy || reading} className={primary}>
              {busy ? 'Saving…' : 'Save forecast'}
            </button>
            <button
              type="button"
              disabled={busy}
              className={btn}
              onClick={() => {
                if (fromComparison) {
                  router.replace(returnHref(fromComparison.day, fromComparison.span))
                  return
                }
                setDraft(undefined)
                top()
              }}
            >
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <>
          <div className={row}>
            <button
              className={tab === 'saved' ? primary : btn}
              aria-pressed={tab === 'saved'}
              onClick={() => setTab('saved')}
            >
              Saved · {bookmarks.length}
            </button>
            <button
              className={tab === 'following' ? primary : btn}
              aria-pressed={tab === 'following'}
              onClick={() => setTab('following')}
            >
              Following · {channels.length}
            </button>
          </div>
          {tab === 'following' ? (
            <>
              <form
                key={channels.length}
                className={card + ' grid gap-4'}
                onSubmit={async (e) => {
                  e.preventDefault()
                  const form = e.currentTarget,
                    data = new FormData(form)
                  await run(
                    { op: 'follow', name: String(data.get('name')), url: String(data.get('url')) },
                    'Channel followed in Kairos.',
                  )
                }}
              >
                <h2 className={title}>Follow on Kairos</h2>
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className={label}>
                    Astrologer or channel name
                    <input name="name" required maxLength={100} className={field} />
                  </label>
                  <label className={label}>
                    YouTube @handle or channel URL
                    <input name="url" required className={field} placeholder="@channel" />
                  </label>
                </div>
                <div className={row}>
                  <button disabled={busy} className={primary}>
                    Follow channel
                  </button>
                  <span className={label}>Your YouTube subscriptions stay the same.</span>
                </div>
              </form>
              {channels.map((item) => (
                <ChannelCard
                  key={item.id}
                  item={item}
                  busy={busy}
                  start={start}
                  remove={() => {
                    if (confirm('Unfollow ' + item.name + '? Your saved forecasts and notes will stay.'))
                      void run({ op: 'unfollow', id: item.id }, 'Unfollowed.')
                  }}
                />
              ))}
            </>
          ) : (
            <>
              {bookmarks.length > 0 && (
                <div className={row}>
                  <input
                    className={field + ' !mt-0 sm:!w-56'}
                    type="search"
                    placeholder="Title, creator or #theme"
                    aria-label="Search forecasts"
                    value={query}
                    onChange={(e) => search(e.target.value)}
                  />
                  <Chips
                    label="Astrologer"
                    all="All astrologers"
                    value={creator}
                    change={choose}
                    options={[...new Set(bookmarks.map((b) => b.astrologer))].sort()}
                  />
                  <Chips
                    label="Review status"
                    all="All statuses"
                    value={state}
                    change={filterState}
                    options={[
                      'Ready to review',
                      'Active',
                      'Upcoming',
                      'Due today',
                      'Overdue',
                      'Scheduled',
                      'Reviewed',
                    ]}
                  />
                  <button className={btn} onClick={reset}>
                    Clear filters
                  </button>
                  {(['All', ...periods] as const).map((p) => (
                    <button
                      key={p}
                      className={filter === p ? primary : btn}
                      aria-pressed={filter === p}
                      onClick={() => setFilter(p)}
                    >
                      {p}
                    </button>
                  ))}
                  <input
                    aria-label="Filter by coverage, revisit or review date"
                    type="date"
                    className={field + ' !mt-0 !w-auto max-w-full'}
                    value={day}
                    onChange={(e) => setDay(e.target.value)}
                  />
                  <button className={btn} onClick={() => setDay(day ? '' : today)}>
                    {day ? 'Clear date' : 'Today'}
                  </button>
                </div>
              )}
              {!ordered.length && (
                <section className={card + ' space-y-3'}>
                  <h2 className={title}>
                    {bookmarks.length ? 'No matching forecasts' : 'Which forecast stayed with you?'}
                  </h2>
                  <p className="text-bone-muted">
                    {bookmarks.length
                      ? 'Clear filters or try another creator, theme or date.'
                      : 'Upload or paste a forecast, or save a video for the dates it covers.'}
                  </p>
                </section>
              )}
              {ordered.map((b) => (
                <article className={card + ' grid gap-4 scroll-mt-20'} key={b.id} id={'forecast-' + b.id}>
                  <div className={row + ' text-sm text-leather-200'}>
                    {b.cadence} · {b.starts} – {b.ends}
                    {b.revisit && <span> · Revisit {b.revisit}</span>}
                    {b.watched && (
                      <span className={row}>
                        <Check size={16} /> Watched
                      </span>
                    )}
                  </div>
                  <h2 className={title}>{b.title}</h2>
                  {b.origin === 'import' && (
                    <details>
                      <summary className="cursor-pointer text-moss-200">Read imported forecast</summary>
                      <p className="mt-2 max-h-72 overflow-auto whitespace-pre-wrap text-sm">{b.note}</p>
                    </details>
                  )}
                  <p className="text-sm text-moss-200">
                    {reviewState(b, today)}
                    {nextReview(b) ? ' · Review ' + nextReview(b) : ''}
                    {b.outcome ? ' · ' + verdict[b.outcome] : ''}
                  </p>
                  <Link className="text-leather-200 underline" prefetch={false} href={bookmarkHref(b)}>
                    Compare this {b.cadence.toLowerCase()} with my chart and other forecasts →
                  </Link>
                  <Link
                    href={'/insights/connections?focus=forecast:' + b.id}
                    className="inline-block py-2 text-moss-200 underline"
                  >
                    Explore connections →
                  </Link>
                  {b.forecast_links.length > 0 && (
                    <div className={row}>
                      {b.forecast_links.map((l, i) => (
                        <Link
                          key={l.id}
                          className={btn}
                          href={
                            l.kind === 'pattern'
                              ? '/insights/map#pattern-' + encodeURIComponent(l.target)
                              : '/insights/mind-map?connection=' + l.id
                          }
                        >
                          {l.kind === 'pattern'
                            ? 'Pattern ' + (i + 1)
                            : 'Mind map · ' +
                              l.target.slice(l.target.indexOf(':') + 1).replace(/-/g, ' ')}{' '}
                          →
                        </Link>
                      ))}
                    </div>
                  )}
                  <CreatorBadge name={b.astrologer} />
                  {b.channel && !demoChannel(b.channel) ? (
                    <a
                      className="w-fit text-moss-200 underline"
                      href={channelUrl(b.channel)}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {b.astrologer} · Visit channel ↗
                    </a>
                  ) : (
                    <p>{b.astrologer}</p>
                  )}
                  <div className={row}>
                    {!b.video ? (
                      <SourceLink source={b} />
                    ) : demoChannel(b.channel) ? (
                      <span className={label}>Fictional demo · no video</span>
                    ) : (
                      <a
                        href={watch(b.video, b.seconds)}
                        target="_blank"
                        rel="noreferrer"
                        className={primary}
                      >
                        <Youtube size={18} /> Watch on YouTube {b.seconds ? 'at ' + stamp(b.seconds) : ''}
                      </a>
                    )}
                    {b.video && (
                      <button
                        disabled={busy}
                        className={btn}
                        onClick={() =>
                          run({ op: 'watch', id: b.id, watched: !b.watched }, 'Watch status updated.')
                        }
                      >
                        {b.watched ? 'Mark unwatched' : 'Mark watched'}
                      </button>
                    )}
                    <button
                      className={btn}
                      onClick={() => {
                        setReview(review === b.id ? '' : b.id)
                        setRevealed('')
                      }}
                    >
                      <BookOpen size={16} />
                      {review === b.id
                        ? 'Close reflection'
                        : b.reflection || b.outcome
                          ? 'Review notes'
                          : 'Review forecast'}
                    </button>
                  </div>
                  {review === b.id && (
                    <div className="grid gap-3">
                      <ForecastReview
                        source={b}
                        onSave={() => {
                          setRevealed(b.id)
                          if (state || day) {
                            filterState('')
                            setDay('')
                            setFocus(b.id)
                          }
                        }}
                      />
                      <button className={btn} onClick={() => setRevealed(revealed === b.id ? '' : b.id)}>
                        {revealed === b.id ? 'Hide saved text' : 'Just reveal'}
                      </button>
                      {revealed === b.id && (
                        <p className="whitespace-pre-wrap border-l-2 border-leather-300 pl-3 [overflow-wrap:anywhere]">
                          {b.note || 'No text saved.'}
                        </p>
                      )}
                    </div>
                  )}
                  <div className={row}>
                    {!demoChannel(b.channel) && (
                      <button className={btn} disabled={busy} onClick={() => start({ edit: b })}>
                        Edit
                      </button>
                    )}
                    <button
                      className={btn}
                      disabled={busy}
                      onClick={() => {
                        if (
                          confirm('Delete this bookmark, its private notes, review history and connections?')
                        )
                          void run({ op: 'remove', id: b.id }, 'Bookmark deleted.')
                      }}
                    >
                      Delete
                    </button>
                  </div>
                </article>
              ))}
              {oracle && !!bookmarks.length && (
                <p className="text-sm text-bone-muted">
                  To connect a forecast, open a reading in{' '}
                  <Link className="underline" href="/insights/map">
                    Patterns
                  </Link>{' '}
                  or select a star in{' '}
                  <Link className="underline" href="/insights/mind-map">
                    Mind map
                  </Link>{' '}
                  with Stelloquy access. Only your chosen references appear there.
                </p>
              )}
            </>
          )}
        </>
      )}
    </div>
  )
}
