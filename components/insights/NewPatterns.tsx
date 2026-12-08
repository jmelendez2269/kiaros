'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { K } from '@/components/almanac'
import { FEATURE_ACCENT } from '@/components/almanac/feature-tones'
import { iaJournalFlagEnabled, patternDetailHref } from '@/lib/journal/ia-journal-routes'
import {
  markPatternsOpened,
  onPatternsOpened,
  openedThisVisitHas,
  type NewPatternCandidate,
} from '@/lib/insights/opened-patterns'

export type { NewPatternCandidate }

/** A pattern belongs to Insights: its colour, wherever it appears. */
const ACCENT = FEATURE_ACCENT.insights

/** Re-renders when any pattern is marked opened on this page. */
function useOpenedTick(): number {
  const [tick, setTick] = useState(0)
  useEffect(() => onPatternsOpened(() => setTick((t) => t + 1)), [])
  return tick
}

/**
 * The established patterns this member has not opened yet (worked out on the
 * server), at the top of Insights and Patterns. Each opens its pattern;
 * "Mark as seen" clears them all.
 */
export function NewPatterns({ patterns }: { patterns: NewPatternCandidate[] }) {
  useOpenedTick()
  const fresh = patterns.filter((p) => !openedThisVisitHas(p.id))
  if (fresh.length === 0) return null

  const iaJournal = iaJournalFlagEnabled(process.env.NEXT_PUBLIC_IA_JOURNAL)

  return (
    <section
      aria-labelledby="new-patterns-heading"
      className="grid gap-3 rounded-2xl p-5 sm:p-6"
      style={{
        border: `1px solid ${ACCENT.base}77`,
        background: `radial-gradient(90% 140% at 0% 0%, ${ACCENT.base}24, transparent 70%), ${K.bg2}`,
        boxShadow: `0 0 36px -14px ${ACCENT.base}`,
      }}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 id="new-patterns-heading" style={{ margin: 0, fontFamily: K.fMono, fontWeight: 600, fontSize: 12.5, letterSpacing: '0.01em', color: ACCENT.hi }}>
          ✦ {fresh.length === 1 ? 'A new pattern has surfaced' : `${fresh.length} new patterns have surfaced`}
        </h2>
        <button
          type="button"
          onClick={() => markPatternsOpened(fresh.map((p) => p.id))}
          className="min-h-11 rounded-full px-3 text-sm underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2"
          style={{ color: K.inkDim, background: 'transparent', border: 'none', cursor: 'pointer' }}
        >
          Mark as seen
        </button>
      </div>
      <ul className="grid gap-1.5" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
        {fresh.map((pattern) => (
          <li key={pattern.id}>
            <Link
              href={patternDetailHref(iaJournal, pattern.id)}
              onClick={() => markPatternsOpened([pattern.id])}
              className="group flex min-h-11 items-center justify-between gap-3 rounded-xl px-3 py-2 transition-colors"
              style={{ background: `${K.bg}66`, border: `1px solid ${K.line}` }}
            >
              <span className="min-w-0 truncate" style={{ fontFamily: K.fSerif, fontWeight: 500, fontSize: 19, lineHeight: 1.3, color: K.ink }}>
                {pattern.label}
              </span>
              <span className="flex shrink-0 items-center gap-2" style={{ fontFamily: K.fMono, fontWeight: 600, fontSize: 12, color: K.inkDim }}>
                {pattern.count} entries
                <span aria-hidden="true" style={{ color: ACCENT.hi }}>→</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

/**
 * A small "New" beside a pattern card's title until the member opens it.
 * Opening the card (or expanding its compact row) counts as opening it.
 */
export function NewPatternMark({ id }: { id: string }) {
  useOpenedTick()

  useEffect(() => {
    const card = document.getElementById(`pattern-${id}`)
    if (!card) return
    const open = () => markPatternsOpened([id])
    const onToggle = () => {
      if (card instanceof HTMLDetailsElement && card.open) open()
    }
    if (card instanceof HTMLDetailsElement) card.addEventListener('toggle', onToggle)
    else card.addEventListener('click', open)
    return () => {
      card.removeEventListener('toggle', onToggle)
      card.removeEventListener('click', open)
    }
  }, [id])

  if (openedThisVisitHas(id)) return null
  return (
    <span
      className="shrink-0 rounded-full px-2 py-0.5"
      style={{ fontFamily: K.fMono, fontWeight: 600, fontSize: 11, letterSpacing: '0.04em', color: K.bg, background: ACCENT.hi }}
    >
      NEW
    </span>
  )
}
