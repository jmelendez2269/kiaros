'use client'

import { BookOpen, CircleHelp, Compass, Footprints, MessageSquareText } from 'lucide-react'
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { FeedbackModal } from '@/components/feedback/FeedbackModal'
import { useStelloquy } from '@/components/oracle/StelloquyProvider'
import { OPEN_FEEDBACK_EVENT } from '@/lib/guide/events'
import { FIRST_STEPS_OFF, GUIDE_OFFERED, NOTICE_ORDER, firstStepNotice, openSteps, stepToOffer, stepsResting, welcomeGuide, type GuideTone } from '@/lib/guide/guide'
import { GuideLink, Invitation, guideButton, guideTone, useGuide } from './GuideProvider'

const pill = 'kiaros-feedback flex min-h-11 items-center gap-2 rounded-full border border-white/20 bg-stone-900/90 px-3.5 text-xs font-medium text-bone-muted shadow-lg backdrop-blur-sm transition-colors hover:text-bone focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leather-400'

/** The single Help menu: the welcome guide, this page's guide, first steps and feedback. */
export function HelpMenu({ inSidebar = false, onPick }: { inSidebar?: boolean; onPick?: () => void }) {
  const guide = useGuide()
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  // The sidebar clips its contents, so there the menu floats above the page.
  const [place, setPlace] = useState<CSSProperties>()
  const items = () => Array.from(menu.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])

  function toggle() {
    const r = trigger.current?.getBoundingClientRect()
    if (inSidebar && r) setPlace({ position: 'fixed', left: Math.max(8, Math.min(r.left, window.innerWidth - 248)), bottom: window.innerHeight - r.top + 8 })
    setOpen((o) => !o)
  }

  useEffect(() => {
    if (!open) return
    menu.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus({ preventScroll: true })
    const away = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node) && !menu.current?.contains(e.target as Node)) setOpen(false) }
    const shut = () => setOpen(false)
    window.addEventListener('pointerdown', away)
    window.addEventListener('resize', shut)
    return () => { window.removeEventListener('pointerdown', away); window.removeEventListener('resize', shut) }
  }, [open])

  function onKey(e: KeyboardEvent) {
    if (!open) return
    if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); trigger.current?.focus(); return }
    if (e.key === 'Tab') { setOpen(false); trigger.current?.focus(); return }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    e.preventDefault()
    const list = items()
    const at = list.indexOf(document.activeElement as HTMLElement)
    list[(at + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length]?.focus()
  }

  const item = (Icon: typeof Compass, label: string, run: () => void) => (
    <button type="button" role="menuitem" onClick={() => { run(); setOpen(false); onPick?.() }}
      className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm text-bone hover:bg-white/10 focus-visible:bg-white/10 focus-visible:outline-none">
      <Icon size={16} aria-hidden className="shrink-0 text-bone-muted" />{label}
    </button>
  )

  const list = open && (
    <div ref={menu} role="menu" aria-label="Help" style={place} className={`z-[70] w-60 rounded-2xl border border-white/15 bg-stone-950 p-1.5 shadow-2xl ${inSidebar ? '' : 'absolute bottom-full left-0 mb-2'}`}>
      {guide && item(Compass, 'Welcome guide', () => guide.show('welcome'))}
      {guide?.page && item(BookOpen, `How ${guide.page.name} works`, () => guide.show('page'))}
      {guide && guide.steps.length > 0 && item(Footprints, 'First steps', () => guide.show('steps'))}
      {item(MessageSquareText, 'Give feedback', () => window.dispatchEvent(new Event(OPEN_FEEDBACK_EVENT)))}
    </div>
  )

  return (
    <div ref={root} className={inSidebar ? undefined : 'relative'} onKeyDown={onKey}>
      <button ref={trigger} type="button" data-help-trigger aria-label="Help" title="Help" aria-haspopup="menu" aria-expanded={open} onClick={toggle}
        className={inSidebar ? 'grid h-11 w-11 place-items-center rounded-full text-bone-muted hover:text-bone' : pill}>
        <CircleHelp size={16} aria-hidden />{!inSidebar && <span className="hidden sm:inline">Help</span>}
      </button>
      {inSidebar && list ? createPortal(list, document.body) : list}
    </div>
  )
}

