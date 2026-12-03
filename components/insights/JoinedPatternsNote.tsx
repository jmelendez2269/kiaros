'use client'

import Link from 'next/link'
import { K } from '@/components/almanac'
import { FEATURE_ACCENT } from '@/components/almanac/feature-tones'
import { iaJournalFlagEnabled, patternDetailHref } from '@/lib/journal/ia-journal-routes'
import type { JoinedPattern } from '@/lib/journal/pattern-discoveries'

/** A pattern belongs to Insights: its colour, wherever this note appears. */
const ACCENT = FEATURE_ACCENT.insights

/** Past this many, the rest are counted rather than listed. */
const MAX_SHOWN = 3

function lineFor(pattern: JoinedPattern): string {
  if (pattern.status === 'surfaced') return `A new pattern has surfaced: ${pattern.label}, now ${pattern.count} entries.`
  if (pattern.status === 'established') {
    const others = pattern.count - 1
    return `Joined ${others} other ${others === 1 ? 'entry' : 'entries'} written under ${pattern.label}.`
  }
  return `${pattern.label} is starting to form, ${pattern.count} entries so far.`
}

/**
 * Shown under a composer once an entry is saved: the patterns it was written
 * under, each opening that pattern on the Patterns page. Names and counts only.
 */
export function JoinedPatternsNote({ patterns }: { patterns: JoinedPattern[] }) {
  if (patterns.length === 0) return null
  const iaJournal = iaJournalFlagEnabled(process.env.NEXT_PUBLIC_IA_JOURNAL)
  const shown = patterns.slice(0, MAX_SHOWN)
  const more = patterns.length - shown.length
  const surfaced = patterns.some((p) => p.status === 'surfaced')

  return (
    <div
      role="status"
      aria-live="polite"
      className="grid gap-1.5 rounded-xl px-4 py-3"
      style={{
        border: `1px solid ${ACCENT.base}${surfaced ? '88' : '44'}`,
        background: `linear-gradient(to right, ${ACCENT.base}${surfaced ? '22' : '12'}, transparent 80%), ${K.bg2}`,
        boxShadow: surfaced ? `0 0 28px -10px ${ACCENT.base}` : 'none',
      }}
    >
      <span style={{ fontFamily: K.fMono, fontWeight: 600, fontSize: 12, letterSpacing: '0.01em', color: ACCENT.hi }}>
        {surfaced ? '✦ Under this entry’s sky' : 'Under this entry’s sky'}
      </span>
      <ul className="grid gap-1" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
        {shown.map((pattern) => (
          <li key={pattern.id}>
            <Link
              href={patternDetailHref(iaJournal, pattern.id)}
              className="inline-flex min-h-8 items-baseline gap-1.5 underline-offset-4 hover:underline"
              style={{
                fontFamily: K.fSerif,
                fontSize: pattern.status === 'surfaced' ? 17 : 15.5,
                lineHeight: 1.45,
                color: pattern.status === 'forming' ? K.inkDim : K.ink,
              }}
            >
              {lineFor(pattern)}
              <span aria-hidden="true" style={{ color: ACCENT.hi }}>→</span>
            </Link>
          </li>
        ))}
      </ul>
      {more > 0 ? (
        <span style={{ fontSize: 12.5, color: K.inkDim }}>
          And {more} more {more === 1 ? 'sky' : 'skies'} you have written under before.
        </span>
      ) : null}
    </div>
  )
}
