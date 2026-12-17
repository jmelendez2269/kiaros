'use client'
import { destination } from '@/lib/forecasts/selection'
import Link from 'next/link'
import { useState, useRef } from 'react'
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Clock3,
  EyeOff,
  Orbit,
  BookHeart,
  ArrowRight,
  Undo2,
} from 'lucide-react'
import type { Deck, Card, Mark, CardKind } from '@/lib/forecasts/deck'
import { setDiscoveryPreference } from '@/app/(app)/insights/connections/preferences'
import { kind, labels, type Item } from '@/lib/connections/model'
import { compareHref, monday, type Source } from '@/lib/forecasts/compare'
import { demoChannel } from '@/lib/forecasts/model'
import { pretty } from '@/lib/insights/memories'
import type { Reading } from '@/lib/forecasts/perspectives'
import { ForecastDrawer } from './ForecastDrawer'

type Props = {
  rows: Reading[]
  deck: Deck
  open: (s: Source) => void
  explore: (tag: string) => void
  review: () => void
  chart: () => void
  importHref: string
  reviewOne: (s: Source) => void
  focusSky: (d: string) => void
  skyDays: { day: string; title: string; prompt: string; key?: string }[]
}
const names: Record<CardKind, string> = {
  story: 'Your decision',
  theme: 'In your forecasts',
  sky: 'Your chart',
  review: 'Ready to revisit',
  upcoming: 'Still unfolding',
  overview: 'Recurring topics',
  memory: 'Your day',
  related: 'Across Kairos',
}
const pill =
  'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full px-3 text-sm hover:bg-white/10 disabled:opacity-50 aria-pressed:bg-moss-300/15 aria-pressed:text-moss-200'
const primary = pill + ' bg-leather-300 !px-5 font-semibold text-stone-950 hover:!bg-leather-200'
const tile =
  'flex min-w-0 items-center gap-2 rounded-2xl border border-white/10 p-3 text-left text-sm hover:border-white/30'
