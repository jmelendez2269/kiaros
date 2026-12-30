'use client'

import { useEffect, useId, useState, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import { K } from '@/components/almanac/tokens'
import { FEATURE_ACCENT } from '@/components/almanac/feature-tones'

const KEEP_OPEN_KEY = 'kiaros-today-keep-open'
const SESSION_KEY = 'kiaros-today-open'

function read(store: 'localStorage' | 'sessionStorage', key: string): boolean {
  try {
    return window[store].getItem(key) === '1'
  } catch {
    return false
  }
}

function write(store: 'localStorage' | 'sessionStorage', key: string, on: boolean) {
  try {
    if (on) window[store].setItem(key, '1')
    else window[store].removeItem(key)
  } catch {
    // Storage can be blocked; the section still opens and closes.
  }
}

/**
 * Everything on Today beyond the observation, the step and the check-in.
 * Closed on a new visit unless the member asks to keep it open. The cards
 * stay mounted while hidden, so the sky-turn notice can still open its popup.
 */
export function DeeperToday({ openPlans, children }: { openPlans: number; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const [keepOpen, setKeepOpen] = useState(false)
  const id = useId()

  useEffect(() => {
    const kept = read('localStorage', KEEP_OPEN_KEY)
    setKeepOpen(kept)
    const fromHash = () => {
      const target = window.location.hash ? document.getElementById(window.location.hash.slice(1)) : null
      if (!target || !document.getElementById(id)?.contains(target)) return false
      setOpen(true)
      requestAnimationFrame(() => target.scrollIntoView())
      return true
    }
    if (!fromHash() && (kept || read('sessionStorage', SESSION_KEY))) setOpen(true)
    window.addEventListener('hashchange', fromHash)
    return () => window.removeEventListener('hashchange', fromHash)
  }, [id])

  function toggle() {
    setOpen(!open)
    write('sessionStorage', SESSION_KEY, !open)
  }

  function keep(on: boolean) {
    setKeepOpen(on)
    write('localStorage', KEEP_OPEN_KEY, on)
  }

  const summary = `${openPlans ? `Your plan (${openPlans} open)` : 'Your plan'}, the full sky, this week and your season`
  return (
    <section className="grid gap-4">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-controls={id}
        className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl px-5 py-4 text-left"
        style={{ border: `1px solid ${K.line}`, background: K.bg2, color: K.ink, fontFamily: K.fBody }}
      >
        <span style={{ fontFamily: K.fMono, fontWeight: 600, fontSize: 13.5, color: FEATURE_ACCENT.today.hi }}>
          {open ? 'Show less' : 'More of today'}
        </span>
        {open ? null : (
          <span style={{ fontSize: 14, color: K.inkDim }}>
            {summary}
          </span>
        )}
        <ChevronDown aria-hidden size={16} color={K.inkDim} className={`ml-auto transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      <div id={id} hidden={!open}>
        <div className="grid gap-5">
          <label className="flex w-fit cursor-pointer items-center gap-2 px-1" style={{ fontSize: 13.5, color: K.inkDim }}>
            <input type="checkbox" checked={keepOpen} onChange={(e) => keep(e.target.checked)} style={{ accentColor: FEATURE_ACCENT.today.base }} />
            Keep this open on every visit
          </label>
          {children}
        </div>
      </div>
    </section>
  )
}
