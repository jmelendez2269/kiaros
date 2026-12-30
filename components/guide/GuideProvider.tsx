'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { featureAccentVars } from '@/components/almanac/feature-tones'
import { pushRemote, readLocal, writeLocal } from '@/components/journey/useJourneyProgress'
import { useStelloquy } from '@/components/oracle/StelloquyProvider'
import { OPEN_GUIDE_EVENT } from '@/lib/guide/events'
import { nextNotice, pageGuide, type FirstStep, type GuideAccess, type GuideTone, type PageGuide } from '@/lib/guide/guide'
import { mergeNotices, NOTICES_KEY, readNotices, trimNotices, type JourneySnapshot, type Notices } from '@/lib/journey/progress'

export type GuideView = 'welcome' | 'page' | 'steps'
type Entry = { id: string; order: number }

interface GuideContextValue {
  /** False until the browser copy has been read. */
  ready: boolean
  notices: Notices
  remember: (id: string, at?: string) => void
  access: GuideAccess
  steps: FirstStep[]
  newMember: boolean
  page: PageGuide | null
  view: GuideView | null
  show: (view: GuideView | null) => void
  register: (entry: Entry) => () => void
  current: string | null
  slot: HTMLElement | null
  setSlot: (el: HTMLElement | null) => void
  go: (href: string) => void
}

const GuideContext = createContext<GuideContextValue | null>(null)
export const useGuide = () => useContext(GuideContext)
export const guideTone = (tone: GuideTone) => featureAccentVars(tone) as CSSProperties

