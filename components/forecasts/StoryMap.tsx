'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import { BookHeart, ChevronLeft, ChevronRight, Orbit, ArrowUpRight } from 'lucide-react'
import { hub } from '@/lib/connections/model'
import { perspective } from '@/lib/forecasts/compare'
import { perspectiveGraph } from '@/lib/forecasts/perspective-graph'
import { storyBranches } from '@/lib/forecasts/story-map'
import { pretty } from '@/lib/insights/memories'
import { CreatorBadge } from './SourceCredit'
import type { Story } from './Story'

type Props = Pick<Parameters<typeof Story>[0], 'rows' | 'records' | 'shared' | 'open' | 'skyDays'> & {
  tag: string
  choose: (tag: string) => void
  chart: (day?: string) => void
}

const chip =
  'inline-flex shrink-0 min-h-11 items-center justify-center gap-1.5 rounded-full border border-white/15 px-3 text-sm hover:bg-white/10 aria-pressed:bg-violet-300/15 aria-pressed:border-violet-300 aria-pressed:text-violet-100'

function Fork({ single, reverse = false }: { single: boolean; reverse?: boolean }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 100 24"
      preserveAspectRatio="none"
      className={'h-6 w-full text-violet-200/60 ' + (reverse ? 'rotate-180' : '')}
    >
      <path
        d={
          single
            ? 'M50 0 V24'
            : 'M50 0 V5 Q50 12 44 12 H29 Q25 12 25 19 V24 M50 5 Q50 12 56 12 H71 Q75 12 75 19 V24'
        }
        vectorEffect="non-scaling-stroke"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
      />
    </svg>
  )
}

