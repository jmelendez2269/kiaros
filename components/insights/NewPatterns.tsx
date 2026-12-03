'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { K } from '@/components/almanac'
import { FEATURE_ACCENT } from '@/components/almanac/feature-tones'
import { iaJournalFlagEnabled, patternDetailHref } from '@/lib/journal/ia-journal-routes'
import {
  markPatternsOpened,
  onPatternsOpened,
  readOpenedPatterns,
  readStoredOpenedPatterns,
  type NewPatternCandidate,
} from '@/lib/insights/opened-patterns'

/** A pattern belongs to Insights: its colour, wherever it appears. */
const ACCENT = FEATURE_ACCENT.insights

export type { NewPatternCandidate }

/**
 * The established patterns this member has not opened yet, at the top of
 * Insights and Patterns. Each opens its pattern; "Mark as seen" clears them.
 * Renders nothing until it has read this browser's opened set.
 */
export function NewPatterns({ scope, patterns }: { scope: string; patterns: NewPatternCandidate[] }) {
  const [opened, setOpened] = useState<Set<string> | null>(null)
  const idsKey = patterns.map((p) => p.id).join(',')

  useEffect(() => {
    const ids = idsKey ? idsKey.split(',') : []
    setOpened(readOpenedPatterns(scope, ids))
    return onPatternsOpened(scope, () => setOpened(readStoredOpenedPatterns(scope) ?? new Set(ids)))
  }, [scope, idsKey])

  if (!opened) return null
  const fresh = patterns.filter((p) => !opened.has(p.id))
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
          onClick={() => markPatternsOpened(scope, fresh.map((p) => p.id))}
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
              onClick={() => markPatternsOpened(scope, [pattern.id])}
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
 * Opening the card (or its compact row) counts as opening the pattern.
 */
export function NewPatternMark({ scope, id }: { scope: string; id: string }) {
  const [isNew, setIsNew] = useState(false)

  useEffect(() => {
    if (!scope) return
    const read = () => setIsNew(!(readStoredOpenedPatterns(scope)?.has(id) ?? true))
    read()
    const stop = onPatternsOpened(scope, read)
    const card = document.getElementById(`pattern-${id}`)
    const open = () => markPatternsOpened(scope, [id])
    const onToggle = () => {
      if (card instanceof HTMLDetailsElement && card.open) open()
    }
    if (card instanceof HTMLDetailsElement) card.addEventListener('toggle', onToggle)
    else card?.addEventListener('click', open)
    return () => {
      stop()
      card?.removeEventListener('toggle', onToggle)
      card?.removeEventListener('click', open)
    }
  }, [scope, id])

  if (!isNew) return null
  return (
    <span
      className="shrink-0 rounded-full px-2 py-0.5"
      style={{ fontFamily: K.fMono, fontWeight: 600, fontSize: 11, letterSpacing: '0.04em', color: K.bg, background: ACCENT.hi }}
    >
      NEW
    </span>
  )
}
