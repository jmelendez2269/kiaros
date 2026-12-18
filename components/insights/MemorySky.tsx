'use client'
import { useState } from 'react'
import Link from 'next/link'
import { PatternConstellations } from './PatternSky'
import { patternTitle } from '@/lib/insights/pattern-sky'
import { pretty, type MemoryPattern } from '@/lib/insights/memories'
import { addDays } from '@/lib/reflections/periods'
import { BookOpen, ChevronLeft, ChevronRight } from 'lucide-react'

export function MemorySky({ patterns, today }: { patterns: MemoryPattern[]; today: string }) {
  const [range, setRange] = useState(0)
  const [selection, select] = useState({ id: '', day: '' })
  const start = range ? addDays(today, 1 - range) : ''
  const shown = patterns.flatMap((p) => {
    const memories = p.memories.filter((m) => m.day >= start)
    return memories.length
      ? [{ ...p, memories, dates: memories.map((m) => m.day), count: memories.length }]
      : []
  })
  const picked = shown.find((p) => p.id === selection.id) ?? shown[0]
  function target(el: EventTarget) {
    if (!(el instanceof Element)) return
    const id = el.closest('a')?.getAttribute('data-sky-id')
    if (!id) return
    const day = el.closest('[data-sky-day]')?.getAttribute('data-sky-day') ?? ''
    if (selection.id !== id || selection.day !== day) select({ id, day })
    return true
  }
  return (
    <section aria-label="Your patterns" className="grid min-w-0 gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-bone-muted">
          Each star represents a journal entry. Choose a constellation to read your memories.
        </p>
        <div className="flex flex-wrap gap-1">
          {[0, 30, 90, 365].map((n) => (
            <button
              className="min-h-11 rounded-full px-3 text-sm aria-pressed:bg-white/10 aria-pressed:text-moss-200"
              key={n}
              aria-pressed={range === n}
              onClick={() => {
                setRange(n)
                select({ id: '', day: '' })
              }}
            >
              {n ? n + ' days' : 'All time'}
            </button>
          ))}
        </div>
      </div>
      {picked ? (
        <div className="grid min-w-0 gap-3 lg:grid-cols-[2fr_1fr]">
          <div
            className="min-w-0 self-center"


            onClick={(e) => {
              if (!e.ctrlKey && !e.metaKey && target(e.target)) e.preventDefault()
            }}
          >
            <PatternConstellations patterns={shown} phonePattern={picked} hrefBase="/insights/map" />
            {shown.length > 1 && (
              <div className="flex items-center justify-between sm:hidden">
                <button aria-label="Previous constellation" className="p-3" onClick={() => select({id:shown[(shown.indexOf(picked)+shown.length-1)%shown.length].id, day:''})}><ChevronLeft size={18}/></button>
                <span className="text-sm text-bone-muted">{shown.indexOf(picked)+1} of {shown.length} constellations</span>
                <button aria-label="Next constellation" className="p-3" onClick={() => select({id:shown[(shown.indexOf(picked)+1)%shown.length].id, day:''})}><ChevronRight size={18}/></button>
              </div>
            )}
          </div>
          <div className="shell-panel flex min-w-0 flex-col justify-center gap-2 p-4">
            <span className="text-xs text-leather-200">
              {picked.activeToday ? 'In today’s sky · ' : ''}
              {picked.count} {picked.count === 1 ? 'entry' : 'entries'}
            </span>
            <select
              aria-label="Choose a constellation"
              value={picked.id}
              className="w-full rounded-xl bg-stone-950 p-2 font-display text-xl"
              onChange={(e) => select({ id: e.target.value, day: '' })}
            >
              {shown.map((p) => (
                <option key={p.id} value={p.id}>
                  {patternTitle(p.type, p.key)}
                </option>
              ))}
            </select>
            <div aria-live="polite">
              {[...picked.memories]
                .sort((a, b) => Number(b.day === selection.day) - Number(a.day === selection.day))
                .slice(0, 3)
                .map((m) => (
                  <Link
                    key={m.id}
                    className="block border-b border-white/10 py-2 hover:text-moss-200"
                    href={'/journal?entry=' + m.id}
                  >
                    <span className="flex items-center gap-2 text-xs text-bone-muted">
                      <BookOpen size={13} />
                      {pretty(m.day)}
                    </span>
                    <span className="mt-1 line-clamp-2 font-display text-base font-normal leading-snug">
                      {m.label}<span aria-hidden="true" className="font-sans text-xs text-bone-muted">&nbsp;↗</span>
                    </span>
                  </Link>
                ))}
            </div>
            <Link className="py-2 text-sm text-moss-200" href={'/insights/map#pattern-' + picked.id}>
              Explore this pattern →
            </Link>
          </div>
        </div>
      ) : (
        <p>No matching entries in this period. Choose a longer range.</p>
      )}
      <Link href="/insights/map" className="justify-self-end text-sm text-moss-200">
        All patterns →
      </Link>
    </section>
  )
}
