'use client'
import { useEffect, useState, useTransition } from 'react'
import Link from 'next/link'
import { MemoryCard } from '@/components/shared/MemoryCard'
import { type Context, nameOf } from '@/lib/insights/map-explorer'
import { hub } from '@/lib/connections/model'
import { readPassages, saveConstellation } from '@/app/(app)/insights/mind-map/actions'
import { KIND_META, type ChartNode } from '@/lib/insights/star-chart'
import { compareMaps, type Collection, type Interval, type Snapshot } from '@/lib/insights/map-history'

const field =
  'min-h-11 min-w-0 max-w-full rounded-xl border border-border bg-stone-950 px-3 py-2 text-sm text-bone'
const pill =
  'inline-flex min-h-11 items-center justify-center rounded-full border border-border px-4 py-2 text-sm text-bone hover:bg-white/5 disabled:opacity-50 aria-pressed:bg-moss-900 aria-pressed:text-moss-200'
const stamp = (day: string) =>
  new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(day + 'T12:00:00Z'))
const dates = (p: Interval) => stamp(p.start) + ' – ' + stamp(p.end)
export function Comparison({
  current,
  previous,
  now,
  before,
  earlier,
  choose,
}: {
  current: Snapshot
  previous: Snapshot
  now: Interval
  before: Interval
  earlier: boolean
  choose: (earlier: boolean, id?: string) => void
}) {
  const diff = compareMaps(current, previous)
  return (
    <section
      className="grid min-w-0 gap-3 rounded-2xl border border-border bg-stone-900 p-4"
      aria-label="Period comparison"
    >
      <p className="text-sm text-bone-muted">
        Choose a period to chart. Bars show the share of saves in each period. Violet is later, grey is
        earlier.
      </p>
      <div className="grid grid-cols-2 gap-2">
        {[
          { title: 'Earlier', period: before, count: previous.captureCount },
          { title: 'Later', period: now, count: current.captureCount },
        ].map(({ title, period, count }, i) => (
          <button
            key={title}
            aria-pressed={earlier === (i === 0)}
            className="rounded-xl border border-border p-3 text-left aria-pressed:border-moss-300 aria-pressed:bg-moss-900/40"
            onClick={() => choose(i === 0)}
          >
            <span className="block text-sm">
              {title} · {count} {count === 1 ? 'save' : 'saves'}
            </span>
            <span className="text-xs text-bone-muted">{dates(period)}</span>
          </button>
        ))}
      </div>
      <div className="max-h-52 overflow-auto">
        <div className="grid grid-cols-[1fr_4rem_4rem] text-right text-xs text-bone-muted">
          <span className="text-left">Star</span>
          <span>Earlier</span>
          <span>Later</span>
        </div>
        {diff.map((row) => (
          <button
            key={row.id}
            className="grid min-h-11 w-full grid-cols-[minmax(0,1fr)_4rem_4rem] items-center border-t border-border text-right text-sm tabular-nums hover:bg-white/5"
            onClick={() => choose(!row.now || (earlier && !!row.was), row.id)}
          >
            <span className="truncate text-left" style={{ color: KIND_META[row.kind].color }}>
              <span className="block">{nameOf(row)}</span>
              <span
                className="block h-1 rounded-full bg-violet-300"
                style={{ width: (100 * row.now) / Math.max(1, current.captureCount) + '%' }}
              />
              <span
                className="mt-1 block h-1 rounded-full bg-slate-400"
                style={{ width: (100 * row.was) / Math.max(1, previous.captureCount) + '%' }}
              />
            </span>
            <span>{row.was}</span>
            <span>
              {row.now} {row.was === row.now ? '' : row.now > row.was ? '↑' : '↓'}
            </span>
          </button>
        ))}
        {!diff.length && <p>No tagged saves in either period.</p>}
      </div>
    </section>
  )
}