function Panel({ tone, kicker, title, onClose, onKey, footer, children }: {
  tone: GuideTone; kicker: string; title: string; onClose: () => void; onKey?: (e: KeyboardEvent) => void; footer?: React.ReactNode; children: React.ReactNode
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { heading.current?.focus({ preventScroll: true }) }, [])
  return (
    <div role="dialog" aria-label={`${kicker}: ${title}`} data-guide-panel
      onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose() } else onKey?.(e) }}
      className="kiaros-floating-notice fixed inset-x-0 bottom-0 z-[60] flex max-h-[78dvh] flex-col rounded-t-3xl border bg-stone-950 text-bone kiaros-dock-side sm:inset-x-auto sm:bottom-5 sm:left-5 sm:w-[420px] sm:rounded-3xl"
      style={{ ...guideTone(tone), borderColor: 'rgb(var(--feature-rgb) / 0.35)', backgroundImage: 'radial-gradient(110% 60% at 50% 0%, rgb(var(--feature-rgb) / 0.16), transparent 70%)', boxShadow: '0 20px 70px rgba(0,0,0,0.7)', paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}>
      <div className="flex items-start justify-between gap-3 px-5 pb-3 pt-5">
        <div aria-live="polite">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-leather-300">{kicker}</p>
          <h2 ref={heading} tabIndex={-1} className="mt-1 font-serif text-3xl leading-tight outline-none">{title}</h2>
        </div>
        <button type="button" aria-label="Close" onClick={onClose} className="-mr-2 -mt-2 grid h-11 w-11 shrink-0 place-items-center rounded-full text-xl text-bone-muted hover:bg-white/5 hover:text-bone"><span aria-hidden>✕</span></button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5">{children}</div>
      {footer && <div className="flex items-center justify-between gap-2 border-t border-white/10 px-5 py-3">{footer}</div>}
    </div>
  )
}

function WelcomeGuide() {
  const guide = useGuide()!
  const parts = welcomeGuide(guide.access)
  const [i, setI] = useState(0)
  const part = parts[i]
  const last = i === parts.length - 1
  const close = () => guide.show(null)
  const move = (d: number) => setI((n) => Math.min(parts.length - 1, Math.max(0, n + d)))
  return (
    <Panel tone={part.tone} kicker={`Welcome guide · ${i + 1} of ${parts.length}`} title={part.title} onClose={close}
      onKey={(e) => { if (e.key === 'ArrowRight') move(1); if (e.key === 'ArrowLeft') move(-1) }}
      footer={<>
        <button type="button" className={guideButton.secondary} aria-disabled={i === 0} style={{ opacity: i === 0 ? 0.4 : 1 }} onClick={() => move(-1)}>Back</button>
        <span aria-hidden className="flex gap-1.5">{parts.map((p, n) => <span key={p.id} className={`h-1.5 w-5 rounded-full ${n === i ? 'bg-leather-300' : 'bg-white/15'}`} />)}</span>
        <button type="button" className={guideButton.primary} onClick={() => (last ? close() : move(1))}>{last ? 'Done' : 'Next'}</button>
      </>}>
      <p className="mb-4 text-bone-muted">{part.lead}</p>
      <ul className="grid gap-2.5">
        {part.places.map((p) => (
          <li key={p.name} style={guideTone(p.tone)}>
            <GuideLink href={p.href} className="flex gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3.5 transition-colors hover:border-leather-300/50">
              <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-lg text-leather-300" style={{ background: 'rgb(var(--feature-rgb) / 0.15)' }}>{p.glyph}︎</span>
              <span className="grid gap-0.5">
                <span className="font-medium text-leather-200">{p.name} →</span>
                <span className="text-sm leading-6 text-bone-muted">{p.body}</span>
              </span>
            </GuideLink>
          </li>
        ))}
      </ul>
      {last && <p className="mt-4 text-sm leading-6 text-bone-muted">You can open this again from Help or Settings. <strong className="font-medium text-bone">How this works</strong> explains whichever page you’re on.</p>}
    </Panel>
  )
}

function PageGuidePanel() {
  const guide = useGuide()!
  if (!guide.page) return null
  return (
    <Panel tone={guide.page.tone} kicker="How this works" title={guide.page.name} onClose={() => guide.show(null)}>
      <dl className="grid gap-4">
        {guide.page.points.map(([t, b]) => <div key={t}><dt className="font-medium text-leather-200">{t}</dt><dd className="mt-1 text-sm leading-6 text-bone-muted">{b}</dd></div>)}
      </dl>
    </Panel>
  )
}