export function StoryMap({ rows, records, shared, tag, choose, open, chart, skyDays }: Props) {
  const { topics } = useMemo(() => perspectiveGraph(rows, shared), [rows, shared])
  const [offset, move] = useState(0)
  const [index, pick] = useState(0)
  const topic = topics.find((t) => t.tag === tag) ?? topics[0]
  const branches = useMemo(
    () =>
      topic
        ? storyBranches(
            rows,
            records,
            shared,
            new Set([...topic.links].map((k) => k.slice('source:'.length))),
          )
        : [],
    [topic, rows, records, shared],
  )
  const pos = offset < branches.length ? offset : 0
  const branch = branches[pos]
  if (!topic || !branch)
    return (
      <div className="rounded-3xl border border-border p-4 text-sm text-bone-muted">
        Import a forecast with topics such as work or rest to see its story.
      </div>
    )
  const { pair, memories } = branch
  const memory = memories[index] ?? memories[0]
  const contact = memory && skyDays.find((t) => t.day === memory.item.day)
  const single = pair.length === 1
  return (
    <section
      aria-label="Forecast story map"
      className="grid min-w-0 rounded-3xl border border-white/10 bg-[radial-gradient(ellipse_at_center,rgba(153,120,221,.13),transparent_75%)] p-3 sm:p-5"
    >
      <div className="flex min-w-0 gap-2 overflow-x-auto pb-2" role="group" aria-label="Forecast topics">
        {topics.map((t) => (
          <button
            type="button"
            key={t.key}
            className={chip}
            aria-pressed={topic.key === t.key}
            onClick={() => {
              move(0)
              pick(0)
              choose(t.tag)
            }}
          >
            <span className="max-w-40 truncate">{t.label}</span>
            <span className="grid size-6 place-items-center rounded-full bg-white/10 text-xs">
              {t.links.size}
            </span>
          </button>
        ))}
      </div>
      <div className="mx-auto grid w-full min-w-0 max-w-2xl pt-1 text-center">
        <div className="flex items-center justify-center gap-2" aria-live="polite">
          {branches.length > 1 && (
            <button
              type="button"
              aria-label="Previous forecasts"
              className={chip}
              onClick={() => {
                move((pos + branches.length - 1) % branches.length)
                pick(0)
              }}
            >
              <ChevronLeft size={17} />
            </button>
          )}
          <div className="min-w-0 px-2">
            <h3 className="truncate font-display text-2xl capitalize">{topic.tag}</h3>
            {branches.length > 1 && (
              <span className="text-xs text-bone-muted">
                View {pos + 1} of {branches.length}
              </span>
            )}
          </div>
          {branches.length > 1 && (
            <button
              type="button"
              aria-label="Next forecasts"
              className={chip}
              onClick={() => {
                move((pos + 1) % branches.length)
                pick(0)
              }}
            >
              <ChevronRight size={17} />
            </button>
          )}
        </div>
        <Fork single={single} />
        <div
          className={'grid min-w-0 gap-2 ' + (single ? 'mx-auto w-full max-w-xs' : 'grid-cols-2 sm:gap-4')}
        >
          {pair.map((s, i) => {
            const text = perspective(s.note, topic.tag, s.origin === 'import').replace(
              /^#[\p{L}\p{N}_-]+\s+/u,
              '',
            )
            return (
              <button
                type="button"
                key={s.id}
                className={
                  'flex min-w-0 flex-col items-center gap-1 rounded-2xl border px-2 py-3 hover:bg-white/10 sm:px-4 ' +
                  (i ? 'border-sky-300/30 bg-sky-300/5' : 'border-amber-300/30 bg-amber-300/5')
                }
                title={s.astrologer + ' · ' + s.title}
                onClick={() => open(s)}
              >
                <CreatorBadge name={s.astrologer} />
                <span className="inline-flex max-w-full items-center gap-1 text-sm font-medium">
                  <span className="truncate">{s.astrologer.split(' · ')[0]}</span>
                  <ArrowUpRight size={14} aria-hidden className="shrink-0" />
                </span>
                <span className="text-xs text-bone-muted">
                  {s.cadence} · {pretty(s.starts)}
                </span>
                <span className="mt-1 text-xs text-violet-200">
                  {s.origin === 'import'
                    ? 'Imported passage'
                    : s.origin === 'note'
                      ? 'Private note'
                      : 'Saved text'}
                </span>
                <span className="line-clamp-4 text-sm leading-5 [overflow-wrap:anywhere]">
                  {text.slice(0, 240)}
                  {text.length > 240 ? '…' : ''}
                </span>
              </button>
            )
          })}
        </div>
        {memory ? (
          <>
            <Fork single={single} reverse />
            {contact && (
              <>
                <button
                  type="button"
                  className="mx-auto grid w-full max-w-sm gap-1 rounded-2xl border border-violet-300/30 bg-violet-300/10 p-2 hover:bg-violet-300/20"
                  onClick={() => chart(contact.day)}
                >
                  <span className="flex items-center justify-center gap-1 text-xs text-violet-200">
                    <Orbit size={15} />
                    Sky on {pretty(contact.day)}
                    <ChevronRight size={15} />
                  </span>
                  <span className="text-sm">{contact.title}</span>
                </button>
                <span aria-hidden className="mx-auto h-4 border-l border-violet-200/60" />
              </>
            )}
            <Link
              className="mx-auto grid w-full max-w-sm gap-1 rounded-2xl border border-teal-300/30 bg-teal-300/10 p-3 hover:bg-teal-300/20"
              href={hub(memory.item.key)}
            >
              <span className="flex items-center justify-center gap-1 text-xs text-teal-200">
                <BookHeart size={15} />
                My life · {pretty(memory.item.day!)}
                <ChevronRight size={15} />
              </span>
              <span className="line-clamp-2 font-display text-xl leading-tight">{memory.item.label}</span>
              <span className="line-clamp-1 text-xs text-bone-muted">
                {memory.by.length > 1
                  ? 'Linked to both forecasts'
                  : 'Linked to ' + memory.by[0].astrologer.split(' · ')[0]}
              </span>
            </Link>
            {memories.length > 1 && (
              <button
                type="button"
                className="mx-auto min-h-11 text-sm text-teal-200"
                onClick={() => pick((index + 1) % memories.length)}
              >
                Next linked memory · {index + 1} of {memories.length} →
              </button>
            )}
          </>
        ) : (
          <p className="mt-4 text-sm text-bone-muted">Open a forecast to link a memory from this period.</p>
        )}
      </div>
    </section>
  )
}
