'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { K } from '@/components/almanac'
import { FEATURE_ACCENT } from '@/components/almanac/feature-tones'

/** This section's accent (see feature-tones.ts). */
const ACCENT = FEATURE_ACCENT.insights

export type PatternTab = { id: string; label: string; count?: number; panel: ReactNode }

/**
 * The Patterns page in tabs, so the list, the sky pictures and the check-in
 * rhythms are not one long scroll. Every panel stays in the page (hidden), so
 * `#pattern-…` links still find their row: following one switches to the tab
 * that holds it, then scrolls to it.
 */
export function PatternTabs({ tabs }: { tabs: PatternTab[] }) {
  const [active, setActive] = useState(tabs[0]?.id ?? '')

  useEffect(() => {
    function reveal() {
      const id = decodeURIComponent(window.location.hash.slice(1))
      if (!id) return
      const target = document.getElementById(id)
      const panel = target?.closest<HTMLElement>('[data-pattern-tab]')
      if (!target || !panel?.hidden) return
      setActive(panel.dataset.patternTab ?? '')
      // Two frames: one for the panel to show, one for its layout.
      window.requestAnimationFrame(() => window.requestAnimationFrame(() => target.scrollIntoView({ block: 'start' })))
    }
    function onClick(e: MouseEvent) {
      const link = (e.target as Element | null)?.closest?.('a[href*="#pattern-"]')
      if (link) window.setTimeout(reveal, 0)
    }
    reveal()
    window.addEventListener('hashchange', reveal)
    document.addEventListener('click', onClick)
    return () => {
      window.removeEventListener('hashchange', reveal)
      document.removeEventListener('click', onClick)
    }
  }, [])

  if (tabs.length < 2) return <>{tabs[0]?.panel}</>

  return (
    <div className="space-y-6">
      <div role="tablist" aria-label="Patterns views" className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-full p-1" style={{ background: K.bg3, border: `1px solid ${K.line}` }}>
        {tabs.map((tab) => {
          const selected = tab.id === active
          return (
            <button key={tab.id} type="button" role="tab" id={`pattern-tab-${tab.id}`} aria-selected={selected} aria-controls={`pattern-panel-${tab.id}`}
              onClick={() => setActive(tab.id)}
              className="flex items-center gap-2 whitespace-nowrap rounded-full px-4 py-1.5 text-sm transition"
              style={{ background: selected ? `${ACCENT.base}22` : 'transparent', color: selected ? K.ink : K.inkDim, boxShadow: selected ? `inset 0 0 0 1px ${ACCENT.base}55` : 'none' }}>
              {tab.label}
              {tab.count !== undefined ? <span style={{ fontFamily: K.fMono, fontSize: 11.5, color: K.inkDim }}>{tab.count}</span> : null}
            </button>
          )
        })}
      </div>
      {tabs.map((tab) => (
        <div key={tab.id} role="tabpanel" id={`pattern-panel-${tab.id}`} aria-labelledby={`pattern-tab-${tab.id}`}
          data-pattern-tab={tab.id} hidden={tab.id !== active} className="space-y-8">
          {tab.panel}
        </div>
      ))}
    </div>
  )
}
