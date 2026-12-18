'use client'
import { useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import Link from 'next/link'
import { kind, hub, type Item, labels } from '@/lib/connections/model'
import { pretty } from '@/lib/insights/memories'

const colors = [
  '#393967',
  '#415082',
  '#355762',
  '#365448',
  '#4c5843',
  '#86643f',
  '#985c43',
  '#7c4e50',
  '#71465c',
  '#654479',
  '#43416a',
  '#303c5d',
]
export function Seasons({ items }: { items: Item[] }) {
  const [month, choose] = useState('')
  const rail = useRef<HTMLDivElement>(null)
  const months = new Map<string, Item[]>()
  for (const item of items) {
    const m = item.day!.slice(0, 7)
    if (!months.has(m)) months.set(m, [])
    months.get(m)!.push(item)
  }
  return (
    <section className="shell-panel min-w-0 p-5">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-2xl">Your life in seasons</h2>
        <div className="flex">
          {[-1, 1].map((d) => (
            <button
              key={d}
              className="grid size-11 place-content-center rounded-full hover:bg-white/10"
              aria-label={d === 1 ? 'Earlier months' : 'Later months'}
              onClick={() => rail.current?.scrollBy({ left: d * 252 })}
            >
              {d === 1 ? <ChevronRight /> : <ChevronLeft />}
            </button>
          ))}
        </div>
      </div>
      <div className="flex snap-x gap-3 overflow-x-auto py-2" ref={rail}>
        {Array.from(months, ([key, records]) => {
          const n = Number(key.slice(5)) - 1
          const cover =
            records.find((r) => r.detail === 'Chapter') ??
            records.find((r) => r.detail === 'Milestone') ??
            records.find((r) => kind(r.key) === 'entry') ??
            records[0]
          return (
            <button
              key={key}
              aria-expanded={month === key}
              onClick={() => choose(month === key ? '' : key)}
              className="relative flex w-60 flex-none snap-start flex-col overflow-hidden rounded-2xl border border-white/10 p-4 text-left text-white hover:border-white/60 aria-expanded:border-leather-200"
              style={{ background: 'linear-gradient(' + colors[n] + ',#161827)' }}
            >
              <svg aria-hidden viewBox="0 0 240 80" className="absolute inset-x-0 top-0 w-full">
                <circle cx={188 + Math.sin(n) * 20} cy={29} r="15" fill="#fce7c9" />
                <path d={`M0 54 Q 55 ${10 + n * 3} 138 48 T240 30 V80H0Z`} fill="#151731" opacity=".4" />
                <path d={`M0 45 Q90 94 166 ${48 - n * 2} L240 55 V80 H0Z`} fill="#141428" opacity=".5" />
              </svg>
              <span className="relative mb-12 text-sm">
                {new Date(key + '-01T12:00Z').toLocaleDateString('en-US', {
                  year: 'numeric',
                  month: 'long',
                  timeZone: 'UTC',
                })}
              </span>
              <span className="mb-2 line-clamp-2 font-display text-lg leading-tight">{cover.label}</span>
              <span className="mt-auto text-xs text-white/75">
                {month === key ? 'Close' : 'Explore'} · {records.length}{' '}
                {records.length === 1 ? 'memory' : 'memories'}
              </span>
            </button>
          )
        })}
      </div>
      {month && (
        <div className="max-h-72 overflow-y-auto">
          <button className="float-right p-3" aria-label="Close memories" onClick={() => choose('')}>
            <X size={18} />
          </button>
          {months.get(month)?.map((i) => (
            <Link
              key={i.key}
              className="block border-b border-white/10 py-2 hover:text-moss-200"
              href={kind(i.key) === 'entry' ? '/journal?entry=' + i.key.slice(6) : hub(i.key)}
            >
              <small className="block text-leather-200">
                {pretty(i.day!)} · {labels[kind(i.key)]} {i.detail}
              </small>
              {i.label} ↗
            </Link>
          ))}
        </div>
      )}
    </section>
  )
}