const clean = (s: string) => s.replace(/^[^·]{1,25} · /, '')
const topic = (s: string) => s.replace(/[_-]+/g, ' ')
const short = (s: Source) => (demoChannel(s.channel) ? s.astrologer.split(' · ')[0] : s.astrologer)
const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
function backTo(mark: Mark) {
  const { forecast_date: d, forecast_span: s } = mark
  return (
    compareHref(d, s) +
    (s === 'Week' && monday(d) !== d ? '&rolling=1' : '') +
    (mark.forecast_picks ?? []).map((id) => '&pick=' + encodeURIComponent(id)).join('') +
    '&focus=' +
    mark.discovery_id
  )
}
function Memory({ item, label }: { item: Item; label: string }) {
  return (
    <Link href={destination(item)} className={tile + ' border-moss-200/25 bg-moss-300/10'}>
      <BookHeart className="shrink-0 text-moss-200" size={19} />
      <span className="flex-1">
        <span className="block text-xs text-moss-200">
          {label} · {pretty(item.day!)}
        </span>
        {clean(item.label)}
      </span>
      <ChevronRight size={16} />
    </Link>
  )
}
function Overview({ deck, explore }: { deck: Deck; explore: Props['explore'] }) {
  const [selected, select] = useState('')
  const current = deck.topics.find((t) => t.name === selected) ?? deck.topics[0]
  const annual = deck.span === 'Year'
  return (
    <div className="grid min-w-0 gap-3">
      <p className="text-xs text-bone-muted">Number of forecasts by topic</p>
      <div className="grid gap-1">
        {deck.topics.slice(0, 4).map((t, i) => (
          <button
            key={t.name}
            className="grid min-h-11 grid-cols-[minmax(0,2fr)_3fr_2rem] items-center gap-2 rounded-xl px-2 text-left text-sm hover:bg-white/5 aria-pressed:bg-white/10"
            aria-pressed={annual && current === t}
            onClick={() => (annual ? select(t.name) : explore(t.name))}
          >
            <span className="capitalize">{topic(t.name)}</span>
            <span className="h-2 rounded-full bg-white/5">
              <span
                className="block h-2 rounded-full"
                style={{
                  width: (100 * t.count) / deck.topics[0].count + '%',
                  background: ['#f7b7c9', '#bdaafa', '#9edbde', '#ffd796'][i],
                }}
              />
            </span>
            <span className="text-right">{t.count}</span>
          </button>
        ))}
      </div>
      {annual && (
        <>
          <p className="text-xs text-bone-muted">Forecasts covering each month · {topic(current.name)}</p>
          <div className="grid grid-cols-6 gap-1 lg:grid-cols-12">
            {current.months.map((n, i) => (
              <Link
                prefetch={false}
                className="grid justify-items-center gap-1 rounded-xl border border-white/10 py-2 text-xs hover:border-moss-200"
                key={i}
                href={compareHref(
                  deck.start.slice(0, 4) + '-' + String(i + 1).padStart(2, '0') + '-01',
                  'Month',
                )}
              >
                <span className="flex h-10 items-end">
                  <span
                    className="w-3 rounded-t bg-moss-200"
                    style={{ height: (100 * n) / Math.max(...current.months, 1) + '%' }}
                  />
                </span>
                {monthNames[i]} · {n}
              </Link>
            ))}
          </div>
          <button className={primary + ' justify-self-center'} onClick={() => explore(current.name)}>
            Explore {topic(current.name)} <ArrowRight size={15} />
          </button>
        </>
      )}
    </div>
  )
}
export function Discover({
  deck,
  rows,
  open,
  explore,
  review,
  chart,
  importHref,
  reviewOne,
  focusSky,
  skyDays,
}: Props) {
  const [selected, select] = useState(deck.focus ?? '')
  const [marks, set] = useState(deck.marks ?? [])
  const [busy, wait] = useState(false)
  const [manage, show] = useState(false)
  const [error, warn] = useState('')
  const [undo, remember] = useState<{ id: string; old?: Mark }>()
  const touch = useRef<[number, number] | null>(null)
  const { cards, related, today } = deck
  const byId = new Map(marks.map((m) => [m.discovery_id, m]))
  const index = new Map(rows.map((r) => [r.source.id, r.source]))
  const visible = cards
    .filter((c) => {
      const m = byId.get(c.id)
      return !m || m.choice === 'pin' || (m.choice === 'later' && !!m.revisit && m.revisit <= today)
    })
    .sort((a, b) => Number(byId.get(b.id)?.choice === 'pin') - Number(byId.get(a.id)?.choice === 'pin'))
  const current = visible.find((c) => c.id === selected) ?? visible[0]
  const pos = visible.indexOf(current)
  const mark = current && byId.get(current.id)
  const move = (n: number) => {
    if (visible.length) select(visible[(pos + n + visible.length) % visible.length].id)
  }
  async function change(id: string, choice: Mark['choice'] | 'clear', restore = false) {
    const previous = byId.get(id)
    const entry = cards.find((c) => c.id === id)
    const meta =
      previous ??
      (entry
        ? {
            forecast_date: deck.start,
            forecast_span: deck.span,
            forecast_kind: entry.type,
            forecast_picks: deck.picks,
          }
        : undefined)
    if (!meta || busy) return
    wait(true)
    warn('')
    try {
      const ok = await setDiscoveryPreference(id, choice, meta)
      if (!ok) throw Error()
      const remaining = marks.filter((m) => m.discovery_id !== id)
      if (choice !== 'clear') {
        const when = new Date(today + 'T12:00Z')
        when.setUTCDate(when.getUTCDate() + 7)
        remaining.unshift({
          ...meta,
          discovery_id: id,
          choice,
          revisit: choice === 'later' ? when.toISOString().slice(0, 10) : null,
        })
      }
      set(remaining)
      remember(!restore && (choice === 'hide' || choice === 'later') ? { id, old: previous } : undefined)
      if (entry && (choice === 'clear' || choice === 'pin')) select(id)
    } catch {
      warn('Could not save this preference. Try again.')
    } finally {
      wait(false)
    }
  }
  const ready = marks.filter((m) => m.choice === 'later' && m.revisit && m.revisit <= today).length
  const sourceRows = (card: Card) => card.ids.flatMap((id) => index.get(id) ?? [])
  function showCard(c: Card) {
    const sources = sourceRows(c)
    const contacts = skyDays.filter((t) => t.day === c.day)
    const title =
      c.type === 'overview'
        ? deck.span === 'Year'
          ? 'Your year in forecasts'
          : 'What kept coming up?'
        : c.type === 'memory' || c.type === 'story'
          ? clean(c.memory!.label)
          : c.type === 'sky'
            ? contacts[0]?.title
            : c.type === 'related'
              ? 'What else is connected?'
              : c.type === 'review'
                ? 'What happened next?'
                : c.type === 'upcoming'
                  ? 'Dates to watch'
                  : c.tag
                    ? topic(c.tag) + ' in ' + c.ids.length + ' forecasts'
                    : sources.length === 1
                      ? 'Your saved forecast'
                      : 'From your library'
    return (
      <div key={c.id} className="grid min-w-0 gap-3">
        <div>
          <p className="text-xs uppercase tracking-widest text-leather-200">
            {c.memory?.day ? pretty(c.memory.day) : c.day ? pretty(c.day) : deck.span} ·{' '}
            {c.type === 'story' ? c.tag : names[c.type]}
          </p>
          <h2 className="mt-1 font-display text-2xl leading-tight first-letter:uppercase sm:text-3xl">
            {title}
          </h2>
        </div>
        {c.memory && c.type !== 'sky' && (
          <div className="flex flex-wrap items-center gap-x-4 text-sm text-moss-200">
            <Link className="py-1 hover:underline" href={destination(c.memory)}>
              Open my {kind(c.memory.key) === 'entry' ? 'journal' : 'memory'} →
            </Link>
            {c.ids.length > 0 && (
              <span className="text-xs text-bone-muted">
                Linked to {c.ids.length} {c.ids.length === 1 ? 'forecast' : 'forecasts'}
              </span>
            )}
          </div>
        )}
        {c.passages && (
          <div
            className="@container grid min-w-0 gap-2"
            style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%, 16rem),1fr))' }}
          >
            {c.passages.map(({ text, ids }, i) => {
              const group = ids.flatMap((id) => index.get(id) ?? [])
              return (
                <div
                  key={ids[0]}
                  className={
                    'grid min-w-0 content-start gap-1 rounded-2xl border p-3 ' +
                    (i ? 'border-violet-300/20 bg-violet-300/10' : 'border-leather-300/20 bg-leather-300/10')
                  }
                >
                  <div className="flex max-h-24 flex-wrap gap-x-3 overflow-y-auto">
                    {group.map((s) => (
                      <button
                        key={s.id}
                        onClick={() => open(s)}
                        className="flex min-h-9 items-center gap-1 text-left text-sm font-medium hover:underline"
                      >
                        <span className={i ? 'text-violet-200' : 'text-leather-200'}>{short(s)}</span>
                        <span className="text-xs text-bone-muted">
                          ·{' '}
                          {demoChannel(s.channel)
                            ? 'Demo'
                            : s.origin === 'import'
                              ? 'Import'
                              : s.origin === 'note'
                                ? 'Your note'
                                : 'Saved'}
                        </span>
                        <ChevronRight size={14} />
                      </button>
                    ))}
                  </div>
                  {ids.length > 1 && (
                    <span className="text-xs text-bone-muted">Same wording in {ids.length} sources</span>
                  )}
                  <button className="text-left text-sm leading-6" onClick={() => open(group[0])}>
                    {text || group[0].title}
                  </button>
                </div>
              )
            })}
          </div>
        )}
        {c.follow && <Memory item={c.follow} label="Next in this chapter" />}
        {c.type === 'memory' && c.ids.length > 0 && (
          <button className={tile} onClick={() => open(sources[0])}>
            {short(sources[0])} · {sources[0].title} →
          </button>
        )}
        {c.type === 'overview' && <Overview deck={deck} explore={explore} />}
        {c.type === 'sky' && (
          <>
            <p className="text-xs text-violet-200">Reflection prompt</p>
            <p className="text-lg">{contacts[0]?.prompt}</p>
            {c.memory && <Memory item={c.memory} label="Recorded that day" />}
            <button className={primary + ' justify-self-center'} onClick={() => focusSky(c.day!)}>
              See my chart for this day →
            </button>
          </>
        )}
        {c.type === 'related' && (
          <div className="grid max-h-72 gap-2 overflow-auto">
            {related.map((i) => (
              <Link key={i.key} className={tile} href={destination(i)}>
                <span className="flex-1">
                  <span className="block text-xs text-moss-200">
                    {kind(i.key) === 'moment' ? i.detail : labels[kind(i.key)]}
                  </span>
                  {i.label}
                </span>
                <ChevronRight size={15} />
              </Link>
            ))}
          </div>
        )}
        {(c.type === 'review' || c.type === 'upcoming') && (
          <div className="grid max-h-64 gap-2 overflow-auto">
            {sources.map((s) => (
              <button
                key={s.id}
                className={tile}
                onClick={() => (c.type === 'review' ? reviewOne(s) : open(s))}
              >
                <span className="flex-1">
                  <span className="block text-xs text-moss-200">
                    {short(s)} · {pretty(s.starts)} – {pretty(s.ends)}
                  </span>
                  {s.title}
                </span>
                {c.type === 'review' ? 'Review' : 'Read'} →
              </button>
            ))}
          </div>
        )}
        {c.tag && (
          <button className={primary + ' justify-self-center'} onClick={() => explore(c.tag!)}>
            {c.type === 'story'
              ? 'Explore this story'
              : c.type === 'memory'
                ? 'Explore ' + topic(c.tag) + ' forecasts'
                : 'Compare passages'}{' '}
            <ArrowRight size={16} />
          </button>
        )}
      </div>
    )
  }

  const shortcuts = visible
    .filter((c) => c !== current && ['sky', 'related', 'review', 'upcoming'].includes(c.type))
    .slice(0, 3)
  return (
    <section aria-label="Discoveries" className="grid min-w-0 gap-3 [overflow-wrap:anywhere]">
      <div className="flex flex-wrap items-center justify-between gap-1 text-sm">
        <span className="text-bone-muted">
          {rows.length} {rows.length === 1 ? 'forecast' : 'forecasts'}
        </span>
        {!!marks.length && (
          <button className={pill} onClick={() => show(true)}>
            My list · {marks.length}
            {ready ? ' · ' + ready + ' due' : ''}
          </button>
        )}
        {visible.length > 1 && (
          <div className="flex items-center">
            <button className={pill} aria-label="Previous discovery" onClick={() => move(-1)}>
              <ChevronLeft size={18} />
            </button>
            <span aria-live="polite">
              {pos + 1} of {visible.length}
            </span>
            <button className={pill} aria-label="Next discovery" onClick={() => move(1)}>
              <ChevronRight size={18} />
            </button>
          </div>
        )}
      </div>
      {deck.focus && !cards.some((c) => c.id === deck.focus) && (
        <p>This discovery has changed. Here’s what’s available now.</p>
      )}
      {current ? (
        <div
          className="grid min-w-0 gap-3 rounded-3xl border border-white/10 bg-gradient-to-br from-leather-500/15 via-stone-900 to-violet-500/10 p-4 sm:p-6"
          onTouchStart={(e) => {
            const t = e.touches[0]
            touch.current = e.touches.length === 1 ? [t.clientX, t.clientY] : null
          }}
          onTouchEnd={(e) => {
            if (!touch.current) return
            const t = e.changedTouches[0],
              dx = t.clientX - touch.current[0],
              dy = t.clientY - touch.current[1]
            touch.current = null
            if (Math.abs(dx) > Math.max(45, Math.abs(dy) * 1.5)) move(dx < 0 ? 1 : -1)
          }}
        >
          {showCard(current)}
          {deck.marks !== null ? (
            <div className="flex flex-wrap justify-center border-t border-white/10 pt-2 text-bone-muted">
              <button
                className={pill}
                disabled={busy}
                aria-pressed={mark?.choice === 'pin'}
                onClick={() => change(current.id, mark?.choice === 'pin' ? 'clear' : 'pin')}
              >
                <Bookmark size={15} />
                {mark?.choice === 'pin' ? 'Kept' : 'Keep'}
              </button>
              <button className={pill} disabled={busy} onClick={() => change(current.id, 'later')}>
                <Clock3 size={15} />
                Revisit in 7 days
              </button>
              <button className={pill} disabled={busy} onClick={() => change(current.id, 'hide')}>
                <EyeOff size={15} />
                Hide
              </button>
            </div>
          ) : (
            <p>Saving discoveries is unavailable right now.</p>
          )}
        </div>
      ) : (
        <div className="grid justify-items-start gap-3 p-4">
          {cards.length ? (
            <>
              <p>All discoveries for this period are tucked away.</p>
              <button className={pill} onClick={() => show(true)}>
                Restore from my list
              </button>
            </>
          ) : (
            <>
              <p>No discoveries yet for this period.</p>
              <Link className={primary} href={importHref}>
                Import forecast
              </Link>
            </>
          )}
        </div>
      )}
      {visible.length > 1 && (
        <div className="flex flex-wrap justify-center">
          {visible.map((c, i) => (
            <button
              key={c.id}
              className="grid size-6 place-items-center"
              aria-label={
                'Discovery ' + (i + 1) + ' · ' + names[c.type] + (c.tag ? ' · ' + topic(c.tag) : '')
              }
              aria-current={c === current}
              onClick={() => select(c.id)}
            >
              <span
                className={
                  c === current ? 'h-2 w-5 rounded-full bg-leather-200' : 'size-2 rounded-full bg-white/40'
                }
              />
            </button>
          ))}
        </div>
      )}
      <div role="status">
        {undo && (
          <div className="flex items-center justify-center gap-2 text-sm">
            {byId.get(undo.id)?.choice === 'hide'
              ? 'Hidden'
              : 'In My list for ' + pretty(byId.get(undo.id)!.revisit!)}
            <button
              className={pill}
              disabled={busy}
              onClick={() => change(undo.id, undo.old?.choice === 'pin' ? 'pin' : 'clear', true)}
            >
              <Undo2 size={15} />
              Undo
            </button>
          </div>
        )}
        {error}
      </div>
      <div className="flex flex-wrap gap-2">
        {shortcuts.map((c) => (
          <button key={c.id} className={tile + ' grow'} onClick={() => select(c.id)}>
            {c.type === 'sky' && <Orbit size={18} />}
            <span className="flex-1">
              {names[c.type]} · {c.day ? pretty(c.day) : c.type === 'related' ? related.length : c.ids.length}
            </span>
            <ChevronRight size={14} />
          </button>
        ))}
        {!cards.some((c) => c.type === 'sky') && skyDays.length > 0 && (
          <button className={tile} onClick={chart}>
            Explore my chart →
          </button>
        )}
        {current?.type === 'review' && (
          <button className={tile} onClick={review}>
            All reviews →
          </button>
        )}
      </div>
      {manage && (
        <ForecastDrawer title="My discoveries" close={() => show(false)}>
          {error && <p role="alert">{error}</p>}
          {!marks.length && <p>Your list is empty.</p>}
          {marks.map((m) => {
            const c = cards.find((v) => v.id === m.discovery_id)
            const label =
              names[m.forecast_kind] +
              (c?.tag ? ' · ' + topic(c.tag) : '') +
              ' · ' +
              m.forecast_span +
              ' · ' +
              pretty(m.forecast_date)
            const hidden = m.choice === 'hide' || (m.choice === 'later' && !!m.revisit && m.revisit > today)
            return (
              <div key={m.discovery_id} className="grid justify-items-start border-b border-white/10 py-3">
                <p className="text-xs text-moss-200">
                  {m.choice === 'pin'
                    ? 'Kept'
                    : m.choice === 'hide'
                      ? 'Hidden'
                      : hidden
                        ? 'Revisit ' + pretty(m.revisit!)
                        : 'Ready now'}
                </p>
                {hidden ? (
                  <p>{label}</p>
                ) : c ? (
                  <button
                    className={pill}
                    onClick={() => {
                      select(c.id)
                      show(false)
                    }}
                  >
                    {label} →
                  </button>
                ) : (
                  <Link className={pill} href={backTo(m)}>
                    {label} →
                  </Link>
                )}
                <button
                  disabled={busy}
                  className={pill}
                  onClick={() => change(m.discovery_id, 'clear', true)}
                >
                  {hidden ? 'Restore' : 'Remove from list'}
                </button>
              </div>
            )
          })}
        </ForecastDrawer>
      )}
    </section>
  )
}
