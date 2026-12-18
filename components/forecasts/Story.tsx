'use client'

import { PanelButton } from './ForecastDrawer'
import Link from 'next/link'
import { useState } from 'react'
import { BookOpen, ChevronLeft, ChevronRight, Clapperboard, Orbit } from 'lucide-react'
import { hub, kind, labels, type Item, type Edge } from '@/lib/connections/model'
import { compareHref, themes, type Source } from '@/lib/forecasts/compare'
import { SourceLink } from './SourceCredit'
import type { Reading } from '@/lib/forecasts/perspectives'
import { storyGroups, storySources, yearStrip } from '@/lib/forecasts/story'
import { pretty } from '@/lib/insights/memories'
import { addDays } from '@/lib/reflections/periods'
import { verdict } from '@/lib/forecasts/reviews'

type Props = {
  rows: Reading[]
  records: Item[]
  shared: { item: Item; ids: string[] }[]
  open: (s: Source) => void
  start: string
  end: string
  span: string
  skyDays: { day: string; title: string; prompt: string; key?: string }[]
  edges?: Pick<Edge, 'a' | 'b'>[]
  today?: string
  day?: string
  lookingBack?: boolean
}
const panel =
  'grid min-w-0 content-start gap-3 rounded-3xl border border-border bg-stone-900/80 p-4 text-sm [overflow-wrap:anywhere] sm:p-5'
const quiet = 'text-sm leading-5 text-bone-muted'
const button =
  'flex min-h-11 items-center justify-center gap-1 rounded-full border border-border px-3 py-2 text-sm hover:bg-white/5 disabled:opacity-30 aria-pressed:border-current'
const title = 'font-display text-2xl leading-tight'
const layers = [
  ['Life', BookOpen, 'text-moss-200'],
  ['Forecasts', Clapperboard, 'text-rose-200'],
  ['Chart', Orbit, 'text-violet-200'],
] as const
function MemoryGroup({ group }: { group: Item[] }) {
  const first = group[0]
  const detail = group.find((i) => i.detail === 'Observation' && i.label !== first.label)
  return (
    <div className="grid min-w-0 gap-1">
      <h4 className="font-display text-xl leading-tight">{first.label}</h4>
      {detail && <p className={quiet}>{detail.label}</p>}
      <div className="flex flex-wrap gap-x-3">
        {group.map((i) => (
          <Link
            className="flex min-h-10 items-center text-moss-200 hover:underline"
            key={i.key}
            href={hub(i.key)}
            prefetch={false}
          >
            {kind(i.key) === 'moment' ? i.detail || 'Moment' : labels[kind(i.key)] || 'Memory'} →
          </Link>
        ))}
      </div>
    </div>
  )
}
function SourceRow({ source: s, why, open }: { source: Source; why: string; open: Props['open'] }) {
  return (
    <div className="grid gap-1 border-t border-white/10 py-2 first:border-0">
      <button type="button" className="min-h-11 text-left hover:underline" onClick={() => open(s)}>
        <span className="block text-xs text-rose-200">
          {s.cadence} · {s.astrologer}
        </span>
        <span className="block py-1">{s.title} →</span>
      </button>
      <div className="flex flex-wrap items-center justify-between gap-1 text-xs text-bone-muted">
        <span>{why}</span>
        <SourceLink source={s} />
      </div>
    </div>
  )
}

