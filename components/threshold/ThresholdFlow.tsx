'use client'

import { Stars } from '@/components/insights/HomeParts'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useId, useState } from 'react'

import { UnwrappedStory } from '@/components/reflections/UnwrappedStory'
import { LookBackPreview } from '@/components/period-review/LookBackPreview'
import type { StoryFrame } from '@/lib/reflections/story'
import type { PeriodReviewSourceChips } from '@/lib/period-review/report-schema'

export type ThresholdLookBack =
  | { kind: 'story'; frames: StoryFrame[]; observedDays: number }
  | { kind: 'preview'; chips: PeriodReviewSourceChips; through: string; yearEnded: boolean }
  /** Yearly Unwrapped has opened (December 1) but isn't prepared yet: wrap it here. */
  | { kind: 'wrap'; year: number; preparing: boolean }
  | { kind: 'none' }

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
  displayName: string | null
  prior: Intentions
  /** Intentions from an earlier pass through this year's threshold. */
  saved: Intentions | null
  astroWord: { word: string; rationale: string } | null
  lookBack: ThresholdLookBack
  access: ThresholdFlowAccess
  blueprint: { status: 'none' | 'generating' | 'ready' | 'error'; canRebuild: boolean }
}

const STEPS = ['open', 'look-back', 'carry', 'intend', 'build'] as const
/** A lapsed member looks back, then is pointed to a plan: nothing to build or save yet. */
const LAPSED_STEPS = ['open', 'look-back', 'renew'] as const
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

