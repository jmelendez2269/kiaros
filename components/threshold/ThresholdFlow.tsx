'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useId, useMemo, useState } from 'react'

import { UnwrappedPlayer } from '@/components/threshold/UnwrappedPlayer'
import type { WrappedCarryItem } from '@/lib/reflections/wrapped'
import type { ThresholdWrapped } from '@/lib/threshold/load-wrapped'

interface Intentions {
  word: string | null
  vision: string | null
  release: string | null
}

type CarryKey = keyof Intentions

/** What the member's access means for this crossing (see ThresholdAccess). */
export type ThresholdFlowAccess =
  | { kind: 'covered' }
  | { kind: 'ending'; currentEndsOn: string; newStartsOn: string; newEndsOn: string; priceCents: number }
  | { kind: 'lapsed' }

interface Props {
  planYear: number
  priorYear: number
  prior: Intentions
  /** Intentions from an earlier pass through this year's threshold. */
  saved: Intentions | null
  astroWord: { word: string; rationale: string } | null
  /** Yearly Unwrapped: what its frames show, and whether the written part is prepared. */
  wrapped: ThresholdWrapped
  access: ThresholdFlowAccess
  blueprint: { status: 'none' | 'generating' | 'ready' | 'error'; canRebuild: boolean }
}

/** Unwrap the closing year (choosing what to carry is its last frame), then set intentions and build. */
const STEPS = ['unwrap', 'intend', 'build'] as const
/** A lapsed member unwraps their year, then is pointed to a plan: nothing to build or save yet. */
const LAPSED_STEPS = ['unwrap', 'renew'] as const
type Step = (typeof STEPS)[number] | (typeof LAPSED_STEPS)[number]

const primary =
  'rounded-2xl border border-leather-400/50 bg-leather-500/35 px-6 py-3 font-medium text-bone shadow-glow hover:bg-leather-500/45 disabled:cursor-not-allowed disabled:opacity-50'
const secondary =
  'rounded-2xl border border-white/15 px-5 py-3 text-sm text-bone-muted hover:border-white/30 hover:text-bone disabled:opacity-50'
const field =
  'w-full rounded-xl border border-white/15 bg-stone-950/60 px-4 py-3 text-bone placeholder:text-bone-muted/50 focus:border-leather-400/70 focus:outline-none'

const CARRY_LABELS: Record<CarryKey, string> = {
  word: 'Your word',
  vision: 'Your vision',
  release: 'What you were releasing',
}

function longDate(date: string, withYear = false): string {
  return new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric', ...(withYear ? { year: 'numeric' } : {}), timeZone: 'UTC' }).format(
    new Date(`${date}T12:00:00Z`)
  )
}

function usd(cents: number): string {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: cents % 100 ? 2 : 0 }).format(cents / 100)
}