function StepsPanel() {
  const guide = useGuide()!
  return (
    <Panel tone="today" kicker="Whenever you like" title="First steps" onClose={() => guide.show(null)}>
      <p className="mb-4 text-sm leading-6 text-bone-muted">A few ways to begin. Take any of them, in any order, or none at all.</p>
      <ul className="grid gap-2.5">
        {guide.steps.map((s) => (
          <li key={s.id} style={guideTone(s.tone)}>
            <GuideLink href={s.href} onGo={() => { guide.remember(firstStepNotice(s.id)); guide.show(null) }}
              className="grid gap-0.5 rounded-2xl border border-white/10 bg-white/[0.03] p-3.5 hover:border-leather-300/50">
              <span className="font-medium text-leather-200">{s.title} →</span>
              <span className="text-sm leading-6 text-bone-muted">{s.body}</span>
            </GuideLink>
          </li>
        ))}
      </ul>
    </Panel>
  )
}

function GuideInvitations() {
  const guide = useGuide()!
  // Chosen once per visit, so taking one step doesn't bring up the next.
  const [stepId, setStepId] = useState<string | null>(null)
  const chosen = useRef(false)
  useEffect(() => {
    if (!guide.ready || chosen.current) return
    chosen.current = true
    // The visit that offers the guide offers nothing else.
    if (guide.notices[GUIDE_OFFERED]) setStepId(stepToOffer(guide.steps, guide.notices, Date.now())?.id ?? null)
  }, [guide])
  const { view, remember, notices, newMember } = guide
  useEffect(() => { if (view === 'welcome' && newMember && !notices[GUIDE_OFFERED]) remember(GUIDE_OFFERED) }, [view, remember, notices, newMember])
  if (!guide.ready || !guide.newMember) return null
  if (!guide.notices[GUIDE_OFFERED])
    return (
      <Invitation id="guide" order={NOTICE_ORDER.guide} tone="today" kicker="Welcome" title="A short guide to Kairos" dismissLabel="No thanks"
        onDismiss={() => guide.remember(GUIDE_OFFERED)} onOpen={() => { guide.remember(GUIDE_OFFERED); guide.show('welcome') }} />
    )
  const step = openSteps(guide.steps, guide.notices).find((s) => s.id === stepId)
  if (!step || stepsResting(guide.notices, Date.now())) return null
  const done = () => guide.remember(firstStepNotice(step.id))
  return (
    <Invitation id={`step:${step.id}`} order={NOTICE_ORDER.step} tone={step.tone} kicker="An idea for you" title={step.title} onDismiss={done}>
      <p>{step.body}</p>
      <div className="flex flex-wrap gap-2">
        <GuideLink href={step.href} onGo={done} className={guideButton.primary}>{step.cta}</GuideLink>
        <button type="button" className={guideButton.quiet} onClick={() => guide.remember(FIRST_STEPS_OFF)}>Stop suggesting these</button>
      </div>
    </Invitation>
  )
}

/** The one corner for invitations, Help and the page guide. */
export function GuideDock({ helpInDock }: { helpInDock: boolean }) {
  const guide = useGuide()!
  const { open: chatting } = useStelloquy()
  const [feedback, setFeedback] = useState(false)
  useEffect(() => {
    const open = () => setFeedback(true)
    window.addEventListener(OPEN_FEEDBACK_EVENT, open)
    return () => window.removeEventListener(OPEN_FEEDBACK_EVENT, open)
  }, [])
  const panel = guide.view === 'page' && !guide.page ? null : guide.view
  return (
    <>
      <GuideInvitations />
      <div className="kiaros-dock" hidden={!!panel || chatting}>
        <div ref={guide.setSlot} aria-label="Notices" role="region" className="kiaros-dock-side kiaros-floating-notices fixed left-4 z-[45] flex flex-col gap-2 sm:left-5" />
        <div data-kiaros-floating-feedback="" className="kiaros-dock-side fixed left-4 z-[46] flex items-center gap-2 sm:left-5"
          style={{ bottom: 'calc(env(safe-area-inset-bottom, 0px) + 1rem + var(--kiaros-settings-sticky-save-offset, 0px))' }}>
          {helpInDock && <HelpMenu />}
          {guide.page && <button type="button" className={pill} onClick={() => guide.show('page')}>How this works</button>}
        </div>
      </div>
      {panel === 'welcome' && <WelcomeGuide />}
      {panel === 'page' && <PageGuidePanel />}
      {panel === 'steps' && <StepsPanel />}
      <FeedbackModal open={feedback} onOpenChange={setFeedback} />
    </>
  )
}
