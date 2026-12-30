'use client'
import Link from 'next/link'
import { useEffect, useState, type ReactNode } from 'react'
import { Sparkles, Orbit, Library, ChevronLeft, ChevronRight } from 'lucide-react'
import type { Item } from '@/lib/connections/model'
import { covers, type Source } from '@/lib/forecasts/compare'
import { linkedMemories, type Reading } from '@/lib/forecasts/perspectives'
import { verdict } from '@/lib/forecasts/reviews'
import { pretty } from '@/lib/insights/memories'
import { hub, kind, labels } from '@/lib/connections/model'
import { MemoryCard } from '@/components/shared/MemoryCard'
import { CreatorBadge } from './SourceCredit'
import { Story } from './Story'
import { Discover } from './Discover'
import { CreatorShelf } from './CreatorShelf'
import { StoryMap } from './StoryMap'
import { CompareSelection } from './CompareSelection'
import { ForecastSearch } from './ForecastSearch'
import { ForecastDrawer } from './ForecastDrawer'
import { PerspectiveExplorer } from './PerspectiveExplorer'
import { ComparisonCard } from './ComparisonCard'

const control =
  'inline-flex min-h-11 items-center justify-center gap-1 rounded-full border border-border px-3 text-sm text-moss-200 hover:bg-white/5 aria-pressed:bg-moss-900 disabled:opacity-40'
const field = 'min-h-11 min-w-0 rounded-xl border border-border bg-stone-950 p-3 text-base text-bone'
const box = 'grid min-w-0 content-start gap-3 rounded-2xl border border-border bg-stone-900/60 p-4'
const muted = 'text-sm leading-5 text-bone-muted'
function Pages({
  count,
  size,
  start,
  move,
}: {
  count: number
  size: number
  start: number
  move: (n: number) => void
}) {
  if (count <= size) return null
  return (
    <div className="flex items-center justify-between gap-2 text-sm">
      <button className={control} disabled={!start} onClick={() => move(Math.max(0, start - size))}>
        <ChevronLeft size={16} /> Back
      </button>
      <span aria-live="polite">
        {start + 1}–{Math.min(start + size, count)} of {count}
      </span>
      <button className={control} disabled={start + size >= count} onClick={() => move(start + size)}>
        Next <ChevronRight size={16} />
      </button>
    </div>
  )
}
function Memory({ item, why, children }: { item: Item; why?: string; children?: ReactNode }) {
  const type = kind(item.key)
  return (
    <MemoryCard
      compact
      title={item.label}
      source={type === 'moment' ? item.detail || 'Moment' : labels[type] || 'Memory'}
      day={item.day}
      reason={why}
      href={hub(item.key)}
      openLabel="See connections"
    >
      {children}
    </MemoryCard>
  )
}

const modes = ['discover', 'sources', 'shared', 'life', 'sky', 'review', 'matrix'] as const
type Mode = (typeof modes)[number]
type Props = {
  deck: import('@/lib/forecasts/deck').Deck
  timeline: Pick<Parameters<typeof Story>[0], 'start' | 'end' | 'span' | 'day' | 'skyDays' | 'edges'> & {
    today: string
  }
  rows: Reading[]
  records: Item[]
  shared: { item: Item; ids: string[] }[]
  sky: ReactNode
  studies: Item[]
  initialReader?: string
  periodHref: string
  capture: ReactNode
  empty: ReactNode
  importHref: string

  picked: number
}
function Browse({ records, rows, open }: Pick<Props, 'rows' | 'records'> & { open: (s: Source) => void }) {
  const byRecord = linkedMemories(rows, records)
  const [recordQuery, search] = useState('')
  const [selectedOnly, limit] = useState(false)
  const [recordOffset, flip] = useState(0)
  const memories = records.filter(
    (r) =>
      (!selectedOnly || byRecord.has(r.key)) &&
      [r.label, r.day, r.detail].join(' ').toLowerCase().includes(recordQuery.trim().toLowerCase()),
  )
  const rec = recordOffset < memories.length ? recordOffset : 0
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap gap-2">
        <input
          type="search"
          aria-label="Find a memory"
          value={recordQuery}
          onChange={(e) => {
            search(e.target.value)
            flip(0)
          }}
          className={field + ' flex-1'}
          placeholder="Find a memory"
        />
        <button
          className={control}
          aria-pressed={selectedOnly}
          onClick={() => {
            limit(!selectedOnly)
            flip(0)
          }}
        >
          Linked to forecasts · {byRecord.size}
        </button>
      </div>
      <Pages count={memories.length} size={4} start={rec} move={flip} />
      <div className="grid min-w-0 items-start gap-3 ">
        {memories.slice(rec, rec + 4).map((item) => {
          const sources = byRecord.get(item.key) ?? []
          return (
            <Memory
              key={item.key}
              item={item}
              why={
                sources.length
                  ? 'You linked this memory to ' +
                    sources.length +
                    ' ' +
                    (sources.length === 1 ? 'forecast' : 'forecasts')
                  : undefined
              }
            >
              {!!sources.length && (
                <div className="flex max-h-36 flex-wrap gap-1 overflow-auto">
                  {sources.map((s) => (
                    <button className={control + ' text-left'} key={s.id} onClick={() => open(s)}>
                      Review {s.astrologer} · {s.title} →
                    </button>
                  ))}
                </div>
              )}
            </Memory>
          )
        })}
      </div>
      {!memories.length && <p className={muted}>No memories match this filter.</p>}
    </div>
  )
}