export function CollectionTools({
  nodes,
  collections,
  selected,
  active,
  change,
}: {
  nodes: ChartNode[]
  collections: Collection[]
  selected?: string[]
  active?: Collection
  change: (key: string) => void
}) {
  const [open, show] = useState(false)
  const [chosen, pick] = useState<string[]>([])
  const [pending, start] = useTransition()
  const [error, say] = useState('')
  const [query, search] = useState('')
  return (
    <div className="grid min-w-0 gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="Saved constellations"
          value={active?.key ?? ''}
          className={field}
          onChange={(e) => change(e.target.value)}
        >
          <option value="">All stars</option>
          {collections.map((c) => (
            <option key={c.key} value={c.key}>
              {c.name} · {c.topics.length}
            </option>
          ))}
        </select>
        {active && (
          <Link className="text-sm text-moss-200 underline" href={hub(active.key)}>
            Manage links →
          </Link>
        )}
        {nodes.length > 0 && (
          <button
            className={pill}
            disabled={pending}
            aria-expanded={open}
            onClick={() => {
              show(!open)
              pick(selected ?? [])
              search('')
              say('')
            }}
          >
            {open ? 'Cancel' : '+ Save constellation'}
          </button>
        )}
      </div>
      {open && (
        <form
          className="grid gap-3 rounded-2xl border border-border bg-stone-900 p-4"
          onSubmit={(e) => {
            e.preventDefault()
            const title = String(new FormData(e.currentTarget).get('title') ?? '')
            start(async () => {
              try {
                const id = await saveConstellation(title, chosen)
                if (id) {
                  show(false)
                  change(id)
                  return
                }
              } catch {}
              say('Could not save. Check the name, access and selected stars.')
            })
          }}
        >
          <p className="text-sm text-bone-muted">
            Save a group of stars across all dates. Its lines still reflect only conversations these stars
            shared.
          </p>
          <input
            required
            className={field}
            name="title"
            maxLength={90}
            placeholder="Name your constellation"
            aria-label="Constellation name"
          />
          <input
            type="search"
            aria-label="Filter stars"
            className={field}
            value={query}
            onChange={(e) => search(e.target.value)}
            placeholder="Search all stars"
          />
          <div className="grid max-h-52 gap-1 overflow-auto sm:grid-cols-2">
            {nodes
              .filter((n) => nameOf(n).toLowerCase().includes(query.trim().toLowerCase()))
              .map((n) => (
                <label
                  key={n.id}
                  className="flex min-h-11 items-center gap-2 text-sm [overflow-wrap:anywhere]"
                >
                  <input
                    type="checkbox"
                    checked={chosen.includes(n.id)}
                    disabled={pending || (!chosen.includes(n.id) && chosen.length >= 36)}
                    onChange={(e) =>
                      pick(e.target.checked ? [...chosen, n.id] : chosen.filter((id) => id !== n.id))
                    }
                  />
                  {nameOf(n)} · {KIND_META[n.kind].label}
                </label>
              ))}
          </div>
          <button className={pill} disabled={!chosen.length || pending}>
            {pending ? 'Saving…' : 'Save constellation · ' + chosen.length}
          </button>
          {error && <p role="alert">{error}</p>}
        </form>
      )}
    </div>
  )
}

export function Trace({
  ids,
  datesById,
  context,
}: {
  context: Context[]
  ids: string[]
  datesById: Map<string, string>
}) {
  const [offset, move] = useState(0)
  const [oldest, reverse] = useState(false)
  const [state, set] = useState<Awaited<ReturnType<typeof readPassages>> | undefined>()
  const page = (oldest ? [...ids].reverse() : ids).slice(offset, offset + 3)
  const key = page.join(',')
  useEffect(() => {
    let active = true
    set(undefined)
    // Let a slider drag settle before fetching the selected star's text.
    const timer = window.setTimeout(
      () =>
        readPassages(key.split(','))
          .then((data) => {
            if (active) set(data)
          })
          .catch(() => {
            if (active) set(null)
          }),
      180,
    )
    return () => {
      window.clearTimeout(timer)
      active = false
    }
  }, [key])
  return (
    <div className="grid gap-3 rounded-xl border border-border p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display text-xl">Your memories</h3>
        <button
          className="text-xs text-moss-200 underline"
          onClick={() => {
            reverse(!oldest)
            move(0)
          }}
        >
          {oldest ? 'Newest first' : 'Oldest first'}
        </button>
      </div>
      <p className="text-xs text-bone-muted">
        {stamp(datesById.get(ids[ids.length - 1])!)} – {stamp(datesById.get(ids[0])!)}
      </p>
      {!state ? (
        <p role="status">{state === undefined ? 'Loading passages…' : 'Passages unavailable.'}</p>
      ) : (
        page.map((id) => {
          const passage = state.find((s) => s.id === id)
          const day = datesById.get(id)!
          const log = context.find((c) => c.layer === 'Check-ins' && c.day === day)
          const journal = context.find((c) => c.layer === 'Journal' && c.captures.includes(id))
          return passage ? (
            <MemoryCard
              key={id}
              compact
              title={passage.text || 'Saved conversation'}
              source={passage.whose}
              day={day}
              href={hub('capture:' + id)}
              openLabel="Open connections"
              reason={
                log || journal?.sky
                  ? 'That day · ' + [log?.title, journal?.sky || log?.sky].filter(Boolean).join(' · ')
                  : null
              }
            >
              {journal && (
                <Link
                  className="flex min-h-11 items-center border-t border-white/10 pt-2 text-sm text-moss-200 hover:underline"
                  href={journal.href}
                >
                  Read journal · {journal.title} ↗
                </Link>
              )}
            </MemoryCard>
          ) : (
            <span key={id}>This passage is no longer available.</span>
          )
        })
      )}
      {ids.length > 3 && (
        <div className="flex flex-wrap items-center justify-between text-xs">
          <button disabled={!offset} className={pill} onClick={() => move(offset - 3)}>
            Back
          </button>
          {offset + 1}–{offset + page.length} of {ids.length}
          <button disabled={offset + 3 >= ids.length} className={pill} onClick={() => move(offset + 3)}>
            Next
          </button>
        </div>
      )}
    </div>
  )
}
