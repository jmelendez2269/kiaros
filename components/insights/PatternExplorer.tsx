'use client'
import { ESTABLISHED_PATTERN_MIN_SAMPLE } from '@/lib/journal/pattern-discoveries'
import Link from 'next/link'
import { useState, useEffect, useRef, type ReactNode } from 'react'
import {
  Palette,
  Heart,
  BriefcaseBusiness,
  Shield,
  Sun,
  Moon,
  NotebookPen,
  MessageCircle,
  Activity,
  Search,
  ChevronDown,
  CalendarPlus,
  Settings2,
} from 'lucide-react'
import { PatternConstellations, PatternYearStrips, YearStrip, StripLegend } from './PatternSky'
import { patternTitle, patternGlyph, TYPE_COLOR } from '@/lib/insights/pattern-sky'
import { pretty } from '@/lib/insights/memories'
import {
  categories,
  findRecords,
  meaning,
  calendarFile,
  type RecordCard,
  type Theme,
  type PatternCard,
} from '@/lib/insights/pattern-explorer'
import { monthReviewHref, monthLabel } from '@/lib/insights/star-chart'
import { validCondition } from '@/lib/studies/model'
import { hub } from '@/lib/connections/model'
import { ForecastLinks } from '@/components/forecasts/ForecastLinks'
import type { Reference } from '@/lib/forecasts/model'
import { AskStelloquyButton } from './AskStelloquyButton'
const icons = {
  Creativity: Palette,
  Work: BriefcaseBusiness,
  Relationships: Heart,
  Boundaries: Shield,
  Energy: Sun,
  Emotions: Moon,
}
const pill =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-white/15 px-3 text-sm hover:bg-white/10 aria-pressed:border-moss-200/60 aria-pressed:bg-moss-200/10 aria-pressed:text-moss-200'
const link = 'inline-flex min-h-11 items-center gap-2 text-sm text-moss-200 hover:text-white'
const summary = 'flex min-h-12 cursor-pointer items-center justify-between gap-2 text-sm text-leather-200'
const card = 'min-w-0 rounded-2xl border border-white/10 bg-white/[.025] p-4'
const name = (p: PatternCard) => patternTitle(p.type, p.key)
const feedback = ['Feels true', 'Curious', 'Doesn’t resonate'] as const
type Pref = { reaction?: string; tags?: Theme[] }
type Props = {
  cards: PatternCard[]
  records: RecordCard[]
  days: Record<string, string[]>
  today: string
  year: number
  voiceLabel: string
  partial: boolean
  references: Reference[]
  questions: Record<string, ReactNode[]>
  forecasts?: Record<string, ReactNode>
}
function Memory({ r }: { r: RecordCard }) {
  const Icon =
    r.source === 'Conversation'
      ? MessageCircle
      : r.source === 'Check-in'
        ? Activity
        : r.themes.length
          ? icons[r.themes[0]]
          : NotebookPen
  const key = (r.source === 'Conversation' ? 'capture:' : 'entry:') + r.id
  return (
    <details className={card + ' [overflow-wrap:anywhere]'}>
      <summary className="group/memory flex cursor-pointer list-none items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-moss-200/20 to-violet-300/10 text-moss-200">
          <Icon size={20} />
        </span>
        <span className="min-w-0 flex-1">
          <small className="block text-xs text-leather-200">
            {pretty(r.day)} · {r.source}
          </small>
          <span className="mt-1 block font-display text-lg leading-tight">{r.title}</span>
        </span>
        <ChevronDown className="shrink-0 text-bone-muted group-open/memory:rotate-180" size={16} />
      </summary>
      <div className="mt-3 grid gap-2 text-sm sm:pl-[52px]">
        {r.sky && <p className="text-violet-200">{r.sky}</p>}
        {r.source !== 'Check-in' && (
          <p className="text-bone-muted">
            {[r.mood, r.energy && 'Energy ' + r.energy + '/5'].filter(Boolean).join(' · ')}
          </p>
        )}
        {r.excerpt && (
          <p className="leading-6">
            {r.excerpt}
            {r.excerpt.length === 320 ? '…' : ''}
          </p>
        )}
        {r.source === 'Journal' && (
          <Link className={link} href={'/journal?entry=' + r.id}>
            Read full entry →
          </Link>
        )}
        {r.source !== 'Check-in' && (
          <Link className={link} href={hub(key)}>
            {r.source === 'Journal' ? 'Related memories' : 'Open saved conversation and links'} →
          </Link>
        )}
      </div>
    </details>
  )
}
function Timeline({ rows }: { rows: RecordCard[] }) {
  const [limit, more] = useState(3)
  return (
    <div>
      <div className="ml-1 grid items-start gap-2 border-l border-moss-200/25 pl-4">
        {rows.slice(0, limit).map((r) => (
          <div key={r.source + r.id} className="relative min-w-0">
            <span
              aria-hidden
              className="absolute -left-[21px] top-8 size-2 rounded-full bg-moss-200 ring-4 ring-stone-950"
            />
            <Memory r={r} />
          </div>
        ))}
      </div>
      {rows.length > limit && (
        <button className={link} onClick={() => more(limit + 6)}>
          Show {Math.min(rows.length - limit, 6)} more of {rows.length} ↓
        </button>
      )}
      {limit > 3 && (
        <button className={link + ' ml-4'} onClick={() => more(3)}>
          Show fewer ↑
        </button>
      )}
    </div>
  )
}
function NextSky({ p }: { p: PatternCard }) {
  const [alarm, set] = useState(false)
  function save() {
    const file = new Blob([calendarFile(p, alarm, new Date())], { type: 'text/calendar;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(file)
    a.download = 'kairos-' + p.next + '.ics'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 30000)
  }
  return (
    <details className="border-t border-white/10">
      <summary className={summary}>
        <span>
          {p.active ? 'Here today · ' : ''}
          {p.next ? 'Returns ' + pretty(p.next) : 'When will this happen again?'}
        </span>
        <CalendarPlus size={18} />
      </summary>
      {p.next ? (
        <>
          <p className="text-sm text-bone-muted">
            Estimated from daily sky positions. Import the file into your calendar to save the date.
          </p>
          <div className="flex flex-wrap items-center gap-4 py-2">
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input type="checkbox" checked={alarm} onChange={(e) => set(e.target.checked)} />
              Remind me one day before
            </label>
            <button className={pill} onClick={save}>
              Download calendar event
            </button>
          </div>
        </>
      ) : (
        <p className="text-sm">No return could be calculated in the next 400 days.</p>
      )}
    </details>
  )
}
function topics(rows: RecordCard[]) {
  return categories
    .map((tag) => ({ tag, n: new Set(rows.filter((r) => r.themes.includes(tag)).map((r) => r.day)).size }))
    .filter((x) => x.n >= 2)
    .sort((a, b) => b.n - a.n)
}
export function PatternExplorer({
  cards,
  records,
  days,
  today,
  year,
  voiceLabel,
  partial,
  references,
  questions,
  forecasts = {},
}: Props) {
  const [prefs, write] = useState<Record<string, Pref>>({})
  const [warning, warn] = useState(false)
  const [query, ask] = useState('')
  const searchBox = useRef<HTMLInputElement>(null)
  function searchTheme(label: string) {
    ask(label)
    searchBox.current?.focus()
    searchBox.current?.scrollIntoView({ block: 'center' })
  }
  const [topic, filter] = useState<Theme>()
  const [selected, pick] = useState('')
  const [earliest, reverse] = useState(false)
  const [editing, edit] = useState(false)
  const panel = useRef<HTMLElement>(null)
  const [jump, scroll] = useState(0)
  const storage = (id: string) => 'kairos:pattern:v1:' + id
  useEffect(() => {
    try {
      const initial: Record<string, Pref> = {}
      for (const p of cards) {
        const value = localStorage.getItem(storage(p.id))
        if (value) {
          const pref = JSON.parse(value)
          if (
            pref &&
            (!pref.tags ||
              (Array.isArray(pref.tags) && pref.tags.every((v: Theme) => categories.includes(v))))
          )
            initial[p.id] = pref
        }
      }
      write(initial)
    } catch {
      warn(true)
    }
  }, [cards])
  function choose(id: string, clearFilter = true) {
    pick(id)
    if (clearFilter) filter(undefined)
    ask('')
    reverse(false)
    edit(false)
    scroll((n) => n + 1)
  }
  useEffect(() => {
    function sync() {
      const id = location.hash.slice('#pattern-'.length)
      if (location.hash.startsWith('#pattern-') && cards.some((p) => p.id === id)) choose(id)
      else if (!location.hash) pick('')
    }
    sync()
    window.addEventListener('hashchange', sync)
    return () => window.removeEventListener('hashchange', sync)
  }, [cards])
  useEffect(() => {
    if (jump) panel.current?.scrollIntoView({ block: 'start' })
  }, [jump])
  const journal = records.filter((r) => r.source === 'Journal')
  const groups = cards.map((p) => {
    const rows = journal.filter((r) => r.patterns.includes(p.id))
    const tags = topics(rows)
    const pref = prefs[p.id] ?? {}
    return { ...p, rows, tags, labels: pref.tags ?? tags.map((t) => t.tag), pref }
  })
  const rank = (p: (typeof groups)[number]) =>
    p.pref.reaction === feedback[2]
      ? -1
      : p.pref.reaction
        ? 3
        : p.active
          ? 2
          : questions[p.id]?.length
            ? 1
            : 0
  const sorted = [...groups].sort((a, b) => rank(b) - rank(a) || b.count - a.count)
  const options = sorted.filter((p) => !topic || p.labels.includes(topic))
  const current = options.find((p) => p.id === selected) ?? options[0]
  const sky = groups
    .map((p) => ({
      ...p,
      dates: p.rows.map((r) => r.day),
      forming: p.count < ESTABLISHED_PATTERN_MIN_SAMPLE,
    }))
    .filter((p) => p.count > 0)
  const save = (pref: Pref) => {
    write({ ...prefs, [current.id]: pref })
    pick(current.id)
    try {
      localStorage.setItem(storage(current.id), JSON.stringify(pref))
    } catch {
      warn(true)
    }
  }
  const likeToday = /\b(this way|like this|same mood)\b/i.test(query)
  const recentMood = records.find((r) => r.mood)
  const results = query.trim() ? findRecords(records, query) : []
  const matching = groups.filter(
    (p) => query.trim() && name(p).toLowerCase().includes(query.toLowerCase().trim()),
  )
  const research = (p: PatternCard) =>
    '/insights/research?' + new URLSearchParams({ type: p.type, key: p.key, pattern: p.id })
  function open(id: string, clearFilter = true) {
    if (location.hash !== '#pattern-' + id) history.pushState(null, '', '#pattern-' + id)
    choose(id, clearFilter)
  }
  const months = current ? new Set(current.rows.map((r) => r.day.slice(0, 7))).size : 0
  const cross = categories
    .map((tag) => ({
      tag,
      patterns: sorted.filter(
        (p) => p.tags.some((t) => t.tag === tag) && p.labels.includes(tag) && p.pref.reaction !== feedback[2],
      ),
    }))
    .find(
      (x) =>
        x.patterns.length > 1 &&
        x.patterns[0].rows.some((r) => r.themes.includes(x.tag) && !r.patterns.includes(x.patterns[1].id)) &&
        x.patterns[1].rows.some((r) => r.themes.includes(x.tag) && !r.patterns.includes(x.patterns[0].id)),
    )
  return (
    <div className="grid min-w-0 grid-cols-1 gap-4">
      {partial && <p role="status">Some records couldn’t load. Results may be incomplete.</p>}
      <div className="flex items-center gap-2">
        <label className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl border border-white/15 bg-black/15 px-4">
          <Search size={18} />
          <input
            ref={searchBox}
            aria-label="Search your experiences"
            type="search"
            value={query}
            maxLength={150}
            onChange={(e) => ask(e.target.value)}
            placeholder="When did I set boundaries?"
            className="min-h-12 w-full min-w-0 bg-transparent text-base"
          />
        </label>
        <details className="relative">
          <summary aria-label="Reading settings" className={pill}>
            <Settings2 size={18} />
          </summary>
          <Link
            className="shell-panel absolute right-0 z-20 w-56 bg-stone-950 p-4 text-sm"
            href="/settings#insight-voice"
          >
            Change voice · {voiceLabel} →
          </Link>
        </details>
      </div>
      <div className="flex flex-wrap gap-x-4 text-sm text-moss-200">
        {['When was I creative?', 'When did I set boundaries?', 'High energy'].map((q) => (
          <button key={q} className="min-h-9 hover:text-white" onClick={() => ask(q)}>
            {q}
          </button>
        ))}
      </div>
      {query.trim() && (
        <section className={card}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-xl" aria-live="polite">
              {results.length} matching records
            </h2>
            <button className={link} onClick={() => ask('')}>
              Clear search
            </button>
          </div>
          <p className="mb-3 text-xs text-bone-muted">
            {likeToday &&
              (recentMood
                ? 'Earlier days when you felt ' +
                  recentMood.mood +
                  ', based on ' +
                  pretty(recentMood.day) +
                  '. '
                : 'No mood recorded yet. ')}
            Search matches words and related themes in included titles, short excerpts, sky details and
            check-ins. Review the original to confirm.
          </p>
          {matching.map((p) => (
            <button className={pill} key={p.id} onClick={() => open(p.id)}>
              {name(p)} →
            </button>
          ))}
          <Timeline key={query} rows={results} />
        </section>
      )}
      <details className="rounded-2xl border border-white/10 px-4">
        <summary className={summary}>
          ✦ Your constellations <ChevronDown size={16} />
        </summary>
        <p className="mb-2 text-sm text-bone-muted">
          Select a constellation to explore it. Stars show a sample of your entries. Dotted lines mark smaller
          groups.
        </p>
        <PatternConstellations patterns={sky} />
      </details>
      <div className="flex flex-wrap gap-2">
        {(['All', ...categories] as const).map((t) => (
          <button
            className={pill}
            key={t}
            aria-pressed={t === 'All' ? !topic : topic === t}
            onClick={() => {
              filter(t === 'All' ? undefined : t)
              pick('')
              edit(false)
              reverse(false)
              history.replaceState(null, '', location.pathname + location.search)
            }}
          >
            {t === 'All' ? 'All patterns' : t}
          </button>
        ))}
      </div>
      {!options.length && (
        <p className={card}>
          No repeated theme here yet.{' '}
          <button className={link} onClick={() => searchTheme(topic ?? '')}>
            Search individual memories →
          </button>
        </p>
      )}
      <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[17rem_minmax(0,1fr)]">
        <div className="flex min-w-0 snap-x gap-2 overflow-x-auto pb-2 lg:grid lg:overflow-visible">
          {options.map((p) => (
            <button
              key={p.id}
              onClick={() => open(p.id, false)}
              aria-pressed={current?.id === p.id}
              className="flex min-h-16 shrink-0 snap-start items-center gap-3 rounded-2xl border border-white/10 px-4 py-3 text-left hover:bg-white/5 aria-pressed:border-leather-200/60 aria-pressed:bg-leather-200/10"
            >
              <span style={{ color: TYPE_COLOR[p.type] }} className="text-2xl">
                {patternGlyph(p.type, p.key)}
              </span>
              <span>
                {name(p)}
                <small className="block text-bone-muted">
                  {p.count} {p.count === 1 ? 'entry' : 'entries'}
                  {p.active ? ' · Today' : ''}
                  {p.pref.reaction ? ' · ' + p.pref.reaction : ''}
                </small>
              </span>
            </button>
          ))}
        </div>
        {current && (
          <article
            ref={panel}
            key={current.id}
            id={'pattern-' + current.id}
            className="shell-panel grid min-w-0 scroll-mt-20 gap-4 p-4 sm:p-5"
          >
            <header className="flex items-center gap-4">
              <span
                aria-hidden
                className="grid size-14 shrink-0 place-items-center rounded-full border border-violet-200/25 bg-gradient-to-br from-violet-400/25 to-transparent text-3xl text-violet-200"
              >
                {patternGlyph(current.type, current.key)}
              </span>
              <div>
                <h2 className="font-display text-3xl">{name(current)}</h2>
                <p className="text-sm text-bone-muted">
                  {current.count} journal {current.count === 1 ? 'entry' : 'entries'} · {months}{' '}
                  {months === 1 ? 'month' : 'months'}
                </p>
              </div>
            </header>
            <details>
              <summary className={summary}>
                What does this mean in astrology?
                <ChevronDown size={16} />
              </summary>
              <p className="text-sm leading-6 text-bone-muted">{meaning(current.type, current.key)}</p>
            </details>
            <div>
              <div className="flex items-center justify-between">
                <h3 className="font-display text-xl">
                  {current.pref.tags ? 'Your themes' : 'Suggested themes'}
                </h3>
                <button className={link} onClick={() => edit(!editing)}>
                  {editing ? 'Done' : 'Edit themes'}
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {(editing ? categories : current.labels).map((tag) => {
                  const Icon = icons[tag],
                    n = current.tags.find((t) => t.tag === tag)?.n
                  return (
                    <button
                      key={tag}
                      className={pill}
                      aria-pressed={editing ? current.labels.includes(tag) : undefined}
                      onClick={() =>
                        editing
                          ? save({
                              ...current.pref,
                              tags: current.labels.includes(tag)
                                ? current.labels.filter((t) => t !== tag)
                                : [...current.labels, tag],
                            })
                          : searchTheme(tag)
                      }
                    >
                      <Icon size={15} />
                      {tag}
                      {n ? ' · ' + n + ' days' : ''}
                    </button>
                  )
                })}
              </div>
              {editing ? (
                <button className={link} onClick={() => save({ ...current.pref, tags: undefined })}>
                  Reset suggestions
                </button>
              ) : (
                <p className="mt-2 text-xs text-bone-muted">
                  {current.tags.length
                    ? 'Suggestions come from words repeated on separate journal days.'
                    : 'No repeated keywords yet.'}{' '}
                  Select a theme to search all records.
                </p>
              )}
            </div>
            <div>
              <div className="flex items-center justify-between">
                <h3 className="font-display text-xl">Your memories</h3>
                <button className={link} onClick={() => reverse(!earliest)}>
                  {earliest ? 'Oldest first' : 'Newest first'} ⇅
                </button>
              </div>
              <Timeline
                key={current.id + earliest}
                rows={earliest ? [...current.rows].reverse() : current.rows}
              />
            </div>
            {current.reading && (
              <details>
                <summary className={summary}>
                  Reflect on these entries
                  <ChevronDown size={16} />
                </summary>
                <p className="leading-7">{current.reading}</p>
                {current.voice && <small>{current.voice}</small>}
              </details>
            )}
            {current.pending && <p>Preparing your reading…</p>}
            {forecasts[current.id]}
            {!!questions[current.id]?.length && (
              <div className="grid gap-2">
                <h3 className="font-display text-xl">What you’re investigating</h3>
                {questions[current.id]}
                <small className="text-bone-muted">
                  Yes answers out of yes and no responses. A small sample can change quickly.
                </small>
              </div>
            )}
            <NextSky p={current} />
            <div className="flex flex-wrap gap-2">
              {feedback.map((f) => (
                <button
                  className={pill}
                  aria-pressed={current.pref.reaction === f}
                  key={f}
                  onClick={() =>
                    save({ ...current.pref, reaction: current.pref.reaction === f ? undefined : f })
                  }
                >
                  {f}
                </button>
              ))}
              {validCondition(current.type, current.key) && (
                <Link className={pill + ' bg-moss-200/10'} href={research(current)}>
                  Investigate →
                </Link>
              )}
            </div>
            <small className="text-bone-muted">
              {warning
                ? 'Preferences are temporary because browser storage is unavailable.'
                : 'Themes and reactions stay in this browser. Your reactions reorder the list.'}
            </small>
            <details>
              <summary className={summary}>
                Review months & sky dates
                <ChevronDown size={16} />
              </summary>
              <YearStrip
                year={year}
                today={today}
                color={TYPE_COLOR[current.type]}
                label={name(current)}
                entryDates={current.rows.map((r) => r.day)}
                skyDates={days[current.id] ?? []}
              />
              <StripLegend color={TYPE_COLOR[current.type]} />
              <div className="flex flex-wrap gap-3">
                {[...new Set(current.rows.map((r) => r.day.slice(0, 7)))].map((m) => (
                  <Link className={link} href={monthReviewHref(m)} key={m}>
                    {monthLabel(m)} →
                  </Link>
                ))}
              </div>
            </details>
            <div className="flex flex-wrap items-center gap-4">
              <AskStelloquyButton
                question={'What might I reflect on when I look at my entries under ' + name(current) + '?'}
              >
                Ask Stelloquy
              </AskStelloquyButton>
              <Link className={link} href={hub('pattern:' + current.id)}>
                Explore connections →
              </Link>
            </div>
            <details>
              <summary className={summary}>
                Linked forecasts ·{' '}
                {
                  references.filter((r) =>
                    r.forecast_links.some((l) => l.kind === 'pattern' && l.target === current.id),
                  ).length
                }
                <ChevronDown size={16} />
              </summary>
              <ForecastLinks items={references} kind="pattern" target={current.id} />
            </details>
          </article>
        )}
      </div>
      {cross && (
        <section className={card}>
          <h2 className="font-display text-2xl">An unexpected connection</h2>
          <p className="my-2 text-sm text-bone-muted">
            You mentioned {cross.tag.toLowerCase()} under both skies. What was different?
          </p>
          <div className="grid gap-3 lg:grid-cols-2">
            {cross.patterns.slice(0, 2).map((p, i) => {
              const example = p.rows.find(
                (r) => r.themes.includes(cross.tag) && !r.patterns.includes(cross.patterns[1 - i].id),
              )!
              return (
                <div key={p.id}>
                  <button className={link} onClick={() => open(p.id)}>
                    {name(p)} →
                  </button>
                  <Memory r={example} />
                </div>
              )
            })}
          </div>
        </section>
      )}
      <details className={card}>
        <summary className={summary}>
          Explore your entire year · {year}
          <ChevronDown size={16} />
        </summary>
        <PatternYearStrips patterns={sky} year={year} today={today} skyDaysByPatternId={days} />
      </details>
    </div>
  )
}
