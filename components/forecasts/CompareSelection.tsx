'use client'
import Link from 'next/link'
import { creatorTint, ForecastPortrait } from './ForecastPortrait'
import { demoChannel } from '@/lib/forecasts/model'
import { useMemo, useState, useRef, useEffect } from 'react'
import { ArrowLeftRight, ChevronRight, X } from 'lucide-react'
import { kind, labels, type Item } from '@/lib/connections/model'
import { tagsIn, type Source } from '@/lib/forecasts/compare'
import { comparisonDetails, destination, passage } from '@/lib/forecasts/selection'
import type { Reading } from '@/lib/forecasts/perspectives'
import { pretty } from '@/lib/insights/memories'
import { ForecastDrawer } from './ForecastDrawer'
import { SourceLink } from './SourceCredit'
import type { Story } from './Story'

const chip =
  'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full border border-white/15 px-3 text-sm hover:bg-white/10 aria-pressed:border-leather-300 aria-pressed:bg-leather-300/10'
const accent =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-leather-300 px-4 text-sm font-semibold text-stone-950 hover:bg-leather-200'
const name = (s: Source) => s.astrologer.split(' · ')[0]
type Props = {
  rows: Reading[]
  today: string
  studies: Item[]
  skyDays: Parameters<typeof Story>[0]['skyDays']
  periodHref: string
  open: (s: Source) => void
  chart: (day: string) => void
  toggle: (s: Source) => void
  clear: () => void
}

export function CompareSelection(props: Props) {
  const { rows, toggle, clear } = props
  const [show, set] = useState(false)
  const bar = useRef<HTMLDivElement>(null)
  const previous = useRef(rows.length)
  useEffect(() => {
    if (
      rows.length > previous.current &&
      bar.current &&
      bar.current.getBoundingClientRect().bottom > window.innerHeight
    )
      bar.current.scrollIntoView({ block: 'nearest' })
    previous.current = rows.length
  }, [rows.length])
  if (!rows.length) return null
  return (
    <>
      <div
        role="region"
        ref={bar}
        aria-label="Selected forecasts"
        className="sticky bottom-2 z-10 scroll-mb-6 flex min-w-0 flex-wrap items-center gap-2 rounded-2xl border border-leather-300/40 bg-stone-950 p-2 shadow-xl"
      >
        <div className="flex min-w-0 flex-1 basis-20 [scrollbar-width:thin] gap-1 overflow-x-auto">
          {rows.map(({ source: s }) => (
            <button
              key={s.id}
              className={chip + ' shrink-0'}
              aria-label={'Remove ' + s.astrologer + ' ' + s.title}
              onClick={() => toggle(s)}
            >
              <span style={{ color: creatorTint(s.astrologer, s.channel) }}>{name(s)}</span>
              <X size={13} />
            </button>
          ))}
        </div>
        {rows.length === 1 ? (
          <span role="status" className="px-2 text-sm text-leather-200">
            Pick one more
          </span>
        ) : (
          <button className={accent} onClick={() => set(true)}>
            <ArrowLeftRight size={16} />
            Compare {rows.length}
          </button>
        )}
        {rows.length > 1 && (
          <button className="min-h-11 px-2 text-xs text-bone-muted" onClick={clear}>
            Clear
          </button>
        )}
      </div>
      {show && (
        <ForecastDrawer wide title="Side by side" close={() => set(false)}>
          <Comparison {...props} />
        </ForecastDrawer>
      )}
    </>
  )
}

