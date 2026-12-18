'use client'
import Link from 'next/link'
import { useEffect, useState, useMemo } from 'react'
import { useStelloquy } from '@/components/oracle/StelloquyProvider'
import { ForecastLinks } from '@/components/forecasts/ForecastLinks'
import type { Reference } from '@/lib/forecasts/model'
import { KIND_META, monthLabel, monthReviewHref } from '@/lib/insights/star-chart'
import { chartFor, timeline, windowsFor, type MapPeriod } from '@/lib/insights/map-history'
import {
  nameOf,
  findStars,
  shared,
  layers,
  around,
  matchesFor,
  type Layer,
} from '@/lib/insights/map-explorer'
import type { loadMapHistory } from '@/lib/insights/load-map-history'
import { meaning } from '@/lib/insights/pattern-explorer'
import { pretty } from '@/lib/insights/memories'
import { CollectionTools, Comparison, Trace } from './MapTools'
import { MapSky, control, field } from './MapSky'
import { views, insights, type View, type Point } from '@/lib/insights/universe'
import { Orbit, Heart, MoonStar, History, Flag, Waypoints, ChevronRight, X } from 'lucide-react'
import { MapDiscovery } from './MapDiscovery'

const modes = ['Layers', 'Discover', 'Time', 'Saved'] as const
type Props = Awaited<ReturnType<typeof loadMapHistory>> & {
  collection?: string
  topic?: string
  connection?: string
  references: Reference[]
  patternsHref: string
}
export function StarChart({
  history,
  collections,
  today,
  context,
  owner,
  partial,
  returns,
  collection,
  topic,
  connection,
  references,
  patternsHref,
}: Props) {
  const initial = connection
    ? references.flatMap((r) => r.forecast_links).find((l) => l.kind === 'topic' && l.id === connection)
        ?.target
    : topic
  const { openWith } = useStelloquy()
  const [range, setRange] = useState<MapPeriod>(initial || collection ? 'all' : 'year')
  const [saved, save] = useState(collection ?? '')
  const active = collections.find((c) => c.key === saved)
  const [trail, setTrail] = useState<string[][]>(initial ? [[initial]] : [])
  const [mode, show] = useState<(typeof modes)[number] | ''>('')
  const [query, search] = useState('')

  const [view, setView] = useState<View>('Universe')
  const [panel, open] = useState(false)
  const [group, inspect] = useState<Point | null>(null)
  const [path, highlight] = useState<string[]>([])
  const [tip, nextTip] = useState(0)
  const [adding, choose] = useState(false)
  const [browse, showAll] = useState(false)
  function switchView(v: View) {
    setView(v)
    inspect(null)
    open(false)
    highlight([])
    show(v === 'Timeline' ? 'Time' : '')
    play(false)
    search('')
    showAll(false)
  }
  const [enabled, enable] = useState<Layer[]>([])
  const [compare, setCompare] = useState(false)
  const [earlier, setEarlier] = useState(false)
  const [datePair, setDates] = useState<[string, string] | null>(null)
  const [event, setEvent] = useState('')
  const [cutoff, seek] = useState('')
  const [playing, play] = useState(false)
  useEffect(() => {
    inspect(null)
    choose(false)
  }, [range, cutoff, earlier, event, saved, datePair])
  useEffect(() => {
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape') open(false)
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [])

  const first = history.at(-1)?.day ?? today
  const events = context
    .filter((c) => c.layer === 'Life events' && c.day && c.day < today)
    .sort((a, b) => b.day!.localeCompare(a.day!))
  const day = events.find((e) => e.key === event)?.day
  const { previous, current } = useMemo(
    () =>
      datePair
        ? {
            previous: { start: datePair[0], end: datePair[0] },
            current: { start: datePair[1], end: datePair[1] },
          }
        : (day && around(day, today)) || windowsFor(range, today, first),
    [range, today, first, day, datePair],
  )
  const steps = useMemo(() => timeline(current), [current])
  const step = steps.indexOf(cutoff || current.end)
  useEffect(() => {
    if (!playing) return
    if (step < 0 || step === steps.length - 1) {
      play(false)
      return
    }
    const timer = setTimeout(() => seek(steps[step + 1]), 1450)
    return () => clearTimeout(timer)
  }, [playing, step, steps])
  const period = compare && earlier ? previous : { ...current, end: cutoff || current.end }
  const later = useMemo(
    () => chartFor(history, { ...current, end: cutoff || current.end }, active?.topics),
    [history, current, cutoff, active],
  )
  const prior = useMemo(() => chartFor(history, previous, active?.topics), [history, previous, active])
  const data = earlier && compare ? prior : later
  const all = useMemo(() => chartFor(history, { start: first, end: today }).nodes, [history, first, today])
  const dates = useMemo(() => new Map(history.map((c) => [c.id, c.day])), [history])
  const index = new Map(data.nodes.map((n) => [n.id, n]))
  const wanted = trail.at(-1) ?? []
  const missing = wanted.some((id) => !index.has(id))
  const focus = index.get(wanted[0]) ?? data.nodes.find((n) => n.kind === 'theme') ?? data.nodes[0]
  const selected = focus ? (wanted.length && !missing ? wanted : [focus.id]) : []
  const names = group?.title ?? selected.map((id) => nameOf(index.get(id)!)).join(' + ')
  const ids = group?.ids ?? shared(data, selected)
  const matches = matchesFor(context, group ? [] : selected, ids, dates, period)
  const extra = context.filter((c) => enabled.includes(c.layer))
  const tips = useMemo(() => insights(data, dates, period.end), [data, dates, period.end])
  const suggestion = tips[tip % tips.length]
  const results = findStars(data.nodes, query)
  const key = [period.start, period.end, saved].join('/')
  function pick(next: string[]) {
    inspect(null)
    highlight([])
    choose(false)
    showAll(false)
    open(true)
    setTrail((t) => [...(t.length ? t : focus ? [[focus.id]] : []), next].slice(-20))
    search('')
    play(false)
  }
  function reset() {
    setDates(null)
    setEarlier(false)
    play(false)
    seek('')
    setEvent('')
    setCompare(false)
  }
  function change(value: string) {
    open(false)
    inspect(null)
    highlight([])
    setView('Universe')
    save(value)
    setTrail([])
    search('')
    show('')
  }

  function home() {
    reset()
    setRange('year')
    change('')
    enable([])
    showAll(false)
  }
  return (
    <div className="grid min-w-0 gap-2 pb-24">
      <style>
        {
          '@keyframes kairosPanelIn{from{opacity:0;transform:translateY(18px)}to{opacity:1;transform:none}}@media(prefers-reduced-motion:no-preference){#map-memories{animation:kairosPanelIn .24s ease-out}}'
        }
      </style>
      <div className="grid grid-cols-3 gap-1 sm:grid-cols-6" aria-label="Map views">
        {views.map((v, i) => {
          const Icon = [Orbit, Heart, MoonStar, History, Flag, Waypoints][i]
          return (
            <button
              key={v}
              className="grid justify-items-center gap-1 rounded-xl border border-white/10 bg-white/[.02] px-1 py-2 text-xs text-bone-muted hover:bg-white/10 aria-pressed:border-violet-300/60 aria-pressed:bg-violet-300/15 aria-pressed:text-white"
              aria-pressed={view === v}
              onClick={() => switchView(v)}
            >
              <Icon size={18} />
              {v}
            </button>
          )
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <input
          type="search"
          aria-label="Find a star"
          placeholder="Try “work and boundaries”"
          value={query}
          onChange={(e) => search(e.target.value)}
          className={field + ' flex-1 basis-48'}
        />
        <button
          className={control}
          aria-pressed={browse}
          onClick={() => {
            showAll(!browse)
            search('')
          }}
        >
          All stars
        </button>
        {modes.map((m) => (
          <button
            key={m}
            className={control}
            aria-pressed={mode === m}
            onClick={() => {
              show(mode === m ? '' : m)
              open(false)
              play(false)
            }}
          >
            {m}
            {m === 'Layers' && enabled.length ? ' · ' + enabled.length : ''}
          </button>
        ))}
      </div>
      {(query || browse) && (
        <div className="flex max-h-48 flex-wrap gap-2 overflow-auto">
          {results.length >= 2 && results.length <= 4 && (
            <button className={control} onClick={() => pick(results.map((n) => n.id))}>
              See together ·{' '}
              {
                shared(
                  data,
                  results.map((n) => n.id),
                ).length
              }
            </button>
          )}
          {results.map((n) => (
            <button key={n.id} className={control} onClick={() => pick([n.id])}>
              {nameOf(n)} · {KIND_META[n.kind].label} · {n.count}
            </button>
          ))}
          {!results.length && <p>No matching stars in this view. Try another word or a wider period.</p>}
        </div>
      )}
      {mode === 'Layers' && (
        <section className="grid gap-2 rounded-2xl border border-border p-3 text-sm">
          <p>Choose what to show with {names}. Open memories to see why each item appears.</p>
          <div className="flex flex-wrap gap-1">
            {layers.map((l) => (
              <button
                key={l}
                className={control}
                aria-pressed={enabled.includes(l)}
                onClick={() => {
                  enable(enabled.includes(l) ? enabled.filter((x) => x !== l) : [...enabled, l])
                  open(true)
                }}
              >
                {l} · {matches.filter((m) => m.layer === l).length}
              </button>
            ))}
          </div>
          {partial && <p>Some context could not load.</p>}
        </section>
      )}
      {mode === 'Saved' && (
        <>
          <div className="flex max-h-48 flex-wrap gap-2 overflow-auto">
            {collections.map((c) => (
              <button
                className={
                  control +
                  ' flex-1 basis-48 rounded-2xl bg-gradient-to-tr from-[#211a39] to-[#273349] text-left'
                }
                key={c.key}
                onClick={() => change(c.key)}
              >
                <span className="block font-display text-lg">✧ {c.name}</span>
                <span className="text-xs">
                  {all
                    .filter((n) => c.topics.includes(n.id))
                    .map(nameOf)
                    .join(' · ')}
                </span>
              </button>
            ))}
          </div>
          <CollectionTools
            nodes={all}
            selected={selected}
            active={active}
            collections={collections}
            change={change}
          />
        </>
      )}
      {mode === 'Discover' && focus && (
        <MapDiscovery
          key={key + focus.id}
          owner={owner}
          highlight={highlight}
          data={data}
          focus={focus.id}
          pick={(next) => {
            pick(next)
            show('')
          }}
        />
      )}
      {mode === 'Time' && (
        <div className="grid min-w-0 gap-2 text-sm">
          <div className="flex flex-wrap gap-1">
            {(['30d', 'quarter', 'year', 'all'] as const).map((v, i) => (
              <button
                key={v}
                className={control}
                aria-pressed={range === v && !day}
                onClick={() => {
                  reset()
                  setRange(v)
                }}
              >
                {['Last 30 days', 'This quarter', 'This year', 'All time'][i]}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {steps.length > 1 && !compare && (
              <>
                <button
                  className={control}
                  onClick={() => {
                    if (!playing && step === steps.length - 1) seek(steps[0])
                    play(!playing)
                  }}
                >
                  {playing ? 'Pause' : 'Play months'}
                </button>
                <input
                  className="min-w-0 flex-1"
                  type="range"
                  aria-label="Through month"
                  min="0"
                  max={steps.length - 1}
                  value={step}
                  onChange={(e) => {
                    play(false)
                    seek(steps[Number(e.target.value)])
                  }}
                />
                Through {monthLabel(period.end.slice(0, 7))}
              </>
            )}
            <button
              className={control}
              aria-pressed={compare && !day && !datePair}
              onClick={() => {
                reset()
                if (!compare || day || datePair) {
                  if (range === 'all') setRange('30d')
                  setCompare(true)
                }
              }}
            >
              Compare periods
            </button>
            <button
              className={control}
              aria-pressed={!!datePair}
              onClick={() => {
                reset()
                if (!datePair) {
                  setDates([first, history[0]?.day ?? today])
                  setCompare(true)
                }
              }}
            >
              Compare two dates
            </button>
            {datePair && (
              <div className="flex flex-wrap gap-2">
                {datePair.map((date, i) => (
                  <label key={i} className="grid gap-1">
                    {i ? 'Later date' : 'Earlier date'}
                    <input
                      className={field}
                      type="date"
                      value={date}
                      min={i ? datePair[0] : undefined}
                      max={i ? today : datePair[1]}
                      onChange={(e) => {
                        const d = e.target.value
                        if (d && e.target.validity.valid) setDates(i ? [datePair[0], d] : [d, datePair[1]])
                      }}
                    />
                  </label>
                ))}
              </div>
            )}
            {events.length > 0 && (
              <label className="grid min-w-0 gap-1">
                Compare around a life event
                <select
                  className={field}
                  aria-label="Before and after a life event"
                  value={event}
                  onChange={(e) => {
                    reset()
                    setEvent(e.target.value)
                    setCompare(!!e.target.value)
                  }}
                >
                  <option value="">Before and after a life event</option>
                  {events.map((c) => (
                    <option key={c.key} value={c.key}>
                      {pretty(c.day!)} · {c.title}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          {day && <p>Equal windows up to 30 days on either side, excluding the event day.</p>}
          {compare && (
            <Comparison
              current={later}
              previous={prior}
              now={current}
              before={previous}
              earlier={earlier}
              choose={(early, id) => {
                setEarlier(early)
                if (id) pick([id])
              }}
            />
          )}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2 text-xs text-bone-muted">
        {trail.length > 1 && (
          <button
            className={control}
            onClick={() => {
              inspect(null)
              highlight([])
              setTrail((t) => t.slice(0, -1))
            }}
          >
            ← Back
          </button>
        )}
        {trail.length > 1 && (
          <div className="flex max-w-full gap-2 overflow-auto">
            {trail.slice(-4).map(
              (step, i) =>
                step.every((id) => index.has(id)) && (
                  <button className="shrink-0 text-moss-200" key={i} onClick={() => pick(step)}>
                    {step.map((id) => nameOf(index.get(id)!)).join(' + ')} ›
                  </button>
                ),
            )}
          </div>
        )}
        {active && (
          <button className={control} onClick={() => change('')}>
            {active.name} ×
          </button>
        )}
        {data.captureCount} tagged saves · {pretty(period.start)} – {pretty(period.end)}
        {(compare || cutoff) && (
          <button className={control} onClick={reset}>
            Reset time
          </button>
        )}
        {missing && <span role="status">Your previous selection isn’t in this view.</span>}
      </div>

      {!focus ? (
        <div className="rounded-2xl border border-border p-5">
          <p>
            No tagged saves here yet. Try All time or save a Stelloquy conversation with Insights enabled.
          </p>
          <button
            className={control}
            onClick={() => {
              change('')
              reset()
              setRange('all')
            }}
          >
            Show all stars
          </button>
        </div>
      ) : (
        <div className="relative min-w-0">
          {suggestion && view === 'Universe' && !mode && !panel && (
            <div className="flex items-center gap-2 rounded-2xl border border-violet-200/15 bg-gradient-to-r from-violet-300/10 to-transparent px-3 py-2 text-sm">
              <button
                className="flex-1 text-left"
                onClick={() => {
                  pick(suggestion.ids)
                  highlight(suggestion.ids)
                }}
              >
                {suggestion.text} <span className="text-moss-200">Show me ↗</span>
              </button>
              <button className={control} aria-label="Next discovery" onClick={() => nextTip(tip + 1)}>
                <ChevronRight size={16} />
              </button>
            </div>
          )}
          <div
            className={
              'grid min-w-0 items-start gap-2 ' +
              (panel ? 'lg:grid-cols-[minmax(0,1fr)_minmax(310px,36%)]' : '')
            }
          >
            <div className="min-w-0">
              <MapSky
                data={data}
                dates={dates}
                context={context}
                period={period}
                selected={selected}
                view={view}
                overlay={extra}
                trail={trail}
                path={path}
                active={group?.id}
                pick={pick}
                home={home}
                inspect={(n) => {
                  play(false)
                  inspect(n)
                  open(true)
                  choose(false)
                }}
              />
              <button className={control + ' w-full'} onClick={() => open(true)}>
                {names} · Read {ids.length} {ids.length === 1 ? 'memory' : 'memories'} →
              </button>
            </div>
            {panel && (
              <section
                key={group?.id ?? names}
                id="map-memories"
                aria-label="Memory panel"
                className="fixed inset-x-1 bottom-0 z-[90] grid max-h-[49dvh] min-w-0 gap-3 overflow-y-auto overscroll-contain rounded-t-3xl border border-violet-100/20 bg-[#131425] px-4 pb-8 shadow-2xl [overflow-wrap:anywhere] lg:sticky lg:top-16 lg:z-10 lg:max-h-[75dvh] lg:rounded-3xl motion-safe:animate-in motion-safe:slide-in-from-right"
              >
                <div className="sticky top-0 z-10 flex items-center justify-between bg-[#131425] py-2 text-sm">
                  <button
                    className="text-moss-200"
                    onClick={() => {
                      open(false)
                      show('Layers')
                    }}
                  >
                    Edit layers
                  </button>
                  <button className={control} onClick={() => open(false)}>
                    <X className="inline" size={14} /> Close
                  </button>
                </div>
                <div aria-live="polite">
                  <div className="text-xs uppercase tracking-widest text-moss-200">
                    {group
                      ? 'Explore your saves'
                      : selected.length > 1
                        ? 'Shared memories'
                        : KIND_META[focus.kind].label}
                  </div>
                  <h2 className="font-display text-3xl">{names}</h2>
                  <p className="text-sm">
                    {group
                      ? group.reason + ' · ' + ids.length + ' saves'
                      : selected.length > 1
                        ? ids.length +
                          ' of ' +
                          focus.count +
                          ' ' +
                          nameOf(focus) +
                          ' saves include ' +
                          (selected.length === 2 ? nameOf(index.get(selected[1])!) : 'all these stars') +
                          '.'
                        : focus.count + ' of ' + data.captureCount + ' saves in this view.'}
                  </p>
                  {group?.href && (
                    <Link className="text-moss-200" href={group.href}>
                      Open life event →
                    </Link>
                  )}
                  {compare && !group && (
                    <p className="text-sm text-moss-200">
                      Earlier {shared(prior, selected).length} → Later {shared(later, selected).length}
                    </p>
                  )}
                </div>
                {!group && (
                  <div className="flex flex-wrap gap-1">
                    {selected.length > 1 &&
                      selected.map((id) => (
                        <button
                          className={control}
                          key={id}
                          onClick={() => pick(selected.filter((x) => x !== id))}
                        >
                          {nameOf(index.get(id)!)} ×
                        </button>
                      ))}
                    {selected.length < 4 && (
                      <button className={control} aria-expanded={adding} onClick={() => choose(!adding)}>
                        + Add a star
                      </button>
                    )}
                    {adding && (
                      <div className="flex max-h-44 flex-wrap gap-1 overflow-auto">
                        {data.nodes
                          .filter((n) => !selected.includes(n.id))
                          .map((n) => {
                            const count = shared(data, [...selected, n.id]).length
                            return count ? (
                              <button
                                className={control}
                                key={n.id}
                                onClick={() => pick([...selected, n.id])}
                              >
                                {nameOf(n)} · {count} together
                              </button>
                            ) : null
                          })}
                        <p className="w-full text-xs">Only stars sharing a save appear here.</p>
                      </div>
                    )}
                  </div>
                )}
                {group?.kind === 'moon' && (
                  <p className="text-sm">{meaning('lunar_phase', group.title.split(' Moon')[0])}</p>
                )}
                {!group &&
                  selected.map((id) => {
                    const n = index.get(id)!
                    return n.kind === 'transit_aspect' && n.label.split(':').length === 3 ? (
                      <div key={id} className="text-sm text-bone-muted">
                        {meaning('aspect', n.label)}{' '}
                        {returns[n.label]
                          ? 'Next estimated window starts ' + pretty(returns[n.label]!) + ' (daily samples).'
                          : returns[n.label] === null
                            ? 'No new window found in 400 days.'
                            : ''}
                      </div>
                    ) : null
                  })}
                {group?.legs ? (
                  <div className="grid gap-2">
                    {group.legs.slice(1).map((id, i) => {
                      const pair = [group.legs![i], id]
                      return (
                        <button className={control} key={id} onClick={() => pick(pair)}>
                          {pair.map((k) => nameOf(index.get(k) ?? { label: k, kind: 'theme' })).join(' + ')} ·{' '}
                          {shared(data, pair).length} together
                        </button>
                      )
                    })}
                  </div>
                ) : ids.length ? (
                  <Trace key={key + JSON.stringify(ids)} ids={ids} datesById={dates} context={context} />
                ) : (
                  <p>No conversations match this selection.</p>
                )}
                {enabled.map((layer) => {
                  const rows = matches.filter((c) => c.layer === layer)
                  return (
                    <div
                      key={layer}
                      className="grid max-h-48 gap-2 overflow-auto rounded-xl bg-white/5 p-3 text-sm"
                    >
                      <strong>
                        {layer} · {rows.length}
                      </strong>
                      {rows.map((c) => {
                        const content = (
                          <>
                            <span className="block text-xs text-moss-200">
                              {c.day && pretty(c.day) + ' · '}
                              {c.reason}
                            </span>
                            {c.title} {c.sky && ' · ' + c.sky} {c.href && '↗'}
                          </>
                        )
                        return c.href ? (
                          <Link key={c.key} href={c.href} className="hover:underline">
                            {content}
                          </Link>
                        ) : (
                          <span key={c.key}>{content}</span>
                        )
                      })}
                      {!rows.length && 'No matching items for this selection.'}
                    </div>
                  )
                })}
                {!group && selected.length === 1 && (
                  <details>
                    <summary className="cursor-pointer text-sm">Busiest months · Open Reviews</summary>
                    {focus.months.map((m) => (
                      <Link
                        key={m.month}
                        className="block py-2 text-sm text-moss-200"
                        href={monthReviewHref(m.month)}
                      >
                        {monthLabel(m.month)} · {m.count} saves ↗
                      </Link>
                    ))}
                  </details>
                )}
                {!group &&
                  selected.map((id) => (
                    <details key={id}>
                      <summary className="cursor-pointer text-sm">
                        Linked forecasts for {nameOf(index.get(id)!)} ·{' '}
                        {
                          references.filter((r) =>
                            r.forecast_links.some((l) => l.kind === 'topic' && l.target === id),
                          ).length
                        }{' '}
                        across all dates
                      </summary>
                      <ForecastLinks items={references} kind="topic" target={id} />
                    </details>
                  ))}
                <div className="flex flex-wrap gap-2">
                  <button
                    className={control}
                    onClick={() =>
                      openWith(
                        'I found ' +
                          ids.length +
                          ' saved conversations in the selection ' +
                          names +
                          ' from ' +
                          period.start +
                          ' to ' +
                          period.end +
                          '. What could I reflect on without assuming a cause?',
                      )
                    }
                  >
                    Ask Stelloquy
                  </button>
                  <Link className={control} href={patternsHref}>
                    Explore Patterns →
                  </Link>
                </div>
              </section>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