export function GuideProvider({ owner, snapshot, access, steps, newMember, dock, children }: {
  owner: string; snapshot: JourneySnapshot; access: GuideAccess; steps: FirstStep[]; newMember: boolean; dock: ReactNode; children: ReactNode
}) {
  const pathname = usePathname() ?? ''
  const { openDrawer, hasOracleAccess } = useStelloquy()
  const [notices, setNotices] = useState<Notices>(() => readNotices(snapshot.record?.data))
  const [ready, setReady] = useState(false)
  const [entries, setEntries] = useState<Entry[]>([])
  const [slot, setSlot] = useState<HTMLElement | null>(null)
  const [view, setView] = useState<GuideView | null>(null)
  const opener = useRef<HTMLElement | null>(null)
  const latest = useRef(notices)
  const stored = snapshot.stored

  useEffect(() => {
    const remote = readNotices(snapshot.record?.data)
    const local = readNotices(readLocal(owner, NOTICES_KEY)?.data)
    latest.current = mergeNotices(remote, local)
    setNotices(latest.current)
    // Dismissals made while the account couldn't keep them catch up now.
    const missing = Object.fromEntries(Object.entries(local).filter(([id, at]) => remote[id] !== at && latest.current[id] === at))
    if (stored && Object.keys(missing).length) void pushRemote(NOTICES_KEY, missing)
    setReady(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [owner])

  const remember = useCallback((id: string, at = new Date().toISOString()) => {
    const one = { [id]: at }
    latest.current = trimNotices(mergeNotices(mergeNotices(latest.current, readNotices(readLocal(owner, NOTICES_KEY)?.data)), one))
    setNotices(latest.current)
    writeLocal(owner, NOTICES_KEY, latest.current)
    if (stored) void pushRemote(NOTICES_KEY, one)
  }, [owner, stored])

  const show = useCallback((next: GuideView | null) => {
    if (next) {
      const active = document.activeElement
      if (active instanceof HTMLElement && !active.closest('[data-guide-panel]')) opener.current = document.querySelector<HTMLElement>('[data-help-trigger][aria-expanded="true"]') ?? active
    } else {
      // The control that opened it may be hidden until the panel has gone.
      const back = opener.current
      requestAnimationFrame(() => { if (back?.isConnected) back.focus({ preventScroll: true }) })
    }
    setView(next)
  }, [])

  useEffect(() => {
    const open = () => show('welcome')
    window.addEventListener(OPEN_GUIDE_EVENT, open)
    return () => window.removeEventListener(OPEN_GUIDE_EVENT, open)
  }, [show])

  const register = useCallback((entry: Entry) => {
    setEntries((list) => [...list.filter((e) => e.id !== entry.id), entry])
    return () => setEntries((list) => list.filter((e) => e !== entry))
  }, [])

  const go = useCallback((href: string) => {
    if (href !== 'stelloquy') return
    opener.current = null
    setView(null)
    if (hasOracleAccess) openDrawer()
    else window.location.assign('/oracle')
  }, [hasOracleAccess, openDrawer])

  const current = nextNotice(entries)?.id ?? null
  const value = useMemo<GuideContextValue>(() => ({
    ready, notices, remember, access, steps, newMember, page: pageGuide(pathname), view, show, register, current, slot, setSlot, go,
  }), [ready, notices, remember, access, steps, newMember, pathname, view, show, register, current, slot, go])

  return (
    <GuideContext.Provider value={value}>
      {children}
      <div data-print-hide style={{ display: 'contents' }}>{dock}</div>
    </GuideContext.Provider>
  )
}

export const guideButton = {
  primary: 'inline-flex min-h-11 items-center justify-center rounded-full bg-leather-300 px-5 text-sm font-semibold text-stone-950 transition-colors hover:bg-leather-200 disabled:opacity-40',
  secondary: 'inline-flex min-h-11 items-center justify-center rounded-full border border-white/20 px-4 text-sm text-bone transition-colors hover:bg-white/10 disabled:opacity-40',
  quiet: 'inline-flex min-h-11 items-center justify-center rounded-full px-3 text-sm text-bone-muted transition-colors hover:text-bone',
}

/** A link to a place in the app, or a button that opens the Stelloquy drawer. */
export function GuideLink({ href, onGo, className, children }: { href: string; onGo?: () => void; className: string; children: ReactNode }) {
  const guide = useGuide()
  if (href === 'stelloquy') return <button type="button" className={className} onClick={() => { onGo?.(); guide?.go(href) }}>{children}</button>
  return <Link href={href} className={className} onClick={onGo}>{children}</Link>
}

/**
 * One invitation. It waits its turn, shows as a quiet card and opens only when
 * tapped. `onOpen` replaces the card's own details, for invitations that open
 * something else.
 */
export function Invitation({ id, order, tone, kicker, title, dismissLabel = 'Not now', onDismiss, onOpen, children }: {
  id: string; order: number; tone: GuideTone; kicker: string; title: string; dismissLabel?: string
  onDismiss: () => void; onOpen?: () => void; children?: ReactNode
}) {
  const guide = useGuide()
  const register = guide?.register
  const [open, setOpen] = useState(false)
  const bodyId = useId()
  const toggle = useRef<HTMLButtonElement>(null)
  useEffect(() => register?.({ id, order }), [register, id, order])
  if (!guide?.slot || guide.current !== id) return null

  return createPortal(
    <section aria-label={title} data-invitation={id} className="kiaros-floating-notice rounded-2xl border bg-stone-950 text-bone"
      style={{ ...guideTone(tone), borderColor: 'rgb(var(--feature-rgb) / 0.35)', backgroundImage: 'radial-gradient(120% 120% at 0% 0%, rgb(var(--feature-rgb) / 0.14), transparent 65%)', boxShadow: '0 14px 36px rgba(0,0,0,0.55)' }}
      onKeyDown={(e) => { if (e.key === 'Escape' && open) { setOpen(false); toggle.current?.focus() } }}>
      <div className="flex items-center">
        <button ref={toggle} type="button" aria-expanded={onOpen ? undefined : open} aria-controls={onOpen ? undefined : bodyId}
          onClick={() => (onOpen ? onOpen() : setOpen((o) => !o))}
          className="grid min-h-14 min-w-0 flex-1 gap-0.5 rounded-2xl py-2.5 pl-4 pr-1 text-left">
          <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-leather-300">{kicker}</span>
          <span className="font-serif text-[17px] leading-snug">{title} <span aria-hidden className="text-sm text-bone-muted">{onOpen ? '→' : open ? '▾' : '▸'}</span></span>
        </button>
        <button type="button" aria-label={`${dismissLabel}: ${title}`} title={dismissLabel} onClick={onDismiss}
          className="mr-1 grid h-11 w-11 shrink-0 place-items-center rounded-full text-lg text-bone-muted hover:bg-white/5 hover:text-bone"><span aria-hidden>×</span></button>
      </div>
      {!onOpen && <div id={bodyId} hidden={!open} className="grid gap-3 px-4 pb-4 text-sm leading-6 text-bone-muted [&[hidden]]:hidden">{children}</div>}
    </section>,
    guide.slot,
  )
}