function Comparison({ rows, today, open, skyDays, chart, studies, periodHref }: Props) {
  const { topics, memories, related } = useMemo(() => comparisonDetails(rows, today), [rows, today])
  const [tag, choose] = useState(topics.find(([, n]) => n === rows.length)?.[0] ?? '')
  const [index, set] = useState(0)
  const memory = memories[index]
  const day = memory?.item.day
  const study =
    tag && studies.find((i) => !related.some((r) => r.item.key === i.key) && tagsIn(i.label, true).has(tag))
  const href =
    periodHref +
    rows.map((r) => '&pick=' + encodeURIComponent(r.source.id)).join('') +
    '#shared' +
    (tag ? '/' + encodeURIComponent(tag) : '')
  return (
    <div className="grid min-w-0 gap-4">
      {topics.length > 0 && (
        <div
          role="group"
          aria-label="Compare by topic"
          className="flex max-h-28 flex-wrap gap-1 overflow-y-auto"
        >
          <button className={chip} aria-pressed={!tag} onClick={() => choose('')}>
            Opening lines
          </button>
          {topics.map(([topic, count]) => (
            <button
              key={topic}
              className={chip + ' capitalize'}
              aria-pressed={tag === topic}
              onClick={() => choose(topic)}
            >
              {topic} · {count}
            </button>
          ))}
        </div>
      )}
      <div className="grid grid-cols-2 gap-2 sm:gap-3">
        {rows.map(({ source: s }) => {
          const tint = creatorTint(s.astrologer, s.channel)
          const text = passage(s, tag)
          return (
            <article
              key={s.id}
              className="flex min-w-0 flex-col gap-2 rounded-2xl border p-3 sm:p-4"
              style={{ borderColor: tint + '44', backgroundColor: tint + '12' }}
            >
              <button className="grid gap-1 text-left" onClick={() => open(s)}>
                <span
                  className="flex flex-wrap items-center gap-2 font-display text-xl leading-tight"
                  style={{ color: tint }}
                >
                  <span className="hidden size-10 sm:block">
                    <ForecastPortrait name={s.astrologer} channel={s.channel} />
                  </span>
                  {name(s)}
                  <ChevronRight className="shrink-0" size={16} />
                </span>
                <span className="text-xs text-bone-muted">
                  {s.cadence} · {pretty(s.starts)}
                </span>
                <span className="text-xs">
                  {demoChannel(s.channel) ? s.title.replace(/ · \d{2,4}-\d\d$/, '') : s.title}
                </span>
                <span className="mt-2 text-xs text-bone-muted">
                  {demoChannel(s.channel)
                    ? 'Demo passage'
                    : s.origin === 'import'
                      ? 'Imported passage'
                      : s.origin === 'note'
                        ? 'Your saved note'
                        : 'Saved text'}
                </span>
                <span className="text-sm leading-relaxed sm:text-base">
                  {text || (tag ? 'No matching passage' : 'No saved text')}
                </span>
              </button>
              {!demoChannel(s.channel) && (
                <div className="mt-auto pt-2">
                  <SourceLink source={s} />
                </div>
              )}
            </article>
          )
        })}
      </div>
      {memory ? (
        <section className="grid gap-2 rounded-2xl border border-moss-200/25 bg-moss-200/5 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-moss-200">
            <h3>What happened · {pretty(day!)}</h3>
            {memories.length > 1 && (
              <button className={chip} onClick={() => set((index + 1) % memories.length)}>
                Memory {index + 1} of {memories.length}
                <ChevronRight size={15} />
              </button>
            )}
          </div>
          <Link href={destination(memory.item)} className="font-display text-xl hover:underline">
            {memory.item.label} →
          </Link>
          <p className="text-xs text-bone-muted">
            Linked to{' '}
            {memory.ids.size === rows.length
              ? 'all selected forecasts'
              : rows
                  .filter((r) => memory.ids.has(r.source.id))
                  .map((r) => name(r.source))
                  .join(', ')}
          </p>
          {day && skyDays.some((s) => s.day === day) && (
            <button className={chip + ' justify-self-start'} onClick={() => chart(day)}>
              My chart that day →
            </button>
          )}
        </section>
      ) : (
        <p className="text-sm text-bone-muted">
          No memories linked yet. Open a forecast and choose My life to connect one.
        </p>
      )}
      {related.length > 0 && (
        <div className="flex max-h-36 flex-wrap gap-2 overflow-auto">
          {related.map(({ item: i }) => (
            <Link key={i.key} href={destination(i)} className={chip}>
              {kind(i.key) === 'moment' ? i.detail : labels[kind(i.key)]} · {i.label} →
            </Link>
          ))}
        </div>
      )}
      {study && (
        <Link
          href={destination(study)}
          className="grid gap-1 rounded-2xl border border-violet-300/30 p-3 text-sm hover:bg-white/5"
        >
          <span className="text-xs text-violet-200">Suggested research · Also mentions {tag}</span>
          {study.label} →
        </Link>
      )}
      <Link prefetch={false} className={accent + ' justify-self-center'} href={href}>
        Explore these forecasts →
      </Link>
    </div>
  )
}