export function ThresholdFlow({ planYear, priorYear, prior, saved, astroWord, wrapped, access, blueprint }: Props) {
  const router = useRouter()
  const ids = { word: useId(), vision: useId(), release: useId() }
  const [step, setStep] = useState<Step>('unwrap')
  /** Set once the member has moved past the Unwrapped, so Back returns to its last frame. */
  const [unwrapped, setUnwrapped] = useState(false)
  const [carry, setCarry] = useState<Record<CarryKey, boolean>>({ word: false, vision: false, release: false })
  const [draft, setDraft] = useState<Intentions>(saved ?? { word: null, vision: null, release: null })
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState('')

  const lapsed = access.kind === 'lapsed'
  const steps: readonly Step[] = lapsed ? LAPSED_STEPS : STEPS
  const carryItems = useMemo<WrappedCarryItem[]>(
    () => (Object.keys(CARRY_LABELS) as CarryKey[]).flatMap((key) => (prior[key] ? [{ key, label: CARRY_LABELS[key], text: prior[key]! }] : [])),
    [prior]
  )
  const onCarry = useCallback((key: CarryKey, value: boolean) => setCarry((c) => ({ ...c, [key]: value })), [])
  const stepIndex = steps.indexOf(step)
  const go = (next: Step) => {
    setError('')
    setStep(next)
    window.scrollTo({ top: 0 })
  }

  /**
   * Moving from "carry" to "intend": a carried item fills in its field and a
   * left one clears it, but only while the field is empty or still holds last
   * year's words. Anything the member has written themselves stays.
   */
  function toIntend() {
    if (!saved) {
      setDraft((d) => {
        const next = { ...d }
        for (const key of Object.keys(CARRY_LABELS) as CarryKey[]) {
          const current = (d[key] ?? '').trim()
          if (!current || current === (prior[key] ?? '').trim()) next[key] = carry[key] ? prior[key] : null
        }
        return next
      })
    }
    go('intend')
  }

  /**
   * Prepares Yearly Unwrapped (up to about two minutes), then refreshes the
   * page, which now finds it ready; the player opens it from there.
   */
  async function prepare(): Promise<string | null> {
    try {
      const res = await fetch('/api/reflections', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'generate', kind: 'year', year: priorYear, index: 1 }),
      })
      const data = (await res.json().catch(() => ({}))) as { id?: string; error?: string }
      if (!res.ok || !data.id) return data.error ?? "Your Unwrapped couldn't be prepared just now. Please try again in a moment."
      router.refresh()
      return null
    } catch {
      return "Couldn't reach the server. Check your connection and try again."
    }
  }

  // Being prepared elsewhere (the morning job, or another tab): check back until it's ready.
  useEffect(() => {
    if (wrapped.report !== 'preparing') return
    const timer = window.setInterval(() => router.refresh(), 15_000)
    return () => window.clearInterval(timer)
  }, [wrapped.report, router])

  function finishUnwrap() {
    setUnwrapped(true)
    if (lapsed) go('renew')
    else toIntend()
  }

  /** Early renewal: Stripe Checkout for a year that starts the day the current one ends. */
  async function renew() {
    setBusy('renew')
    setError('')
    try {
      const res = await fetch('/api/billing/renew', { method: 'POST' })
      const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string }
      if (!res.ok || !data.url) {
        setError(data.error ?? "Checkout couldn't start right now. Please try again.")
        setBusy(null)
        return
      }
      window.location.assign(data.url)
    } catch {
      setError("Couldn't reach the server. Check your connection and try again.")
      setBusy(null)
    }
  }

  async function submit(action: 'generate' | 'rebuild' | 'keep', withIntentions: boolean) {
    setBusy(action + (withIntentions ? '' : '-as-is'))
    setError('')
    try {
      const res = await fetch('/api/threshold', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          ...(withIntentions
            ? {
                intentions: { word_of_year: draft.word, year_vision: draft.vision, what_to_release: draft.release },
                carried: carry,
              }
            : {}),
        }),
      })
      const data = (await res.json().catch(() => ({}))) as { next?: string; error?: string }
      if (!res.ok || !data.next) {
        setError(data.error ?? 'Something went wrong. Your existing year is safe; please try again.')
        setBusy(null)
        return
      }
      router.replace(data.next)
    } catch {
      setError("Couldn't reach the server. Check your connection and try again.")
      setBusy(null)
    }
  }

  const visionMissing = !(draft.vision ?? '').trim()

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-3xl flex-col gap-8 px-4 py-10 sm:py-14">
      <header className="flex items-center justify-between gap-4">
        <p className="shell-kicker">{priorYear} → {planYear}</p>
        <ol className="flex items-center gap-1.5" aria-label={`Step ${stepIndex + 1} of ${steps.length}`}>
          {steps.map((s, i) => (
            <li key={s} aria-hidden className={`h-1.5 rounded-full transition-all duration-300 ${i === stepIndex ? 'ob-star-now w-5 bg-leather-300' : i < stepIndex ? 'w-1.5 bg-leather-400/70' : 'w-1.5 bg-stone-600'}`} />
          ))}
        </ol>
      </header>

      {step === 'unwrap' && (
        <div className="ob-step">
          <UnwrappedPlayer
            data={wrapped.wrapped}
            report={wrapped.report}
            planYear={planYear}
            prepare={prepare}
            carryItems={lapsed ? [] : carryItems}
            carry={carry}
            onCarry={onCarry}
            onFinish={finishUnwrap}
            finishLabel={lapsed ? `Into ${planYear} →` : `Set my ${planYear} intentions →`}
            resumeAtEnd={unwrapped}
            answers={wrapped.answers}
            coverActions={
              <>
                <div className="flex flex-wrap justify-center gap-3">
                  {!lapsed && (
                    <button type="button" className={secondary} onClick={finishUnwrap}>Skip to {planYear}</button>
                  )}
                  {!lapsed && blueprint.status === 'none' && (
                    <button type="button" className={secondary} disabled={busy !== null} onClick={() => submit('generate', false)}>
                      {busy === 'generate-as-is' ? 'Starting…' : `Build ${planYear} with my ${priorYear} intentions`}
                    </button>
                  )}
                  <Link href="/today" className={secondary}>Not now</Link>
                </div>
                {!lapsed && blueprint.status === 'none' && (
                  <p className="text-center text-xs text-bone-muted/70">Nothing is built until you choose to. Everything from {priorYear} stays where it is.</p>
                )}
                {error && <p role="alert" className="rounded-xl bg-stone-950/60 p-3 text-sm text-bone-muted">{error}</p>}
              </>
            }
          />
        </div>
      )}

      {step === 'intend' && (
        <section className="ob-step space-y-6">
          <div className="shell-panel space-y-6 px-6 py-8 sm:px-10">
            <div>
              <p className="shell-kicker">Intentions</p>
              <h2 className="mt-2 font-serif text-3xl text-bone">What you want {planYear} to hold</h2>
              <p className="mt-2 text-sm leading-relaxed text-bone-muted">
                Your Blueprint, month briefs and Stelloquy all read these. Write them in your own words; they can be plain.
              </p>
            </div>

            <div className="space-y-2">
              <label htmlFor={ids.word} className="text-sm text-bone">A word for {planYear} <span className="text-bone-muted">(optional)</span></label>
              <input id={ids.word} className={field} maxLength={80} value={draft.word ?? ''} onChange={(e) => setDraft((d) => ({ ...d, word: e.target.value }))} placeholder="One word to come back to" />
              {astroWord && (draft.word ?? '').trim().toLowerCase() !== astroWord.word.toLowerCase() && (
                <div className="flex flex-wrap items-start gap-3 rounded-xl border border-white/10 bg-stone-950/40 p-3 text-sm">
                  <p className="flex-1 text-bone-muted">
                    Your chart suggests <span className="font-serif italic text-bone">{astroWord.word}</span>. {astroWord.rationale}
                  </p>
                  <button type="button" className="rounded-full border border-white/15 px-3 py-1 text-bone-muted hover:text-bone" onClick={() => setDraft((d) => ({ ...d, word: astroWord.word }))}>
                    Use this
                  </button>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <label htmlFor={ids.vision} className="text-sm text-bone">Your vision for {planYear}</label>
              <textarea id={ids.vision} className={field} rows={5} maxLength={2000} value={draft.vision ?? ''} onChange={(e) => setDraft((d) => ({ ...d, vision: e.target.value }))} placeholder={`By the end of ${planYear}, I'd like…`} aria-describedby={`${ids.vision}-hint`} />
              <p id={`${ids.vision}-hint`} className="text-xs text-bone-muted/70">This is the one your Blueprint is built around.</p>
            </div>

            <div className="space-y-2">
              <label htmlFor={ids.release} className="text-sm text-bone">What you&apos;re releasing <span className="text-bone-muted">(optional)</span></label>
              <textarea id={ids.release} className={field} rows={3} maxLength={2000} value={draft.release ?? ''} onChange={(e) => setDraft((d) => ({ ...d, release: e.target.value }))} placeholder={`What you're setting down as ${priorYear} ends`} />
            </div>
          </div>
          <nav className="flex justify-between gap-3">
            <button type="button" className={secondary} onClick={() => go('unwrap')}>← Back to {priorYear}</button>
            <button type="button" className={primary} disabled={visionMissing} onClick={() => go('build')}>Continue</button>
          </nav>
        </section>
      )}

      {step === 'renew' && (
        <section className="ob-step space-y-6">
          <div className="shell-panel space-y-5 px-6 py-8 sm:px-10">
            <div>
              <p className="shell-kicker">When you&apos;re ready</p>
              <h2 className="mt-2 font-serif text-3xl text-bone">Into {planYear}</h2>
            </div>
            <p className="leading-relaxed text-bone-muted">
              Your access has ended, so {planYear} isn&apos;t open yet. Your {priorYear} stays yours to read: your journal, your
              patterns and your saved conversations, all where you left them.
            </p>
            <p className="leading-relaxed text-bone-muted">
              Choosing a plan opens {planYear}. Then come back here to choose what you carry, set your intentions, and build your{' '}
              {planYear} Blueprint around them.
            </p>
            <div className="flex flex-col gap-3 sm:flex-row">
              <Link href="/pricing" className={primary}>See plans for {planYear} →</Link>
              <Link href="/today" className={secondary}>Back to Today</Link>
            </div>
          </div>
          <nav className="flex justify-start">
            <button type="button" className={secondary} onClick={() => go('unwrap')}>← Back to {priorYear}</button>
          </nav>
        </section>
      )}

      {step === 'build' && (
        <section className="ob-step space-y-6">
          <div className="shell-panel space-y-6 px-6 py-8 sm:px-10">
            <div>
              <p className="shell-kicker">Crossing</p>
              <h2 className="mt-2 font-serif text-3xl text-bone">Into {planYear}</h2>
            </div>
            <dl className="space-y-4 rounded-2xl border border-white/10 bg-stone-950/40 p-5">
              {draft.word?.trim() && (
                <div><dt className="text-[11px] uppercase tracking-[0.18em] text-bone-muted/70">Word</dt><dd className="mt-1 font-serif text-2xl italic text-bone">{draft.word}</dd></div>
              )}
              <div><dt className="text-[11px] uppercase tracking-[0.18em] text-bone-muted/70">Vision</dt><dd className="mt-1 whitespace-pre-line leading-relaxed text-bone">{draft.vision}</dd></div>
              {draft.release?.trim() && (
                <div><dt className="text-[11px] uppercase tracking-[0.18em] text-bone-muted/70">Releasing</dt><dd className="mt-1 whitespace-pre-line leading-relaxed text-bone">{draft.release}</dd></div>
              )}
            </dl>

            {blueprint.status === 'none' && (
              <p className="leading-relaxed text-bone-muted">
                Your {planYear} Blueprint will be built from these, your chart, and the real sky of {planYear}. It takes 5–15 minutes, and your journal, goals and captures all come with you.
              </p>
            )}
            {blueprint.status === 'generating' && (
              <p className="leading-relaxed text-bone-muted">
                Your {planYear} Blueprint is being built right now. Your intentions will be saved, and Stelloquy and your month briefs will read them from here on.
              </p>
            )}
            {(blueprint.status === 'ready' || blueprint.status === 'error') && (
              <p className="leading-relaxed text-bone-muted">
                {blueprint.status === 'ready'
                  ? `You already have a ${planYear} Blueprint, shaped around your ${priorYear} intentions. `
                  : `Your last ${planYear} Blueprint didn't finish building. `}
                {blueprint.canRebuild
                  ? `You can build a new version from the intentions above${blueprint.status === 'ready' ? '; the current one stays in place until the new one is ready' : ''}. You can rebuild once a year.`
                  : `It has already been rebuilt once this year, so your intentions will be saved and read by Stelloquy and your month briefs.`}
              </p>
            )}

            {access.kind === 'ending' && (
              <div className="space-y-3 rounded-2xl border border-white/10 bg-stone-950/40 p-5">
                <p className="text-[11px] uppercase tracking-[0.18em] text-bone-muted/70">Your access</p>
                <p className="leading-relaxed text-bone-muted">
                  Your access ends {longDate(access.currentEndsOn, true)}, before {planYear} begins. Anything you build now is yours
                  to read for as long as it runs. Renewing costs you no days: your new year starts{' '}
                  {longDate(access.newStartsOn, true)} and runs to {longDate(access.newEndsOn, true)}, {usd(access.priceCents)} for the year.
                </p>
                <button type="button" className={secondary} disabled={busy !== null} onClick={renew}>
                  {busy === 'renew' ? 'Opening checkout…' : `Renew for ${planYear} →`}
                </button>
              </div>
            )}

            {error && <p role="alert" className="rounded-xl bg-stone-950/60 p-3 text-sm text-bone-muted">{error}</p>}

            <div className="flex flex-col gap-3 sm:flex-row">
              {blueprint.status === 'none' && (
                <button type="button" className={primary} disabled={busy !== null} onClick={() => submit('generate', true)}>
                  {busy === 'generate' ? 'Starting…' : `Build my ${planYear} Blueprint`}
                </button>
              )}
              {(blueprint.status === 'ready' || blueprint.status === 'error') && blueprint.canRebuild && (
                <button type="button" className={primary} disabled={busy !== null} onClick={() => submit('rebuild', true)}>
                  {busy === 'rebuild' ? 'Starting…' : `Rebuild ${planYear} with these`}
                </button>
              )}
              {blueprint.status !== 'none' && (
                <button type="button" className={blueprint.canRebuild && blueprint.status !== 'generating' ? secondary : primary} disabled={busy !== null} onClick={() => submit('keep', true)}>
                  {busy === 'keep' ? 'Saving…' : blueprint.status === 'ready' && blueprint.canRebuild ? `Keep my current ${planYear} Blueprint` : 'Save my intentions'}
                </button>
              )}
            </div>
          </div>
          <nav className="flex justify-start">
            <button type="button" className={secondary} disabled={busy !== null} onClick={() => go('intend')}>← Back</button>
          </nav>
        </section>
      )}
    </div>
  )
}