function Annual({ rows, records, start, shared, open, today }: Props) {
  const year = start.slice(0, 4)
  const months = yearStrip(year, records, rows)
  const max = Math.max(1, ...months.map((m) => m.memories.length))
  const [choice, pick] = useState('')
  const month = months.find((m) => m.id === choice)
  const periodRows = month
    ? rows.filter(({ source: s }) => s.starts.slice(0, 7) <= month.id && s.ends.slice(0, 7) >= month.id)
    : rows
  const sources = periodRows.map((r) => r.source)
  const items = month?.memories ?? records
  const common = themes(sources)
  const reviewed = sources.filter((s) => s.reviewed_on || s.outcome || s.reflection)
  const waiting = sources
    .filter((s) => s.outcome === 'early' || (!reviewed.includes(s) && (!today || s.ends < today)))
    .sort((a, b) => b.ends.localeCompare(a.ends))
  const highlight = items.filter((i) => i.detail === 'Milestone' || shared.some((x) => x.item.key === i.key))
  const [more, expand] = useState(2)
  return (
    <section className={panel}>
      <div className="flex flex-wrap items-center justify-between gap-1">
        <h2 className={title}>Your {year} in review</h2>
        <button
          type="button"
          className={button}
          aria-pressed={!month}
          onClick={() => {
            pick('')
            expand(2)
          }}
        >
          Full year
        </button>
      </div>
      <p className={quiet}>Select a month to revisit its memories and forecasts. Bars count memories.</p>
      <div className="grid grid-cols-6 gap-1 sm:grid-cols-12">
        {months.map((m) => (
          <button
            type="button"
            key={m.id}
            onClick={() => {
              pick(m.id)
              expand(2)
            }}
            aria-pressed={month === m}
            aria-label={m.name + ' · ' + m.memories.length + ' memories · ' + m.forecasts + ' forecasts'}
            className="grid min-w-0 justify-items-center gap-1 rounded-lg border border-white/10 bg-white/5 py-2 text-xs hover:border-moss-300 aria-pressed:border-moss-200 aria-pressed:bg-moss-900/50"
          >
            <span>{m.memories.length}</span>
            <span className="flex h-9 w-2 items-end rounded-full bg-white/10">
              <span
                className="w-full rounded-full bg-moss-300"
                style={{ height: (100 * m.memories.length) / max + '%' }}
              />
            </span>
            {m.name}
          </button>
        ))}
      </div>
      {month && (
        <Link href={compareHref(month.id + '-01', 'Month')} className="py-2 text-moss-200">
          Open {month.name} timeline →
        </Link>
      )}
      <div className="grid grid-cols-3 gap-2 text-xs text-bone-muted">
        {[
          [items.length, 'Memories'],
          [sources.length, 'Forecasts'],
          [reviewed.length, 'Reviewed'],
        ].map(([count, name]) => (
          <div key={name} className="rounded-xl bg-white/5 p-2">
            <strong className="block text-xl text-bone">{count}</strong>
            {name}
          </div>
        ))}
      </div>
      {common.length > 0 && (
        <p className={quiet}>
          Recurring tags ·{' '}
          {common
            .slice(0, 4)
            .map(([tag, by]) => '#' + tag + ' (' + by.length + ')')
            .join(' · ')}
        </p>
      )}
      {highlight.length > 0 && (
        <div>
          <h3 className="font-display text-xl">Milestones and shared memories</h3>
          {highlight.slice(0, 3).map((i) => (
            <Link key={i.key} className="block border-b border-white/10 py-3 text-moss-200" href={hub(i.key)}>
              {pretty(i.day!)} · {i.label} →
            </Link>
          ))}
        </div>
      )}
      {reviewed.length > 0 && (
        <PanelButton title="Your reviews" label={'Revisit your reviews · ' + reviewed.length}>
          <div className="max-h-64 overflow-auto">
            {reviewed.map((s) => (
              <SourceRow
                source={s}
                open={open}
                key={s.id}
                why={s.outcome ? verdict[s.outcome] : 'Reflection saved'}
              />
            ))}
          </div>
        </PanelButton>
      )}
      {waiting.length > 0 && (
        <div>
          <h3 className="font-display text-xl">Still open · {waiting.length}</h3>
          <p className={quiet}>What unfolded differently? What would you like to remember?</p>
          {waiting.slice(0, more).map((s) => (
            <SourceRow
              key={s.id}
              source={s}
              open={open}
              why={s.outcome === 'early' ? 'Previously too early to tell' : 'No review yet'}
            />
          ))}
          {more < waiting.length && (
            <button type="button" className={button} onClick={() => expand(more + 4)}>
              More open forecasts
            </button>
          )}
        </div>
      )}
      <Link href="/insights/research" className="py-2 text-moss-200">
        Explore a question in Research →
      </Link>
    </section>
  )
}