export function ThresholdFlow({ planYear, priorYear, displayName, prior, saved, astroWord, lookBack, access, blueprint }: Props) {
  const router = useRouter()
  const ids = { word: useId(), vision: useId(), release: useId() }
  const [step, setStep] = useState<Step>('open')
  const [carry, setCarry] = useState<Record<CarryKey, boolean>>({ word: false, vision: false, release: false })
  const [draft, setDraft] = useState<Intentions>(saved ?? { word: null, vision: null, release: null })
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [wrapping, setWrapping] = useState(lookBack.kind === 'wrap' && lookBack.preparing)
  const [wrapError, setWrapError] = useState('')

  const lapsed = access.kind === 'lapsed'
  const steps: readonly Step[] = lapsed ? LAPSED_STEPS : STEPS
  const priorItems = (Object.keys(CARRY_LABELS) as CarryKey[]).filter((k) => prior[k])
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
   * Prepares Yearly Unwrapped (up to about two minutes), then reloads the
   * page, which now finds it ready and plays the story.
   */
  async function unwrap() {
    if (lookBack.kind !== 'wrap') return
    setWrapping(true)
    setWrapError('')
    try {
      const res = await fetch('/api/reflections', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'generate', kind: 'year', year: lookBack.year, index: 1 }),
      })
      const data = (await res.json().catch(() => ({}))) as { id?: string; error?: string }
      if (!res.ok || !data.id) {
        setWrapError(data.error ?? "Your Unwrapped couldn't be prepared just now. Please try again in a moment.")
        setWrapping(false)
        return
      }
      router.refresh()
    } catch {
      setWrapError("Couldn't reach the server. Check your connection and try again.")
      setWrapping(false)
    }
  }

  // Already being prepared (by the morning job, or another tab): check back until it's ready.
  useEffect(() => {
    if (lookBack.kind !== 'wrap' || !lookBack.preparing) return
    const timer = window.setInterval(() => router.refresh(), 15_000)
    return () => window.clearInterval(timer)
  }, [lookBack, router])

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

      {step === 'open' && (
        <section className="ob-step ob-panel shell-panel-hero relative space-y-6 overflow-hidden px-6 py-12 text-center sm:px-10">
          <Stars seed={planYear % 97} count={34} />
          <div aria-hidden className="relative mx-auto flex items-center justify-center gap-4 font-serif text-bone-muted">
            <span className="text-2xl opacity-60">{priorYear}</span>
            <svg viewBox="0 0 120 40" className="h-8 w-24"><path d="M4 32 Q60 -8 116 32" fill="none" stroke="hsl(var(--leather-300) / 0.6)" strokeDasharray="3 5" /><circle className="ob-ring-dot" cx="60" cy="12" r="4" fill="hsl(var(--leather-200))" style={{ filter: 'drop-shadow(0 0 6px hsl(var(--leather-300)))' }} /></svg>
            <span className="text-2xl text-leather-200">{planYear}</span>
          </div>
          <h1 className="relative font-serif text-4xl text-bone sm:text-5xl">
            {displayName ? `${displayName}, your` : 'Your'} {priorYear} is closing
          </h1>
          <p className="relative mx-auto max-w-lg leading-relaxed text-bone-muted">
            {lapsed
              ? `Take a few minutes with the year you lived. Everything from ${priorYear} stays yours to read, and ${planYear} is here whenever you're ready for it.`
              : `Before ${planYear} is mapped, take a few minutes with the year you lived. Look back at it, choose what comes with you, and set the intentions your ${planYear} Blueprint will be shaped around.`}
          </p>
          <div className="relative flex flex-col items-center gap-3 pt-2 sm:flex-row sm:justify-center">
            <button type="button" className={primary} onClick={() => go('look-back')}>Begin</button>
            {!lapsed && blueprint.status === 'none' && (
              <button type="button" className={secondary} disabled={busy !== null} onClick={() => submit('generate', false)}>
                {busy === 'generate-as-is' ? 'Starting…' : `Build ${planYear} with my ${priorYear} intentions`}
              </button>
            )}
            <Link href="/today" className={secondary}>Not now</Link>
          </div>
          {!lapsed && blueprint.status === 'none' && (
            <p className="relative text-xs text-bone-muted/70">Nothing is built until you choose to. Everything from {priorYear} stays where it is.</p>
          )}
          {error && <p role="alert" className="relative rounded-xl bg-stone-950/60 p-3 text-sm text-bone-muted">{error}</p>}
        </section>
      )}

      {step === 'look-back' && (
        <section className="ob-step space-y-6">
          {lookBack.kind === 'wrap' ? (
            <div className="ob-panel shell-panel-hero relative space-y-6 overflow-hidden px-6 py-14 text-center sm:px-10">
              <Stars seed={priorYear % 89} count={48} />
              <div aria-hidden className={`relative mx-auto flex h-28 w-28 items-center justify-center rounded-full border border-leather-300/40 bg-leather-500/20 font-serif text-3xl text-leather-200 ${wrapping ? 'animate-pulse' : ''}`}
                style={{ boxShadow: '0 0 60px -10px hsl(var(--leather-300) / 0.7)' }}>
                {priorYear}
              </div>
              <div className="relative space-y-2">
                <p className="shell-kicker">January through November</p>
                <h2 className="font-serif text-4xl text-bone">{wrapping ? `Wrapping your ${priorYear}…` : `Your ${priorYear}, unwrapped`}</h2>
                <p className="mx-auto max-w-md leading-relaxed text-bone-muted" aria-live="polite">
                  {wrapping
                    ? 'Gathering your days, your words and the sky you moved through. This can take a minute or two; you can stay right here.'
                    : 'Eleven months of your year, gathered into one story: the days you showed up, what kept returning, and what to carry forward.'}
                </p>
              </div>
              {!wrapping && (
                <button type="button" className={`${primary} relative`} onClick={unwrap}>Unwrap my {priorYear}</button>
              )}
              {wrapError && <p role="alert" className="relative rounded-xl bg-stone-950/60 p-3 text-sm text-bone-muted">{wrapError}</p>}
            </div>
          ) : lookBack.kind === 'story' ? (
            <UnwrappedStory
              frames={lookBack.frames}
              title={`${priorYear}, unwrapped`}
              lede={`Your Yearly Unwrapped, from the ${lookBack.observedDays} days you recorded. Play it, or carry on when you're ready.`}
            />
          ) : (
            <div className="shell-panel space-y-5 px-6 py-8 sm:px-10">
              <div>
                <p className="shell-kicker">Looking back</p>
                <h2 className="mt-2 font-serif text-3xl text-bone">What {priorYear} holds</h2>
                {lookBack.kind === 'preview' && (
                  <p className="mt-2 text-sm text-bone-muted">
                    From January 1 through {longDate(lookBack.through)}.
                  </p>
                )}
              </div>
              {lookBack.kind === 'preview' ? (
                <LookBackPreview chips={lookBack.chips} periodNoun="year" />
              ) : (
                <p className="leading-relaxed text-bone-muted">
                  Not much of {priorYear} was written down here, and that&apos;s alright. A quiet year is still a year you lived.
                </p>
              )}
              {!(lookBack.kind === 'preview' && lookBack.yearEnded) && (
                <p className="text-sm leading-relaxed text-bone-muted">
                  Your {priorYear} Unwrapped opens on December 1. It will be waiting for you in{' '}
                  <Link href="/year/unwrapped" className="underline underline-offset-4 hover:text-bone">Yearly Unwrapped</Link>.
                </p>
              )}
            </div>
          )}
          <nav className="flex justify-between gap-3">
            <button type="button" className={secondary} onClick={() => go('open')}>← Back</button>
            <button type="button" className={primary} onClick={() => go(lapsed ? 'renew' : 'carry')}>Continue</button>
          </nav>
        </section>
      )}

      {step === 'carry' && (
        <section className="ob-step space-y-6">
          <div className="shell-panel space-y-6 px-6 py-8 sm:px-10">
            <div>
              <p className="shell-kicker">Carry or leave</p>
              <h2 className="mt-2 font-serif text-3xl text-bone">What you set for {priorYear}</h2>
              <p className="mt-2 text-sm leading-relaxed text-bone-muted">
                Some of this may still be true. Some of it may have done its work. Choose what comes with you into {planYear}.
              </p>
            </div>
            {priorItems.length === 0 ? (
              <p className="leading-relaxed text-bone-muted">
                You didn&apos;t set intentions for {priorYear}, so there&apos;s nothing to sort here. You&apos;ll start {planYear} fresh.
              </p>
            ) : (
              <ul className="space-y-4">
                {priorItems.map((key) => (
                  <li key={key} className="rounded-2xl border border-white/10 bg-stone-950/40 p-5">
                    <p className="text-[11px] uppercase tracking-[0.18em] text-bone-muted/70">{CARRY_LABELS[key]}</p>
                    <p className={`mt-2 whitespace-pre-line text-bone ${key === 'word' ? 'font-serif text-2xl italic' : 'leading-relaxed'}`}>{prior[key]}</p>
                    <div role="radiogroup" aria-label={`${CARRY_LABELS[key]}: carry or leave`} className="mt-4 flex flex-wrap gap-2">
                      {([true, false] as const).map((value) => (
                        <button
                          key={String(value)}
                          type="button"
                          role="radio"
                          aria-checked={carry[key] === value}
                          onClick={() => setCarry((c) => ({ ...c, [key]: value }))}
                          className={`rounded-full border px-4 py-1.5 text-sm transition ${carry[key] === value ? 'border-leather-400/70 bg-leather-500/30 text-bone' : 'border-white/15 text-bone-muted hover:text-bone'}`}
                        >
                          {value ? `Carry into ${planYear}` : `Leave in ${priorYear}`}
                        </button>
                      ))}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <nav className="flex justify-between gap-3">
            <button type="button" className={secondary} onClick={() => go('look-back')}>← Back</button>
            <button type="button" className={primary} onClick={toIntend}>Continue</button>
          </nav>
        </section>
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
            <button type="button" className={secondary} onClick={() => go('carry')}>← Back</button>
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
            <button type="button" className={secondary} onClick={() => go('look-back')}>← Back</button>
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
