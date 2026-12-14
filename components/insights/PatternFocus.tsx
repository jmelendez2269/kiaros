'use client'

import { useSearchParams } from 'next/navigation'
import { useEffect } from 'react'
import { FEATURE_ACCENT } from '@/components/almanac/feature-tones'
import { markPatternsOpened } from '@/lib/insights/opened-patterns'

const ACCENT = FEATURE_ACCENT.insights

/**
 * Opens the pattern named in `?pattern=<id>` (or `#pattern-<id>`), scrolls to
 * it and lets it glow for a moment so the eye lands on it. A pattern that was
 * new counts as opened. Works on first load and when a link is followed on
 * this page.
 */
export function PatternFocus({ newIds }: { newIds: readonly string[] }) {
  const queryId = useSearchParams().get('pattern')

  useEffect(() => {
    const hashId = window.location.hash.startsWith('#pattern-') ? window.location.hash.slice('#pattern-'.length) : null
    const patternId = queryId ?? hashId
    if (!patternId) return
    if (newIds.includes(patternId)) markPatternsOpened([patternId])
    // Wait a frame so the cards have painted before scrolling.
    const frame = window.requestAnimationFrame(() => {
      const element = document.getElementById(`pattern-${patternId}`)
      if (!element) return
      if (element instanceof HTMLDetailsElement) element.open = true
      // Open any folded group the pattern sits in, so the scroll lands on it.
      for (let el = element.parentElement?.closest('details'); el; el = el.parentElement?.closest('details')) el.open = true

      const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      element.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' })
      if (reduceMotion) return
      element.animate(
        [
          { boxShadow: `0 0 0 0 ${ACCENT.base}00` },
          { boxShadow: `0 0 0 2px ${ACCENT.base}cc, 0 0 40px -4px ${ACCENT.base}aa`, offset: 0.25 },
          { boxShadow: `0 0 0 0 ${ACCENT.base}00` },
        ],
        { duration: 2600, easing: 'ease-out' },
      )
    })
    return () => window.cancelAnimationFrame(frame)
  }, [queryId, newIds])

  return null
}