export function Story(props: Props) {
  return props.lookingBack ? (
    props.span === 'Year' ? (
      <Annual {...props} />
    ) : (
      <Link className={button} href={compareHref(props.start, 'Year') + '#review'}>
        Explore your year in review →
      </Link>
    )
  ) : (
    <Timeline {...props} />
  )
}
function Timeline({ start, end, day, records, rows, skyDays, edges = [], today, open, span }: Props) {
  const first = records
    .filter((r) => r.day && r.day >= start && r.day <= end && (!today || r.day <= today))
    .map((r) => r.day!)
    .sort()
    .at(-1)
  const initial =
    day && records.some((r) => r.day === day)
      ? day
      : (first ?? (day && day >= start && day <= end ? day : start))
  const [date, pick] = useState(initial)
  const [visible, toggle] = useState([true, true, true])
  const [all, more] = useState(false)
  function choose(d: string) {
    pick(d)
    more(false)
  }
  const groups = storyGroups(
    records.filter((i) => i.day === date),
    edges,
  )
  const sources = storySources(rows, records, date)
  const sky = skyDays.filter((t) => t.day === date)
  const count = Math.min(7, 1 + Math.round((Date.parse(end) - Date.parse(start)) / 86400000))
  const centered = addDays(date, -3)
  const lastStart = addDays(end, 1 - count)
  const from = centered < start ? start : centered > lastStart ? lastStart : centered
  const days = Array.from({ length: count }, (_, i) => addDays(from, i))
  const enabled = visible.filter(Boolean).length
  const months = span === 'Year' ? yearStrip(start.slice(0, 4), records, rows) : []
  return (
    <section className={panel}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className={title}>{span === 'Day' ? 'Your day' : 'Your timeline'}</h2>
        {span !== 'Day' && (
          <Link href={compareHref(date)} className="py-2 text-moss-200">
            Open {pretty(date)} →
          </Link>
        )}
      </div>
      <div role="group" aria-label="Timeline layers" className="flex flex-wrap gap-1">
        {layers.map(([name, Icon, color], i) => (
          <button
            key={name}
            className={button + ' ' + color + ' !px-2'}
            type="button"
            aria-label={'Show ' + name.toLowerCase() + ' layer'}
            aria-pressed={visible[i]}
            disabled={visible[i] && enabled === 1}
            onClick={() => toggle(visible.map((v, j) => (i === j ? !v : v)))}
          >
            <Icon size={15} />
            {name}
          </button>
        ))}
      </div>
      {months.length > 0 && (
        <div className="flex gap-1 overflow-x-auto">
          {months.map((m) => (
            <button
              key={m.id}
              className={button}
              aria-pressed={date.startsWith(m.id)}
              onClick={() =>
                choose(
                  m.memories
                    .map((r) => r.day!)
                    .sort()
                    .at(-1) ?? m.id + '-01',
                )
              }
            >
              {m.name}
            </button>
          ))}
        </div>
      )}
      {count > 1 && (
        <div className="grid min-w-0 gap-2">
          <div className="flex items-center justify-between text-xs text-bone-muted">
            <button
              type="button"
              className="min-h-10 px-2 disabled:opacity-30"
              disabled={from === start}
              aria-label="Back seven days"
              onClick={() => choose(addDays(date, -7) < start ? start : addDays(date, -7))}
            >
              <ChevronLeft size={16} />
            </button>
            <span>{pretty(date)} · Dots mark memories</span>
            <button
              type="button"
              className="min-h-10 px-2 disabled:opacity-30"
              disabled={from === lastStart}
              aria-label="Forward seven days"
              onClick={() => choose(addDays(date, 7) > end ? end : addDays(date, 7))}
            >
              <ChevronRight size={16} />
            </button>
          </div>
          <div className="grid grid-cols-7 gap-1">
            {days.map((d) => {
              const n = records.filter((i) => i.day === d).length
              return (
                <button
                  key={d}
                  type="button"
                  aria-label={pretty(d) + ' · ' + n + ' memories'}
                  aria-pressed={date === d}
                  className="grid min-w-0 justify-items-center gap-1 rounded-xl border border-white/10 py-2 text-xs hover:bg-white/5 aria-pressed:border-moss-200 aria-pressed:bg-moss-900/40"
                  onClick={() => choose(d)}
                >
                  <span className="text-bone-muted">{pretty(d).slice(0, 3)}</span>
                  <span>{Number(d.slice(-2))}</span>
                  <span className={'size-1.5 rounded-full ' + (n ? 'bg-moss-200' : 'bg-transparent')} />
                </button>
              )
            })}
          </div>
        </div>
      )}
      <div className="grid gap-3" aria-live="polite">
        {visible[0] && (
          <div className="grid gap-2 rounded-xl border-l-2 border-moss-300 bg-moss-900/20 p-3">
            <h3 className="text-xs uppercase tracking-wider text-moss-200">My life · {pretty(date)}</h3>
            {groups.length === 0 ? (
              <p className={quiet}>
                {today && date > today ? 'This day is still ahead.' : 'No memories recorded on this day.'}
              </p>
            ) : (
              <>
                <MemoryGroup group={groups[0]} />
                {groups.length > 1 && (
                  <PanelButton title="Other memories" label={'Other memories · ' + (groups.length - 1)}>
                    {groups.slice(1).map((group) => (
                      <MemoryGroup key={group[0].key} group={group} />
                    ))}
                  </PanelButton>
                )}
              </>
            )}
          </div>
        )}
        {visible[1] && (
          <div className="rounded-xl border-l-2 border-rose-300 bg-rose-300/5 p-3">
            <h3 className="text-xs uppercase tracking-wider text-rose-200">
              Saved forecasts · {sources.length}
            </h3>
            {!sources.length && <p className={quiet}>No selected forecasts cover this day.</p>}
            {sources.slice(0, all ? undefined : 2).map(({ source, linked }) => (
              <SourceRow
                key={source.id}
                source={source}
                open={open}
                why={linked ? 'Linked to a memory this day' : 'Covers this date'}
              />
            ))}
            {sources.length > 2 && (
              <button type="button" className={button} onClick={() => more(!all)} aria-expanded={all}>
                {all ? 'Show fewer' : 'See all ' + sources.length + ' forecasts'}
              </button>
            )}
          </div>
        )}
        {visible[2] && (
          <div className="grid gap-2 rounded-xl border-l-2 border-violet-300 bg-violet-300/5 p-3">
            <h3 className="text-xs uppercase tracking-wider text-violet-200">My chart · {pretty(date)}</h3>
            {sky.length === 0 && (
              <p className={quiet}>
                {span === 'Day'
                  ? 'No chart highlights available.'
                  : 'No highlighted contact here. Open this day for its own chart.'}
              </p>
            )}
            {sky.slice(0, 3).map((t) => (
              <div key={t.key || t.title}>
                <p>{t.title}</p>
                <p className={quiet}>{t.prompt}</p>
                {t.key && (
                  <Link
                    className="inline-block py-2 text-violet-200"
                    href={'/insights/research?type=aspect&key=' + encodeURIComponent(t.key)}
                  >
                    Study this contact →
                  </Link>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  )
}