export function ForecastBoard({
  deck,
  timeline,
  rows,
  records,
  shared,
  sky,
  capture,
  studies,
  initialReader,
  periodHref,
  empty,
  importHref,

  picked,
}: Props) {
  const [chosen, setChosen] = useState<Set<string>>(() => new Set(deck.picks))
  const chosenRows = rows.filter((r) => chosen.has(r.source.id))
  function toggle(s: Source) {
    setChosen((previous) => {
      const next = new Set(previous)
      if (next.has(s.id)) next.delete(s.id)
      else next.add(s.id)
      return next
    })
  }
  const [mode, setMode] = useState<Mode>('discover')
  const [tag, setTag] = useState('')
  const [selection, select] = useState<{ id: string; review: boolean; offset?: number }>()
  const [skyDate, focusSky] = useState('')
  const [browse, setBrowse] = useState(false)
  const row = rows.find((r) => r.source.id === selection?.id)
  const selected = mode === 'discover' || mode === 'sources' ? mode : 'shared'
  const route = (m: Mode, t: string) =>
    '#' + m + ((m === 'shared' || m === 'matrix') && t ? '/' + encodeURIComponent(t) : '')
  function go(m: Mode, t = tag) {
    setMode(m)
    setTag(t)
    select(undefined)
    const url = new URL(location.href)
    url.searchParams.delete('open')
    url.hash = route(m, t)
    window.history.replaceState(null, '', url)
    window.dispatchEvent(new Event('forecast-view'))
  }
  function open(s: Source, review = false) {
    setBrowse(false)
    select({ id: s.id, review })
    window.history.replaceState(null, '', '#forecast-' + s.id)
  }
  function choose(t: string) {
    go('shared', t)
  }
  useEffect(() => {
    function sync() {
      const [name, param] = location.hash.slice(1).split('/')
      if (
        name === 'sources' &&
        initialReader &&
        new URL(location.href).searchParams.get('open') === initialReader
      ) {
        setMode('sources')
        select({
          id: initialReader,
          review: false,
          offset: /^\d{1,6}$/.test(param ?? '') ? Number(param) : undefined,
        })
        return
      }
      if (name.startsWith('forecast-')) {
        select({ id: name.slice(9), review: false })
        return
      }
      select(undefined)
      if (modes.includes(name as Mode)) setMode(name as Mode)
      if (param)
        try {
          setTag(decodeURIComponent(param))
        } catch {
          setTag('')
        }
    }
    sync()
    window.addEventListener('hashchange', sync)
    return () => window.removeEventListener('hashchange', sync)
  }, [initialReader])
  const chart = () => go('sky'),
    review = () => go('review')
  const stories = { ...timeline, rows, records, shared, open }
  const compare = picked > 0 && (
    <div className="flex flex-wrap items-center gap-3 text-sm">
      {picked} selected
      <Link href={periodHref + '#sources'} className={control}>
        Show all forecasts →
      </Link>
    </div>
  )
  return (
    <div className="grid min-w-0 gap-3">
      <nav aria-label="Forecast views" className="grid grid-cols-3 border-b border-border">
        {(['discover', 'sources', 'shared'] as const).map((m, i) => {
          const Icon = [Sparkles, Library, Orbit][i]
          return (
            <button
              key={m}
              aria-pressed={selected === m}
              onClick={() => go(m)}
              className="flex min-h-12 items-center justify-center gap-1.5 border-b-2 border-transparent text-sm text-bone-muted hover:text-bone aria-pressed:border-leather-300 aria-pressed:text-leather-200 sm:gap-2 sm:text-base"
            >
              <Icon size={17} />
              {['Discover', 'Forecasts', 'Explore'][i]}
            </button>
          )
        })}
      </nav>
      {picked > 0 && mode !== 'sources' && <div>{compare}</div>}
      <div hidden={mode !== 'discover'} className={mode === 'discover' ? 'grid min-w-0 gap-3' : ''}>
        <>
          <Discover
            {...{ rows, open, explore: choose, chart, review, importHref }}
            deck={deck}
            skyDays={timeline.skyDays}
            focusSky={focusSky}
            reviewOne={(s) => open(s, true)}
          />
          <div className="flex flex-wrap justify-center gap-2">
            <button className={control} onClick={() => go('life')}>
              My timeline →
            </button>
            {capture}
          </div>
        </>
      </div>
      <div hidden={mode !== 'sources'}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <Link className="py-2 text-sm text-moss-200" href="/forecasts?tab=library">
            Library &amp; following →
          </Link>
          <ForecastSearch />
        </div>
        {compare}
        {initialReader && selection?.id === initialReader && !row && (
          <p role="status">This forecast is no longer available in these dates.</p>
        )}
        {rows.length ? (
          <div className="grid min-w-0 gap-3">
            <CreatorShelf
              rows={rows}
              open={open}
              selectedIds={chosen}
              onToggle={toggle}
              start={timeline.start}
              end={timeline.end}
              today={timeline.today}
            />
            <CompareSelection
              rows={chosenRows}
              today={timeline.today}
              studies={studies}
              skyDays={timeline.skyDays}
              periodHref={periodHref}
              open={open}
              chart={focusSky}
              toggle={toggle}
              clear={() => setChosen(new Set())}
            />
          </div>
        ) : (
          empty
        )}
      </div>
      {selected === 'shared' && (
        <nav className="flex flex-wrap justify-center gap-1" aria-label="Explore your story">
          {(['shared', 'life', 'sky', 'review', 'matrix'] as const).map((m, i) => (
            <button
              key={m}
              className={control + ' !px-2 sm:!px-4'}
              onClick={() => go(m)}
              aria-pressed={mode === m}
            >
              {['Story', 'Timeline', 'My chart', 'Reviews', 'More maps'][i]}
            </button>
          ))}
        </nav>
      )}
      {mode === 'shared' &&
        (rows.length ? (
          <StoryMap
            {...{ rows, records, shared, open, tag, choose }}
            chart={(day) => (day ? focusSky(day) : chart())}
            skyDays={timeline.skyDays}
          />
        ) : (
          empty
        ))}
      {mode === 'matrix' &&
        (rows.length ? (
          <PerspectiveExplorer rows={rows} shared={shared} open={open} initialTag={tag} />
        ) : (
          empty
        ))}
      <div hidden={mode !== 'life'}>
        <Story {...stories} />
        <div className="mt-3 flex flex-wrap items-center gap-3">
          {capture}
          {!!records.length && (
            <button className={control} onClick={() => setBrowse(true)}>
              Browse memories · {records.length}
            </button>
          )}
        </div>
      </div>
      {mode === 'sky' && sky}
      {skyDate && (
        <ForecastDrawer title={'My chart · ' + pretty(skyDate)} close={() => focusSky('')}>
          {timeline.skyDays
            .filter((t) => t.day === skyDate)
            .map((t) => (
              <article key={t.key} className={box + ' mb-3'}>
                <h3 className="text-violet-200">{t.title}</h3>
                <p className="font-display text-xl">{t.prompt}</p>
                {t.key && (
                  <Link
                    className="text-sm text-moss-200"
                    href={'/insights/research?type=aspect&key=' + encodeURIComponent(t.key)}
                  >
                    Study this influence →
                  </Link>
                )}
              </article>
            ))}
        </ForecastDrawer>
      )}
      {mode === 'review' && (
        <div className={box}>
          <Story {...stories} open={(s) => open(s, true)} lookingBack />
          {timeline.span !== 'Year' && (
            <>
              <h2 className="font-display text-2xl">Review a forecast</h2>
              {!rows.length ? (
                empty
              ) : (
                <div className="grid max-h-[55vh] overflow-y-auto">
                  {rows.map(({ source: s }) => (
                    <button
                      key={s.id}
                      className="flex items-center gap-3 border-t border-border py-3 text-left text-sm"
                      onClick={() => open(s, true)}
                    >
                      <CreatorBadge name={s.astrologer} />
                      <span className="flex-1">
                        {s.astrologer} · {s.title}
                        <span className={'block ' + muted}>
                          {pretty(s.starts)} · {s.outcome ? verdict[s.outcome] : 'No overall review yet'}
                        </span>
                      </span>
                      Review →
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}
      {browse && (
        <ForecastDrawer title="Browse memories" close={() => setBrowse(false)}>
          <Browse {...{ records, rows, open }} />
        </ForecastDrawer>
      )}
      {row && (
        <ForecastDrawer title={selection?.review ? 'Private review' : 'Forecast'} close={() => go(mode)}>
          <ComparisonCard
            key={row.source.id}
            {...row}
            skyDays={timeline.skyDays}
            today={timeline.today}
            initialSearch={selection?.offset}
            review={selection?.review}
            choices={records.filter(
              (i) => i.day && covers(row.source, i.day) && !row.linked.some((l) => l.key === i.key),
            )}
          />
        </ForecastDrawer>
      )}
    </div>
  )
}
