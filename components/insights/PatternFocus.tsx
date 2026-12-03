'use client'

import { useSearchParams } from 'next/navigation'
import { useEffect } from 'react'
import { FEATURE_ACCENT } from '@/components/almanac/feature-tones'

const ACCENT = FEATURE_ACCENT.insights

/**
 * Opens the pattern named in `?pattern=<id>` (a new-pattern notice links here),
 * scrolls to it and lets it glow for a moment so the eye lands on it. Works on
 * first load and when the link is followed while already on this page.
 */
export function PatternFocus() {
  const patternId = useSearchParams().get('pattern')

  useEffect(() => {
    if (!patternId) return
    // Wait a frame so the cards have painted before scrolling.
    const frame = window.requestAnimationFrame(() => {
      const element = document.getElementById(`pattern-${patternId}`)
      if (!element) return
      if (element instanceof HTMLDetailsElement) element.open = true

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
  }, [patternId])

  return null
}
