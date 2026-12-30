'use client'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { CaptureMoment } from './CaptureMoment'
import type { Hints } from '@/lib/connections/hints'
import { ThreadMap } from './ThreadMap'
import { matchingSkies, yearItems } from '@/lib/connections/model'
import { Link2, Search, ArrowUpRight } from 'lucide-react'
import { updateConnections } from '@/app/(app)/insights/connections/actions'
import { isForecast, adjacent, bridges, hub, kind, type Edge, type Item } from '@/lib/connections/model'
import { AskStelloquyButton } from '@/components/insights/AskStelloquyButton'
import { MemoryCard } from '@/components/shared/MemoryCard'
import { pretty } from '@/lib/insights/memories'
import { Sparkles, BookOpen, Waypoints, ArrowRight } from 'lucide-react'
import {
  title,
  sourceName as type,
  discoveries,
  suggestions,
  type TransitDetail,
  type Preview,
  type selectSkies,
} from '@/lib/connections/explorer'
import { pill, panel, YearStory, SkyCompare } from './ConnectionViews'

const field = 'block w-full rounded-xl border border-border bg-stone-950 px-3 py-3 text-base text-bone'
const heading = 'font-display text-2xl leading-tight'
const meta = 'text-xs font-semibold tracking-wide text-moss-200'
const name = title
function source(i: Item) {
  const id = i.key.slice(i.key.indexOf(':') + 1)
  switch (kind(i.key)) {
    case 'moment':
      if (i.detail === 'Study') return '/insights/research?study=' + id
      return i.detail === 'Constellation'
        ? '/insights/mind-map?collection=' + encodeURIComponent(i.key)
        : undefined
    case 'forecast':
      return '/forecasts?open=' + id
    case 'take':
      return '/forecasts/topic/' + id
    case 'entry':
      return '/journal?entry=' + id
    case 'pattern':
      return '/insights/map#pattern-' + id
    case 'topic':
      return '/insights/mind-map?topic=' + encodeURIComponent(id)
  }
}
export function Connections({
  items,
  edges,
  today,
  focus,
  energy,
  oracle,
  excerpt,
  speaker,
  previews,
  aspects,
  matches,
  hints,
}: {
  hints?: Hints
  items: Item[]
  edges: Edge[]
  today: string
  focus?: string
  energy: Record<string, number>
  oracle: boolean
  excerpt?: string
  speaker: string
  previews: Record<string, Preview>
  aspects: TransitDetail[]
  matches: ReturnType<typeof selectSkies>
}) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [query, search] = useState('')
  const [filter, setFilter] = useState('')
  const [limit, more] = useState(6)
  const [selectedMonth, selectMonth] = useState('')
  const [year, setYear] = useState(today.slice(0, 4))
  const [status, say] = useState('')

  const index = new Map(items.map((i) => [i.key, i]))
  const current = focus ? index.get(focus) : undefined
  const links = current ? adjacent(edges, current.key) : []
  const paths = current ? bridges(items, edges, current.key) : []
  const linked = new Set(links.map((l) => l.key))
  const results = items
    .filter(
      (i) =>
        i !== current &&
        !linked.has(i.key) &&
        (!filter || type(i) === filter) &&
        [name(i), type(i), i.day, i.detail].join(' ').toLowerCase().includes(query.trim().toLowerCase()),
    )
    .sort(
      (a, b) =>
        Number((a.day ?? '') > today) - Number((b.day ?? '') > today) ||
        Number(isForecast(a.key)) - Number(isForecast(b.key)),
    )
  const years = Array.from(
    new Set([today.slice(0, 4), ...(items.map((i) => i.day?.slice(0, 4)).filter(Boolean) as string[])]),
  )
    .sort()
    .reverse()
  const annual = yearItems(items, edges, year)
  const skies = matchingSkies(items, current)
  const related = (i: Item) =>
    adjacent(edges, i.key)
      .map((l) => index.get(l.key)!)
      .sort((a, b) => (a.day ?? '').localeCompare(b.day ?? ''))
  function exportYear() {
    const lines = annual.map((i) =>
      [caption(i), name(i), ...related(i).map((other) => '  ↳ ' + caption(other) + ' · ' + name(other))].join(
        '\n',
      ),
    )
    const file = new Blob([['Kairos · ' + year, ...lines].join('\n\n')], { type: 'text/plain;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(file)
    a.download = 'Kairos-' + year + '.txt'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  const caption = (i: Item) =>
    [type(i), i.day, energy[i.key] ? 'Energy ' + energy[i.key] + '/5' : null].filter(Boolean).join(' · ')
  function change(c: Parameters<typeof updateConnections>[0]) {
    start(async () => {
      try {
        const res = await updateConnections(c)
        if (res.error || !res.id) {
          say(res.error ?? 'Please retry.')
          return
        }
        if (c.op === 'connect') select('Linked')
        if (c.op === 'forget') router.replace('/insights/connections')
        say(
          {
            capture: 'Moment saved. Choose something to connect it to.',
            connect: 'Connected.',
            unlink: 'Connection removed. Both originals are still saved.',
            forget: 'Moment removed.',
          }[c.op],
        )
      } catch {
        say('Unable to confirm the change. Refresh and try again.')
      }
    })
  }

  const [mode, setMode] = useState<'home' | 'library' | 'year' | 'discover'>('home')
  const [section, select] = useState(focus?.startsWith('take:') && !edges.some((e) => e.a === focus || e.b === focus) ? 'Discover' : 'Linked')
  const [trail, travel] = useState<string[]>([])
  const [manage, edit] = useState(false)
  const [loading, navigate] = useTransition()
  const [extra, show] = useState(6)
  const [homeView, fromHome] = useState<'home' | 'library' | 'year' | 'discover'>('home')
  const closest = current
    ? suggestions(
        current,
        items.filter((i) => i !== current && !linked.has(i.key)),
        hints,
      )
    : []
  const picks = discoveries(items, edges, today)
  const pathsSorted = [...paths].sort(
    (a, b) => Number(isForecast(a.item.key)) - Number(isForecast(b.item.key)),
  )
  const groups = [
    ['Linked', links.length],
    [
      'Discover',
      pathsSorted.length + closest.filter((c) => !pathsSorted.some((p) => p.item === c.item)).length,
    ],
    ['Compare skies', matches.length + skies.length],
    ['Add link', results.length],
  ] as const
  function reset() {
    say('')
    search('')
    setFilter('')
    more(6)
    show(6)
    select('Linked')
    edit(false)
  }
  function open(i: Item, back?: number) {
    if (loading || pending) return
    const parent = mode === 'home' && current ? current.key : null
    if (!parent) fromHome(mode)
    navigate(() => {
      reset()
      setMode('home')
      travel((t) => (back !== undefined ? t.slice(0, back) : parent ? [...t, parent].slice(-10) : []))
      router.push(hub(i.key))
    })
  }
  function home(next: typeof mode = 'home') {
    navigate(() => {
      reset()
      setMode(next)
      travel([])
      if (focus) router.push('/insights/connections')
    })
  }
  function display(i: Item) {
    if (kind(i.key) !== 'capture') return title(i)
    const entry = related(i).find((n) => kind(n.key) === 'entry')
    return entry ? 'Conversation linked to ' + title(entry) : title(i) + ' · ' + (i.detail ?? '')
  }
  function card(i: Item, reason?: string, action?: React.ReactNode) {
    return (
      <MemoryCard
        key={i.key}
        source={type(i)}
        day={i.day}
        title={display(i)}
        excerpt={previews[i.key]?.text}
        reason={reason}
        onOpen={() => open(i)}
        action={action}
      />
    )
  }
  function connect(i: Item) {
    return current ? (
      <button
        className={pill}
        disabled={pending || loading}
        onClick={() => change({ op: 'connect', a: current.key, b: i.key })}
      >
        <Link2 size={15} />
        Connect
      </button>
    ) : null
  }
  const library = (
    <section className="grid min-w-0 gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative min-w-0 flex-1 basis-52">
          <Search size={16} className="absolute left-3 top-4" />
          <input
            aria-label="Search library"
            type="search"
            value={query}
            onChange={(e) => {
              search(e.target.value)
              more(6)
            }}
            className={field + ' pl-10'}
            placeholder="Search by title, theme or date"
          />
        </label>
        <select
          className={pill + ' max-w-full bg-stone-950'}
          aria-label="Filter library"
          value={filter}
          onChange={(e) => {
            setFilter(e.target.value)
            more(6)
          }}
        >
          <option value="">All types</option>
          {Array.from(new Set(items.map(type)))
            .sort()
            .map((t) => (
              <option key={t}>{t}</option>
            ))}
        </select>
      </div>
      {current && (
        <p className="text-sm text-moss-200">
          Connect a record to “{display(current)}”. Already linked items are hidden.
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {results.slice(0, limit).map((i) => card(i, undefined, connect(i)))}
      </div>
      {!results.length && <p>No matches. Try another title or record a moment.</p>}
      {limit < results.length && (
        <button className={pill} onClick={() => more(limit + 6)}>
          Show more · {results.length - limit} remaining
        </button>
      )}
    </section>
  )
  const direct = current
    ? related(current).sort((a, b) =>
        current.detail === 'Chapter'
          ? (a.day ?? '').localeCompare(b.day ?? '')
          : Number(isForecast(a.key)) - Number(isForecast(b.key)) ||
            (b.day ?? '').localeCompare(a.day ?? ''),
      )
    : []
  const paired = picks
    .map(({ item }) => ({
      item,
      pair: related(item)
        .filter((i) => i.day && i.day <= today && !isForecast(i.key))
        .slice(0, 2),
    }))
    .filter(({ pair }) => pair.length === 2)
  const sectionName = groups.some(([name, count]) => section === name && (count || section === 'Add link'))
    ? section
    : 'Linked'
  return (
    <main
      className="mx-auto grid min-w-0 max-w-6xl gap-4 px-4 pb-28 pt-5 text-bone [overflow-wrap:anywhere] sm:px-6"
      aria-busy={loading}
    >
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className={meta}>INSIGHTS / YOUR LIBRARY</p>
          <h1 className="font-display text-4xl">Connections</h1>
        </div>
        <nav className="flex flex-wrap gap-2">
          {(current || focus || mode !== 'home') && (
            <button className={pill} onClick={() => home()}>
              All connections
            </button>
          )}
          {mode !== 'year' && (
            <button
              className={pill}
              onClick={() => {
                setMode('year')
                say('')
              }}
            >
              Year in review
            </button>
          )}
          <CaptureMoment
            today={today}
            inline
            onCreated={() => {
              setMode('home')
              reset()
              travel([])
              fromHome('home')
            }}
          />
        </nav>
      </header>
      <div role="status" className="text-sm text-moss-200 empty:hidden">
        {loading ? 'Opening memory…' : pending ? 'Saving…' : status}
      </div>
      {mode === 'year' ? (
        <>
          {current && (
            <button className={pill + ' justify-self-start'} onClick={() => setMode('home')}>
              ← Return to {display(current)}
            </button>
          )}
          <YearStory
            annual={annual}
            selected={selectedMonth}
            select={selectMonth}
            year={year}
            years={years}
            setYear={setYear}
            open={open}
            related={related}
            download={exportYear}
          />
        </>
      ) : !current ? (
        <>
          {focus && <p role="status">This memory is unavailable. Choose another record below.</p>}
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                ['home', 'For you', Sparkles],
                ['library', 'My memories', BookOpen],
                ['discover', 'Discover', Waypoints],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                className="flex flex-wrap items-center justify-center gap-2 rounded-2xl border border-white/10 p-3 text-sm hover:bg-white/5 aria-pressed:border-moss-200/50 aria-pressed:bg-moss-300/10"
                aria-pressed={mode === id}
                onClick={() => home(id)}
              >
                <Icon size={18} />
                {label}
              </button>
            ))}
          </div>
          {mode === 'library' ? (
            library
          ) : mode === 'discover' ? (
            <div className="grid gap-3">
              <h2 className={heading}>Follow a shared connection</h2>
              <p className="text-sm text-bone-muted">
                Each pair shares a link. Choose Through to follow that link.
              </p>
              <div className="grid gap-3 lg:grid-cols-2">
                {paired.map(({ item, pair }) => {
                  return (
                    <section key={item.key} className={panel + ' grid gap-2'}>
                      {pair.map((i) => card(i))}
                      <button className={pill} onClick={() => open(item)}>
                        Through {title(item)} →
                      </button>
                    </section>
                  )
                })}
              </div>
              {!paired.length && (
                <button className={pill} onClick={() => home('library')}>
                  Start with a memory
                </button>
              )}
            </div>
          ) : (
            <>
              <div
                className={
                  panel +
                  ' relative overflow-hidden bg-gradient-to-br from-moss-300/10 via-transparent to-violet-400/10'
                }
              >
                <div
                  aria-hidden
                  className="pointer-events-none absolute -right-12 -top-12 size-56 rounded-full border border-moss-300/20 shadow-[0_0_60px_#7ee0e322]"
                >
                  <div className="m-6 grid size-44 place-items-center rounded-full border border-dashed border-moss-300/25 text-4xl text-moss-200/40">
                    ✦
                  </div>
                </div>
                <div className="relative grid max-w-lg gap-2">
                  <span className={meta}>{picks.length ? 'PICK UP A THREAD' : 'BEGIN YOUR STORY'}</span>
                  <h2 className="font-display text-3xl">
                    {picks.length ? title(picks[0].item) : 'What would you like to remember?'}
                  </h2>
                  {picks.length ? (
                    <>
                      <p className="text-sm text-bone-muted">
                        {pretty(picks[0].item.day!)} · {picks[0].reason}
                      </p>
                      <button
                        className={pill + ' mt-2 justify-self-start bg-moss-300/10 text-moss-200'}
                        onClick={() => open(picks[0].item)}
                      >
                        Explore this memory <ArrowRight size={16} />
                      </button>
                    </>
                  ) : (
                    <button className={pill} onClick={() => home('library')}>
                      Choose two memories to link
                    </button>
                  )}
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {picks.slice(1).map(({ item, reason }) => card(item, reason))}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className={heading}>Recent memories</h2>
                <button className={pill} onClick={() => home('library')}>
                  Browse all →
                </button>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {items
                  .filter(
                    (i) =>
                      i.day &&
                      i.day <= today &&
                      ['entry', 'moment', 'capture'].includes(kind(i.key)) &&
                      !picks.some((p) => p.item === i),
                  )
                  .slice(0, 3)
                  .map((i) => card(i))}
              </div>
            </>
          )}
        </>
      ) : (
        <>
          <nav className="flex flex-wrap items-center gap-2 text-sm text-moss-200" aria-label="Memory trail">
            <button className={pill} onClick={() => home(homeView)}>
              ←{' '}
              {homeView === 'year'
                ? 'Year in review'
                : homeView === 'library'
                  ? 'My memories'
                  : homeView === 'discover'
                    ? 'Discover'
                    : 'For you'}
            </button>
            {trail.map((key, n) => {
              const prev = index.get(key)
              return prev ? (
                <button
                  key={n}
                  className="max-w-52 truncate py-2 hover:underline"
                  onClick={() => open(prev, n)}
                >
                  {display(prev)} ›
                </button>
              ) : null
            })}
          </nav>
          <section
            key={current.key}
            className={
              panel +
              ' grid gap-3 bg-gradient-to-br from-moss-300/10 to-transparent motion-safe:animate-[thread-in_.24s_ease-out]'
            }
          >
            <style>
              {'@keyframes thread-in{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}'}
            </style>
            <p className={meta}>
              {type(current)} · {current.day && pretty(current.day)}{' '}
              {energy[current.key] ? ' · Energy ' + energy[current.key] + '/5' : ''}
            </p>
            <h2 className="font-display text-3xl">{excerpt ? speaker : display(current)}</h2>
            {excerpt && (
              <blockquote className="max-h-44 overflow-auto whitespace-pre-wrap font-display text-xl">
                {excerpt}
              </blockquote>
            )}
            {previews[current.key] && (
              <p className="max-w-2xl text-sm leading-6 text-bone-muted">{previews[current.key].text}</p>
            )}
            {kind(current.key) === 'entry' && (
              <p className="text-sm text-moss-200">
                {[current.detail, previews[current.key]?.mood].filter(Boolean).join(' · ')}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              {source(current) && (
                <Link href={source(current)!} className={pill}>
                  Open {current.detail === 'Study' ? 'Study' : type(current)} <ArrowUpRight size={15} />
                </Link>
              )}
              <button
                className={pill}
                onClick={() => {
                  edit(false)
                  select('Add link')
                }}
              >
                + Add connection
              </button>
              {links.length > 0 && (
                <button
                  className={pill}
                  onClick={() => {
                    edit(!manage)
                    select('Linked')
                  }}
                >
                  {manage ? 'Done' : 'Manage links'}
                </button>
              )}
            </div>
          </section>

          <nav className="flex flex-wrap gap-2" aria-label="Explore this memory">
            {groups.map(([name, count]) =>
              name !== 'Add link' && (count || name === 'Linked') ? (
                <button
                  key={name}
                  aria-pressed={sectionName === name}
                  className={pill}
                  onClick={() => {
                    select(name)
                    show(6)
                    edit(false)
                  }}
                >
                  {name} · {count}
                </button>
              ) : null,
            )}
          </nav>
          {sectionName === 'Add link' ? (
            library
          ) : sectionName === 'Compare skies' ? (
            <SkyCompare
              key={current.key}
              matches={matches}
              aspects={aspects}
              current={current}
              index={index}
              open={open}
              previews={previews}
              moons={skies}
            />
          ) : sectionName === 'Discover' ? (
            <>
              <p className="text-sm text-bone-muted">
                These are possible connections. Choose Connect to save a direct link.
              </p>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {pathsSorted
                  .slice(0, extra)
                  .map(({ item, via }) =>
                    card(
                      item,
                      'Through ' + via.map((k) => display(index.get(k)!)).join(' and '),
                      connect(item),
                    ),
                  )}
                {closest
                  .filter((c) => !pathsSorted.some((p) => p.item === c.item))
                  .map((c) => card(c.item, c.reason, connect(c.item)))}
              </div>
              {paths.length > extra && (
                <button className={pill} onClick={() => show(extra + 6)}>
                  More suggestions
                </button>
              )}
            </>
          ) : (
            <>
              {direct.length ? (
                <>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {direct.slice(0, extra).map((i) =>
                      card(
                        i,
                        i.detail === 'Chapter'
                          ? 'Life chapter'
                          : current.detail === 'Chapter'
                            ? 'Part of this chapter'
                            : undefined,
                        manage ? (
                          <button
                            disabled={pending}
                            className={pill}
                            onClick={() =>
                              change({ op: 'unlink', id: links.find((l) => l.key === i.key)!.id })
                            }
                          >
                            Unlink
                          </button>
                        ) : undefined,
                      ),
                    )}
                  </div>
                  {direct.length > extra && (
                    <button className={pill} onClick={() => show(extra + 6)}>
                      More connections
                    </button>
                  )}
                  <details className="text-sm text-moss-200">
                    <summary className="cursor-pointer py-2">Explore as stars</summary>
                    <ThreadMap
                      key={current.key}
                      center={display(current)}
                      points={direct.map((i) => ({ ...i, label: display(i) }))}
                      onOpen={(key) => open(index.get(key)!)}
                    />
                  </details>
                </>
              ) : (
                <p>
                  No links yet.{' '}
                  {closest.length
                    ? 'Try Discover for possible matches or add a connection.'
                    : 'Add a connection to get started.'}
                </p>
              )}
              {oracle && !!links.length && (
                <div className="grid gap-2">
                  <div>
                    <AskStelloquyButton
                      focus={{ kind: 'thread', id: current.key }}
                      question={`I linked a ${type(current)} to ${links.length} other ${links.length === 1 ? 'item' : 'items'}. What might this connection be showing me, and what could I explore without assuming cause and effect?`}
                    >
                      Ask Stelloquy
                    </AskStelloquyButton>
                  </div>
                  <p className="text-xs text-bone-muted">Stelloquy sees only the names of items you already share with it. The rest stay private.</p>
                </div>
              )}
              {kind(current.key) === 'moment' && current.detail !== 'Study' && (
                <details>
                  <summary className="cursor-pointer py-2 text-sm">More options</summary>
                  <button
                    disabled={pending}
                    className={pill}
                    onClick={() => {
                      if (confirm('Delete this moment and its links? Other items will stay.'))
                        change({ op: 'forget', id: current.key.slice(7) })
                    }}
                  >
                    Delete {current.detail === 'Constellation' ? 'constellation' : 'moment'}
                  </button>
                </details>
              )}
            </>
          )}
        </>
      )}
      <p className="text-xs leading-relaxed text-bone-muted">
        {oracle ? "Stelloquy can refer to these links, naming only items you already share with it." : "Private to you."} Entries and conversations excluded from Insights stay out of Connections.
      </p>
    </main>
  )
}
