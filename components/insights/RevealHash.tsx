'use client'

import { useEffect } from 'react'

/**
 * Opens any collapsed section that holds the element a link points to, so
 * `#pattern-…` links from the constellations still land on their row when
 * that row sits inside a "see more" group. Renders nothing.
 */
export function RevealHash() {
  useEffect(() => {
    function reveal() {
      const id = decodeURIComponent(window.location.hash.slice(1))
      if (!id) return
      const target = document.getElementById(id)
      if (!target) return
      let opened = false
      for (let el = target.parentElement?.closest('details'); el; el = el.parentElement?.closest('details')) {
        if (!el.open) {
          el.open = true
          opened = true
        }
      }
      if (opened) target.scrollIntoView({ block: 'start' })
    }
    reveal()
    window.addEventListener('hashchange', reveal)
    document.addEventListener('click', onClick)
    function onClick(e: MouseEvent) {
      const link = (e.target as Element | null)?.closest?.('a[href*="#pattern-"]')
      // The hash may not change if the link was already the current one.
      if (link) window.setTimeout(reveal, 0)
    }
    return () => {
      window.removeEventListener('hashchange', reveal)
      document.removeEventListener('click', onClick)
    }
  }, [])
  return null
}
