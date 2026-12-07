'use client'

import Link from 'next/link'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Frame, K, Kicker } from '@/components/almanac'
import { quietUntil, REMIND_DAYS, stillQuiet, type ThresholdAccess } from '@/lib/threshold/state'

interface Props {
  planYear: number
  priorYear: number
  /** No Blueprint for planYear yet. */
  pending: boolean
  /** December (the closing year is still being lived) or from Jan 1 (it has closed). */
  phase: 'closing' | 'open'
  access: ThresholdAccess
  /** Device storage keys for this member, year and phase (thresholdStorageKeys). */
  storageKeys: { pop: string; hide: string }
  /**
   * Other auto-opening things on Today (the period review). Rendered only on
   * visits where this invitation does not pop up, so two dialogs never stack.
   */
  children?: ReactNode
}

type Mode = 'checking' | 'open' | 'card' | 'hidden'

function read(key: string): string | null {
  try { return window.localStorage.getItem(key) } catch { return null }
}
function write(key: string, value: string) {
  try { window.localStorage.setItem(key, value) } catch { /* private mode: it may come back sooner, which is harmless */ }
}

/**
 * The invitation to cross into the new planner year. It pops up at most once
 * a week, waits as a card on Today, and "Remind me in a day" quiets both
 * until tomorrow. Closing it (✕, Escape or outside) leaves the card on Today. Jan 1 starts fresh, since the closing year is then whole. The sidebar
 * keeps the way in open throughout. It never builds anything: Begin opens /threshold.
 */
export function YearThresholdInvitation({ planYear, priorYear, pending, phase, access, storageKeys, children }: Props) {
  const [mode, setMode] = useState<Mode>('checking')
  const [poppedThisVisit, setPoppedThisVisit] = useState(false)
  const beginRef = useRef<HTMLAnchorElement>(null)
  const cardLinkRef = useRef<HTMLAnchorElement>(null)

  useEffect(() => {
    const now = Date.now()
    if (stillQuiet(read(storageKeys.hide), now)) { setMode('hidden'); return }
    // A re-run after this visit's pop-up opened (React's dev double effects)
    // finds the mark it just wrote: keep the pop-up open rather than close it.
    if (stillQuiet(read(storageKeys.pop), now)) { setMode((m) => (m === 'open' ? m : 'card')); return }
    write(storageKeys.pop, quietUntil(now))
    setPoppedThisVisit(true)
    setMode('open')
  }, [storageKeys.hide, storageKeys.pop])

  useEffect(() => {
    if (mode !== 'open') return
    beginRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setMode('card')
      cardLinkRef.current?.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [mode])

  function closeToCard() {
    setMode('card')
    cardLinkRef.current?.focus()
  }

  function remindLater() {
    const until = quietUntil(Date.now(), REMIND_DAYS)
    write(storageKeys.hide, until)
    write(storageKeys.pop, until)
    setMode('hidden')
  }

  const closed = phase === 'open'
  const lapsed = access === 'lapsed'
  const line = lapsed
    ? `Look back at the year you lived. It stays yours to read, and ${planYear} opens whenever you choose a plan.`
    : pending
      ? closed
        ? `${priorYear} has closed. Look back at the whole of it, then set the intentions ${planYear} will be built around.`
        : `Before ${planYear} is mapped, look back at the year you lived and set the intentions it will be built around.`
      : closed
        ? `${priorYear} has closed, and the whole year is there to look back on. Your ${planYear} Blueprint was shaped around your ${priorYear} intentions; set new ones in your own words.`
        : `Your ${planYear} Blueprint was shaped around your ${priorYear} intentions. Look back, and set new ones in your own words.`
  const title = lapsed
    ? closed ? `${priorYear} has closed` : `Your ${priorYear} is closing`
    : closed ? `${planYear} is here` : pending ? `Your ${priorYear} is closing` : `Cross into ${planYear}`
  const cta = lapsed ? `Look back at ${priorYear} →` : pending ? `Cross into ${planYear} →` : 'Set my intentions →'
  const remindLabel = REMIND_DAYS === 1 ? 'Remind me in a day' : `Remind me in ${REMIND_DAYS} days`

  return (
    <>
      {mode === 'card' || mode === 'open' ? (
        <Frame tone="umber" padding={18}>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="max-w-xl">
              <Kicker>{priorYear} → {planYear}</Kicker>
              <p style={{ fontFamily: K.fDisplay, fontSize: 22, color: K.ink, margin: '6px 0 4px' }}>{title}</p>
              <p style={{ color: K.inkDim, fontSize: 14, lineHeight: 1.55, margin: 0 }}>{line}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={remindLater} className="rounded-full px-3 py-2 text-sm hover:bg-white/5" style={{ color: K.inkDim }}>
                {remindLabel}
              </button>
              <Link ref={cardLinkRef} href="/threshold" className="rounded-full border border-white/20 px-4 py-2 text-sm hover:bg-white/10" style={{ color: K.ink }}>
                {cta}
              </Link>
            </div>
          </div>
        </Frame>
      ) : null}

      {mode === 'open' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="threshold-invite-title"
          className="fixed inset-0 z-[95] flex items-center justify-center p-4"
          style={{ background: 'rgba(8,10,17,0.86)' }}
          onClick={(e) => { if (e.target === e.currentTarget) closeToCard() }}
        >
          <div className="shell-panel relative w-full max-w-md space-y-5 px-7 py-9 text-center">
            <button
              type="button"
              onClick={closeToCard}
              aria-label="Close"
              className="absolute right-3 top-3 inline-flex h-11 w-11 items-center justify-center rounded-full text-xl leading-none text-bone-muted transition-colors hover:bg-white/5 hover:text-bone"
            >
              <span aria-hidden="true">✕</span>
            </button>
            <p className="shell-kicker">{priorYear} → {planYear}</p>
            <h2 id="threshold-invite-title" className="font-serif text-3xl text-bone">
              {lapsed ? title : closed || !pending ? `${planYear} is here` : `Your ${priorYear} is closing`}
            </h2>
            <p className="leading-relaxed text-bone-muted">
              {line} {lapsed ? 'It takes a few minutes.' : 'It takes a few minutes, and nothing is built until you say so.'}
            </p>
            <div className="flex flex-col items-center gap-3 pt-1 sm:flex-row sm:justify-center">
              <Link ref={beginRef} href="/threshold" className="rounded-2xl border border-leather-400/50 bg-leather-500/35 px-6 py-3 font-medium text-bone shadow-glow hover:bg-leather-500/45">
                Begin
              </Link>
              <button type="button" onClick={remindLater} className="rounded-2xl border border-white/15 px-5 py-3 text-sm text-bone-muted hover:text-bone">
                {remindLabel}
              </button>
            </div>
            <p className="text-xs text-bone-muted/70">Whenever you&apos;re ready sooner, it&apos;s in the sidebar.</p>
          </div>
        </div>
      )}

      {mode !== 'checking' && !poppedThisVisit ? children : null}
    </>
  )
}
