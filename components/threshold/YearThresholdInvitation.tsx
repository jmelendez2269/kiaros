'use client'

import Link from 'next/link'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Frame, K, Kicker } from '@/components/almanac'

interface Props {
  planYear: number
  priorYear: number
  /** No Blueprint for planYear yet. */
  pending: boolean
  /** December (the closing year is still being lived) or from Jan 1 (it has closed). */
  phase: 'closing' | 'open'
  /**
   * localStorage key, per member, year and phase, recording that the
   * invitation popped up. It pops once in December and once more from Jan 1.
   */
  storageKey: string
  /**
   * Other auto-opening things on Today (the period review). Rendered only on
   * visits where this invitation does not pop up, so two dialogs never stack.
   */
  children?: ReactNode
}

function readSeen(key: string): boolean {
  try { return window.localStorage.getItem(key) === '1' } catch { return true }
}
function markSeen(key: string) {
  try { window.localStorage.setItem(key, '1') } catch { /* private mode: it may pop up again, which is harmless */ }
}

/**
 * The invitation to cross into the new planner year. Pops up once per device
 * in December and once more from Jan 1, when the closing year is whole and
 * its full Unwrapped can open; otherwise it waits as a card on Today until the
 * member has crossed. It never builds anything: Begin opens /threshold.
 */
export function YearThresholdInvitation({ planYear, priorYear, pending, phase, storageKey, children }: Props) {
  const [mode, setMode] = useState<'checking' | 'open' | 'closed'>('checking')
  const beginRef = useRef<HTMLAnchorElement>(null)
  const cardLinkRef = useRef<HTMLAnchorElement>(null)
  const [poppedThisVisit, setPoppedThisVisit] = useState(false)

  useEffect(() => {
    // A re-run after this visit's pop-up opened (React's dev double effects)
    // finds the mark it just wrote: keep the pop-up open rather than close it.
    if (readSeen(storageKey)) { setMode((m) => (m === 'open' ? m : 'closed')); return }
    markSeen(storageKey)
    setPoppedThisVisit(true)
    setMode('open')
  }, [storageKey])

  useEffect(() => {
    if (mode !== 'open') return
    beginRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setMode('closed')
      cardLinkRef.current?.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [mode])

  function close() {
    setMode('closed')
    cardLinkRef.current?.focus()
  }

  const closed = phase === 'open'
  const line = pending
    ? closed
      ? `${priorYear} has closed. Look back at the whole of it, then set the intentions ${planYear} will be built around.`
      : `Before ${planYear} is mapped, look back at the year you lived and set the intentions it will be built around.`
    : closed
      ? `${priorYear} has closed, and the whole year is there to look back on. Your ${planYear} Blueprint was shaped around your ${priorYear} intentions; set new ones in your own words.`
      : `Your ${planYear} Blueprint was shaped around your ${priorYear} intentions. Look back, and set new ones in your own words.`
  const title = closed ? `${planYear} is here` : pending ? `Your ${priorYear} is closing` : `Cross into ${planYear}`

  return (
    <>
      <Frame tone="umber" padding={18}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="max-w-xl">
            <Kicker>{priorYear} → {planYear}</Kicker>
            <p style={{ fontFamily: K.fDisplay, fontSize: 22, color: K.ink, margin: '6px 0 4px' }}>
              {title}
            </p>
            <p style={{ color: K.inkDim, fontSize: 14, lineHeight: 1.55, margin: 0 }}>{line}</p>
          </div>
          <Link ref={cardLinkRef} href="/threshold" className="rounded-full border border-white/20 px-4 py-2 text-sm hover:bg-white/10" style={{ color: K.ink }}>
            {pending ? `Cross into ${planYear} →` : 'Set my intentions →'}
          </Link>
        </div>
      </Frame>

      {mode === 'open' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="threshold-invite-title"
          className="fixed inset-0 z-[95] flex items-center justify-center p-4"
          style={{ background: 'rgba(8,10,17,0.86)' }}
          onClick={(e) => { if (e.target === e.currentTarget) close() }}
        >
          <div className="shell-panel w-full max-w-md space-y-5 px-7 py-9 text-center">
            <p className="shell-kicker">{priorYear} → {planYear}</p>
            <h2 id="threshold-invite-title" className="font-serif text-3xl text-bone">
              {closed || !pending ? `${planYear} is here` : `Your ${priorYear} is closing`}
            </h2>
            <p className="leading-relaxed text-bone-muted">
              {line} It takes a few minutes, and nothing is built until you say so.
            </p>
            <div className="flex flex-col items-center gap-3 pt-1 sm:flex-row sm:justify-center">
              <Link ref={beginRef} href="/threshold" className="rounded-2xl border border-leather-400/50 bg-leather-500/35 px-6 py-3 font-medium text-bone shadow-glow hover:bg-leather-500/45">
                Begin
              </Link>
              <button type="button" onClick={close} className="rounded-2xl border border-white/15 px-5 py-3 text-sm text-bone-muted hover:text-bone">
                Later
              </button>
            </div>
            <p className="text-xs text-bone-muted/70">It will wait for you on Today.</p>
          </div>
        </div>
      )}

      {mode === 'closed' && !poppedThisVisit ? children : null}
    </>
  )
}
