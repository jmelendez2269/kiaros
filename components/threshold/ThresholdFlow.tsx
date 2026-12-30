'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useId, useRef, useState } from 'react'

import { studyAction } from '@/app/(app)/insights/research/actions'
import type { FeatureKey } from '@/components/almanac/feature-tones'
import { J, JourneyError, JourneyHeading, JourneyNav, JourneyPanel, JourneyShell, Orbit, SavedNote } from '@/components/journey/Journey'
import { pushRemote, readLocal, useJourneyProgress, writeLocal } from '@/components/journey/useJourneyProgress'
import { VoicesStep } from '@/components/journey/VoicesStep'
import { YearRing } from '@/components/journey/YearRing'
import { LookBackStep } from '@/components/threshold/LookBackStep'
import { UnwrappedPlayer } from '@/components/threshold/UnwrappedPlayer'
import { crossingKey, mergeNotices, NOTICES_KEY, readNotices, type JourneySnapshot } from '@/lib/journey/progress'
import type { JourneyForecast, JourneyYear } from '@/lib/journey/year'
import type { GoalChoice, ReviewGoal } from '@/lib/look-ahead/goals'
import { crossingSteps, crossingSuggestions, readCrossingDraft, STEP_LABEL, type CrossingRecord, type CrossingStep, type StudyChoice, type Suggestion } from '@/lib/threshold/crossing'
import type { ThresholdWrapped } from '@/lib/threshold/load-wrapped'
import {
  INTENTION_KEYS,
  carriedFromAnswers,
  honouredFromAnswers,
  intentionsFromAnswers,
  type IntentionAnswer,
  type IntentionAnswers,
  type IntentionKey,
  type Intentions,
  type LookBackItemKey,
  type LookBackReading,
} from '@/lib/threshold/look-back'
import { invitationPhase, THRESHOLD_LATER_COOKIE, thresholdLaterNotice, thresholdLaterValue, thresholdStorageKeys, quietUntil } from '@/lib/threshold/state'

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
  /** The look back at what was set for the closing year: answers and readings so far, and open goals. */
  lookBack: {
    answers: IntentionAnswers
    readings: Partial<Record<LookBackItemKey, LookBackReading>>
    goals: ReviewGoal[]
    canSave: boolean
  }
  owner: string
  name: string | null
  today: string
  progress: JourneySnapshot
  record: CrossingRecord
  /** The closing year's sky, read when little was recorded. */
  pastReading: string | null
  sky: JourneyYear | null
  /** Null when forecasts can't be added here. */
  forecasts: JourneyForecast[] | null
}

const FEATURE: Record<CrossingStep, FeatureKey> = {
  welcome: 'today', back: 'insights', carry: 'insights', sky: 'year', intend: 'blueprint', voices: 'year', cross: 'blueprint', renew: 'today',
}
const EMPTY: Intentions = { word: null, vision: null, release: null }

function longDate(date: string, withYear = false): string {
  return new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric', ...(withYear ? { year: 'numeric' } : {}), timeZone: 'UTC' }).format(
    new Date(`${date}T12:00:00Z`)
  )
}

function usd(cents: number): string {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: cents % 100 ? 2 : 0 }).format(cents / 100)
}

function Suggestions({ items, current, onPick }: { items: Suggestion[]; current: string; onPick: (text: string) => void }) {
  const open = items.filter((s) => !current.toLowerCase().includes(s.text.toLowerCase()))
  if (!open.length) return null
  return (
    <ul className="grid gap-2" aria-label="Suggestions">
      {open.map((s) => (
        <li key={s.text}>
          <button type="button" onClick={() => onPick(s.text)} className="grid w-full gap-0.5 rounded-2xl border border-dashed border-white/20 px-4 py-2.5 text-left transition-colors hover:border-leather-300/60 hover:bg-white/5">
            <span className="text-sm text-bone">+ {s.text}</span>
            <span className="text-xs leading-5 text-bone-muted">{s.source}</span>
          </button>
        </li>
      ))}
    </ul>
  )
}

function Summary({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-semibold uppercase tracking-[0.16em] text-leather-300">{label}</dt>
      <dd className="mt-1.5 whitespace-pre-line leading-7 text-bone">{children}</dd>
    </div>
  )
}

export function ThresholdFlow({ planYear, priorYear, prior, saved, astroWord, wrapped, access, blueprint, lookBack, owner, name, today, progress, record, pastReading, sky, forecasts: initialForecasts }: Props) {
  const router = useRouter()
  const ids = { word: useId(), vision: useId(), release: useId() }
  const [step, setStep] = useState<CrossingStep>('welcome')
  const [resume, setResume] = useState<CrossingStep | null>(null)
  const [playing, setPlaying] = useState(false)
  const [answers, setAnswers] = useState<IntentionAnswers>(lookBack.answers)
  const [goals, setGoals] = useState<ReviewGoal[]>(lookBack.goals)
  const [studies, setStudies] = useState<Record<string, StudyChoice>>({})
  const [draft, setDraft] = useState<Intentions>(saved ?? EMPTY)
  /** What the look back last filled in, so a changed answer can replace it without touching the member's own words. */
  const [autoFilled, setAutoFilled] = useState<Intentions>(EMPTY)
  const [forecasts, setForecasts] = useState<JourneyForecast[]>(initialForecasts ?? [])
  const [adding, setAdding] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState('')
  const closed = useRef(new Set<string>())

  const lapsed = access.kind === 'lapsed'
  const openStudies = record.studies.filter((s) => s.open)
  const steps = crossingSteps({
    lapsed,
    carry: INTENTION_KEYS.some((k) => prior[k]?.trim()) || goals.length > 0 || openStudies.length > 0,
    sky: !!sky,
    voices: initialForecasts !== null,
  })

  const store = useJourneyProgress({
    owner,
    journey: crossingKey(planYear),
    snapshot: progress,
    data: lapsed || (step === 'welcome' && !resume) ? null : {
      step: step === 'welcome' ? resume : step,
      intentions: draft,
      autoFilled,
      studies,
      ...(lookBack.canSave ? {} : {
        answers,
        goals: Object.fromEntries(goals.filter((g) => g.choice).map((g) => [g.id, { choice: g.choice, reshapedTitle: g.reshapedTitle }])),
      }),
    },
    onRestore: (data) => {
      if (lapsed) return
      const d = readCrossingDraft(data, steps)
      setDraft(d.intentions)
      setAutoFilled(d.autoFilled)
      setStudies(d.studies)
      if (!lookBack.canSave) {
        if (d.answers) setAnswers(d.answers)
        setGoals((list) => list.map((g) => (d.goals[g.id] ? { ...g, ...d.goals[g.id] } : g)))
      }
      if (d.step !== 'welcome') setResume(d.step)
    },
  })

  const onAnswer = useCallback((key: IntentionKey, answer: IntentionAnswer) => setAnswers((a) => ({ ...a, [key]: answer })), [])
  const onGoal = useCallback((goalId: string, choice: GoalChoice | null, reshapedTitle: string | null) => {
    setGoals((list) => list.map((g) => (g.id === goalId ? { ...g, choice, reshapedTitle: choice === 'reshape' ? reshapedTitle : null } : g)))
  }, [])
  const honoured = honouredFromAnswers(prior, answers)
  const goalsComing = goals
    .filter((g) => g.choice === 'carry' || g.choice === 'reshape')
    .map((g) => (g.choice === 'reshape' && g.reshapedTitle ? g.reshapedTitle : g.title))
  const goalsHonoured = goals.filter((g) => g.choice === 'complete').map((g) => g.title)
  const goalsSetDown = goals.filter((g) => g.choice === 'release').map((g) => g.title)
  const studiesKept = openStudies.filter((s) => studies[s.id] !== 'close')
  const studiesClosed = openStudies.filter((s) => studies[s.id] === 'close')

  /**
   * Reaching intentions: each answer fills in its field (a vision still
   * unfolding, a release still loosening, a word kept) or leaves it open,
   * but only while the field is empty or still holds what the look back or
   * last year put there. Anything the member has written stays.
   */
  function go(next: CrossingStep) {
    if (next === 'intend' && !saved) {
      const filled = intentionsFromAnswers(prior, answers)
      setDraft((d) => {
        const out = { ...d }
        for (const key of INTENTION_KEYS) {
          const current = (d[key] ?? '').trim()
          const ours = [prior[key], autoFilled[key]].map((v) => (v ?? '').trim())
          if (!current || ours.includes(current)) out[key] = filled[key]
        }
        return out
      })
      setAutoFilled(filled)
    }
    setError('')
    setPlaying(false)
    if (next === 'welcome') setResume(step === 'back' && !INTENTION_KEYS.some((k) => draft[k]) ? null : step)
    setStep(next)
  }
  const index = steps.indexOf(step)
  const forward = () => go(steps[index + 1])
  const backward = () => go(steps[index - 1])

  /** "Not now": open the app and leave the invitation waiting there. */
  function later() {
    document.cookie = `${THRESHOLD_LATER_COOKIE}=${thresholdLaterValue(owner, planYear)}; path=/; max-age=${400 * 86400}; samesite=lax`
    const phase = invitationPhase(planYear, today)
    if (phase === 'open' && !lapsed) {
      const notice = { [thresholdLaterNotice(planYear)]: new Date().toISOString() }
      writeLocal(owner, NOTICES_KEY, mergeNotices(readNotices(readLocal(owner, NOTICES_KEY)?.data), notice))
      if (progress.stored) void pushRemote(NOTICES_KEY, notice)
    }
    try {
      const keys = thresholdStorageKeys(owner, planYear, phase)
      window.localStorage.setItem(keys.pop, quietUntil(Date.now()))
      window.localStorage.removeItem(keys.hide)
    } catch {
      // The invitation may simply show again.
    }
    store.flush()
    // A full load, so the app's layout reads the choice just made.
    window.location.assign('/today')
  }

  const set = (key: IntentionKey, value: string) => setDraft((d) => ({ ...d, [key]: value }))
  const append = (key: IntentionKey, value: string) =>
    setDraft((d) => {
      const current = (d[key] ?? '').trim()
      return current.includes(value) ? d : { ...d, [key]: (current ? `${current}\n\n${value}` : value).slice(0, 2000) }
    })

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
      if (withIntentions) {
        for (const s of studiesClosed) {
          if (closed.current.has(s.id)) continue
          const result = await studyAction({ op: 'finish', id: s.id, finished: true })
          if ('error' in result) {
            setError(`“${s.question}” couldn't be closed. ${result.error} You can try again, or keep it open for now.`)
            setBusy(null)
            return
          }
          closed.current.add(s.id)
        }
      }
      const res = await fetch('/api/threshold', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          ...(withIntentions
            ? {
                intentions: { word_of_year: draft.word, year_vision: draft.vision, what_to_release: draft.release },
                carried: carriedFromAnswers(answers),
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
      await store.clear()
      router.replace(data.next)
    } catch {
      setError("Couldn't reach the server. Check your connection and try again.")
      setBusy(null)
    }
  }

  const visionMissing = !(draft.vision ?? '').trim()
  const suggestions = crossingSuggestions({
    priorYear, prior, answers, goals, astroWord, sky, record,
    themes: wrapped.wrapped.themes.filter((t) => t.recurring).map((t) => t.label),
  })
  const quiet = wrapped.wrapped.mode === 'sky'
  const learned = record.studies.slice(0, 6)
  const cameTrue = [...honoured.cameTrue, ...goalsHonoured]
  const setDown = [...honoured.setDown, ...goalsSetDown]

  return (
    <JourneyShell
      name={`${priorYear} → ${planYear}`}
      steps={steps.map((key) => ({ key, label: STEP_LABEL[key] }))}
      current={step}
      feature={FEATURE[step]}
      wide={step === 'sky'}
      aside={step !== 'welcome' && <button type="button" className={J.quiet} disabled={busy !== null || adding} onClick={later}>{lapsed ? 'Leave' : 'Save and leave'}</button>}
    >
      {step === 'welcome' && (
        <section className="grid justify-items-center gap-8 py-4 text-center sm:py-10">
          <div className="flex items-center justify-center gap-1 sm:gap-4" aria-hidden>
            <div className="grid h-28 w-28 place-items-center rounded-full border border-white/15 font-serif text-3xl text-bone-muted sm:h-40 sm:w-40 sm:text-5xl">{priorYear}</div>
            <span className="h-px w-6 bg-gradient-to-r from-white/10 to-leather-300 sm:w-14" />
            <Orbit size={150}><span className="font-serif text-4xl text-leather-200">{planYear}</span></Orbit>
          </div>
          <JourneyHeading center title={name ? `${name}, ${planYear} is at the door` : `${planYear} is at the door`}>
            {lapsed
              ? `Take a moment with ${priorYear}. Everything you kept there stays yours to read.`
              : `Look back at ${priorYear}, see what the sky of ${planYear} holds, and choose what you want from it. Nothing is built until you say so.`}
          </JourneyHeading>
          <div className="grid w-full max-w-sm gap-3">
            {resume ? (
              <>
                <button type="button" className={J.primary} onClick={() => go(resume)}>Pick up at {STEP_LABEL[resume].toLowerCase()}</button>
                <button type="button" className={J.secondary} onClick={forward}>Start from the beginning</button>
              </>
            ) : (
              <button type="button" className={J.primary} disabled={busy !== null} onClick={forward}>{lapsed ? `Look back at ${priorYear}` : 'Begin'}</button>
            )}
            {!lapsed && resume !== 'intend' && <button type="button" className={J.secondary} disabled={busy !== null} onClick={() => go('intend')}>Go straight to intentions</button>}
            <button type="button" className={J.quiet} disabled={busy !== null} onClick={later}>Not now</button>
          </div>
          {!lapsed && blueprint.status === 'none' && (
            <div className="grid justify-items-center gap-1 border-t border-white/10 pt-5">
              <button type="button" className={`${J.quiet} underline`} disabled={busy !== null} onClick={() => submit('generate', false)}>
                {busy === 'generate-as-is' ? 'Starting…' : `Build ${planYear} with my ${priorYear} intentions`}
              </button>
              <p className="text-xs text-bone-muted">Everything from {priorYear} stays where it is.</p>
            </div>
          )}
          <JourneyError>{error}</JourneyError>
        </section>
      )}

      {step === 'back' && playing && (
        <>
          <UnwrappedPlayer
            data={wrapped.wrapped}
            report={wrapped.report}
            planYear={planYear}
            prepare={prepare}
            onFinish={() => { setPlaying(false); window.scrollTo({ top: 0 }) }}
            finishLabel="Back to my look back →"
            answers={wrapped.answers}
          />
          <button type="button" className={`${J.quiet} self-center`} onClick={() => setPlaying(false)}>Close Unwrapped</button>
        </>
      )}

      {step === 'back' && !playing && (
        <>
          <JourneyHeading title={`Your ${priorYear}`}>
            {quiet ? 'A year is lived whether or not it was written down. Here is the sky that moved over it.' : 'What you kept, what you noticed and the sky you moved through.'}
          </JourneyHeading>
          <JourneyPanel feature="insights" className="flex flex-wrap items-center justify-between gap-5">
            <div className="grid max-w-md gap-2">
              <p className="shell-kicker">Yearly Unwrapped</p>
              <h2 className="font-serif text-3xl">{priorYear}, told back to you</h2>
              <p className={J.body}>{wrapped.wrapped.word ? `The year of “${wrapped.wrapped.word}”, in a few short scenes.` : 'Your year in a few short scenes.'}</p>
            </div>
            <button type="button" className={J.primary} onClick={() => { setPlaying(true); window.scrollTo({ top: 0 }) }}>Open Unwrapped</button>
          </JourneyPanel>

          {quiet && pastReading && (
            <JourneyPanel feature="year" className="grid gap-3">
              <p className="shell-kicker">The sky over {priorYear}</p>
              <p className="font-serif text-xl leading-relaxed">{pastReading}</p>
            </JourneyPanel>
          )}

          {learned.length > 0 && (
            <JourneyPanel feature="insights" className="grid gap-4">
              <div>
                <p className="shell-kicker">Self-discovery</p>
                <h2 className="mt-2 font-serif text-2xl">What you learned about yourself</h2>
              </div>
              <ul className="grid gap-3">
                {learned.map((s) => (
                  <li key={s.id} className={J.tile}>
                    <p className="font-serif text-lg leading-snug">{s.question}</p>
                    {s.conclusion && <p className="mt-2 border-l-2 border-leather-300/60 pl-3 leading-7">“{s.conclusion}”</p>}
                    <p className={`mt-1.5 ${J.small}`}>{s.progress}{s.open ? '' : ' · Closed'}</p>
                  </li>
                ))}
              </ul>
              <p className={J.small}>Your conclusions stay private. They are shown here only to you.</p>
            </JourneyPanel>
          )}

          {record.topics.length > 0 && (
            <JourneyPanel feature="year" className="grid gap-4">
              <div>
                <p className="shell-kicker">Forecasts</p>
                <h2 className="mt-2 font-serif text-2xl">How your forecast topics turned out</h2>
              </div>
              <ul className="grid gap-3">
                {record.topics.map((t) => (
                  <li key={t.id} className={`${J.tile} flex flex-wrap items-center justify-between gap-3`}>
                    <div className="min-w-0">
                      <p className="font-serif text-lg leading-snug">{t.title}</p>
                      <p className={J.small}>From {t.astrologer} · {t.when}</p>
                    </div>
                    <span className={`rounded-full border px-3 py-1 text-[13px] ${t.outcome ? 'border-leather-300/50 text-bone' : 'border-white/10 text-bone-muted'}`}>{t.outcome ?? 'Not looked back on'}</span>
                  </li>
                ))}
              </ul>
            </JourneyPanel>
          )}
          <JourneyNav onBack={backward} onNext={forward} />
        </>
      )}

      {step === 'carry' && (
        <>
          <JourneyHeading title="What comes with you?">
            See what each thing looked like in {priorYear}, then answer in whatever way is true. Nothing here is scored, and you can leave any of them unanswered.
          </JourneyHeading>
          <LookBackStep priorYear={priorYear} planYear={planYear} prior={prior} answers={answers} onAnswer={onAnswer} goals={goals} onGoal={onGoal} readings={lookBack.readings} canSave={lookBack.canSave}>
            {openStudies.length > 0 && (
              <div className="space-y-4">
                <div className="space-y-1 px-1 pt-2">
                  <p className="shell-kicker">Self-discovery questions</p>
                  <p className="max-w-2xl text-sm leading-relaxed text-bone-muted">Questions stay open unless you close them. Closing happens when you cross over, and your answers are kept.</p>
                </div>
                {openStudies.map((s) => (
                  <article key={s.id} className="space-y-4 rounded-3xl border border-white/10 bg-stone-900/80 px-5 py-6 sm:px-8">
                    <div>
                      <p className="shell-kicker">{s.sky}</p>
                      <p className="mt-2 font-serif text-xl leading-snug">{s.question}</p>
                      <p className={J.small}>{s.progress}</p>
                    </div>
                    <div role="group" aria-label={`What happens to “${s.question}”`} className="flex flex-wrap gap-2">
                      {([['keep', 'Keep following it'], ['close', 'Close it here']] as const).map(([value, label]) => (
                        <button key={value} type="button" className={J.chip} aria-pressed={studies[s.id] === value} onClick={() => setStudies((m) => ({ ...m, [s.id]: value }))}>{label}</button>
                      ))}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </LookBackStep>
          <JourneyNav onBack={backward} onNext={forward} />
        </>
      )}

      {step === 'sky' && sky && (
        <>
          <JourneyHeading title={`The sky of ${planYear}`}>Eclipses, retrogrades and the slow planets, placed over your own chart.</JourneyHeading>
          <YearRing year={sky} />
          <JourneyNav onBack={backward} onNext={forward} next="Set my intentions" />
        </>
      )}

      {step === 'intend' && (
        <>
          <JourneyHeading title={`What you want ${planYear} to hold`}>
            Your Blueprint, month briefs and Stelloquy all read these. Write them in your own words. They can be plain.
          </JourneyHeading>
          {(cameTrue.length > 0 || goalsComing.length > 0) && (
            <div className={`${J.tile} grid gap-3 text-sm leading-6`}>
              {cameTrue.length > 0 && <p className="text-bone-muted"><span className="text-bone">Came true in {priorYear}:</span> {cameTrue.join(' · ')}</p>}
              {goalsComing.length > 0 && <p className="text-bone-muted"><span className="text-bone">Goals coming with you:</span> {goalsComing.join(' · ')}</p>}
            </div>
          )}
          <JourneyPanel className="grid gap-8">
            <div className="grid gap-3">
              <label htmlFor={ids.vision} className={J.label}>Your vision for {planYear}</label>
              <textarea id={ids.vision} className={J.field} rows={5} maxLength={2000} value={draft.vision ?? ''} onChange={(e) => set('vision', e.target.value)} placeholder={`By the end of ${planYear}, I'd like…`} aria-describedby={`${ids.vision}-hint`} />
              <p id={`${ids.vision}-hint`} className={J.small}>This is the one your Blueprint is built around.</p>
              <Suggestions
                items={[...(honoured.kept ? [{ text: honoured.kept.trim(), source: 'What you chose to keep after all' }] : []), ...suggestions.vision]}
                current={draft.vision ?? ''}
                onPick={(t) => append('vision', t)}
              />
            </div>
            <div className="grid gap-3">
              <label htmlFor={ids.word} className={J.label}>A word for {planYear} <span className="font-normal text-bone-muted">(optional)</span></label>
              <input id={ids.word} className={`${J.field} font-serif text-xl italic`} maxLength={80} value={draft.word ?? ''} onChange={(e) => set('word', e.target.value)} placeholder="One word to come back to" />
              <Suggestions items={suggestions.word} current={draft.word ?? ''} onPick={(t) => set('word', t)} />
            </div>
            <div className="grid gap-3">
              <label htmlFor={ids.release} className={J.label}>What you&apos;re releasing <span className="font-normal text-bone-muted">(optional)</span></label>
              <textarea id={ids.release} className={J.field} rows={3} maxLength={2000} value={draft.release ?? ''} onChange={(e) => set('release', e.target.value)} placeholder={`What you're setting down as ${priorYear} ends`} />
              <Suggestions items={suggestions.release} current={draft.release ?? ''} onPick={(t) => append('release', t)} />
            </div>
          </JourneyPanel>
          <JourneyNav onBack={backward} onNext={forward} disabled={visionMissing} />
        </>
      )}

      {step === 'voices' && (
        <>
          <JourneyHeading title={`Whose forecast will you follow in ${planYear}?`}>
            If an astrologer&apos;s reading helps you think about the year, bring it along.
          </JourneyHeading>
          <VoicesStep today={today} year={planYear} forecasts={forecasts} onBusy={setAdding} onAdd={(f) => setForecasts((list) => [f, ...list.filter((x) => x.id !== f.id)])} />
          <JourneyNav onBack={backward} onNext={forward} next={forecasts.length ? 'Continue' : 'Skip for now'} busy={adding} />
        </>
      )}

      {step === 'renew' && (
        <>
          <JourneyHeading title={`Into ${planYear}`} />
          <JourneyPanel className="space-y-5">
            <p className="leading-relaxed text-bone-muted">
              Your access has ended, so {planYear} isn&apos;t open yet. Your {priorYear} stays yours to read: your journal, your
              patterns and your saved conversations, all where you left them.
            </p>
            <p className="leading-relaxed text-bone-muted">
              Choosing a plan opens {planYear}. Then come back here to choose what you carry, set your intentions, and build your{' '}
              {planYear} Blueprint around them.
            </p>
            <div className="flex flex-col gap-3 sm:flex-row">
              <Link href="/pricing" className={J.primary}>See plans for {planYear} →</Link>
              <button type="button" className={J.secondary} onClick={later}>Back to Today</button>
            </div>
          </JourneyPanel>
          <JourneyNav onBack={backward} />
        </>
      )}

      {step === 'cross' && (
        <>
          <JourneyHeading title={`Into ${planYear}`} />
          <JourneyPanel className="space-y-6">
            <dl className="grid gap-5">
              {draft.word?.trim() && <Summary label="Word"><span className="font-serif text-4xl italic">{draft.word}</span></Summary>}
              <Summary label="Vision">{draft.vision}</Summary>
              {draft.release?.trim() && <Summary label="Releasing">{draft.release}</Summary>}
              {goalsComing.length > 0 && <Summary label="Goals">{goalsComing.join('\n')}</Summary>}
              {cameTrue.length > 0 && <Summary label={`Honoured from ${priorYear}`}>{cameTrue.join('\n')}</Summary>}
              {setDown.length > 0 && <Summary label="Set down">{setDown.join('\n')}</Summary>}
              {studiesKept.length > 0 && <Summary label="Questions still open">{studiesKept.map((s) => s.question).join('\n')}</Summary>}
              {studiesClosed.length > 0 && <Summary label="Questions to close">{studiesClosed.map((s) => s.question).join('\n')}</Summary>}
              {forecasts.length > 0 && <Summary label="Voices">{forecasts.map((f) => `${f.title}, by ${f.astrologer}`).join('\n')}</Summary>}
            </dl>
            <button type="button" className={`${J.quiet} -ml-3`} disabled={busy !== null} onClick={() => go('intend')}>Edit intentions</button>
            <hr className="border-white/10" />
            {blueprint.status === 'none' && (
              <p className="leading-relaxed text-bone-muted">
                Your {planYear} Blueprint will be built from these, your chart, and the real sky of {planYear}. It takes 5–15 minutes and builds in the background, so you can keep using Kairos. Your journal, goals and captures all come with you.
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
                <button type="button" className={J.secondary} disabled={busy !== null} onClick={renew}>
                  {busy === 'renew' ? 'Opening checkout…' : `Renew for ${planYear} →`}
                </button>
              </div>
            )}

            <JourneyError>{error}</JourneyError>

            <div className="flex flex-col flex-wrap gap-3 sm:flex-row">
              {blueprint.status === 'none' && (
                <button type="button" className={J.primary} disabled={busy !== null} onClick={() => submit('generate', true)}>
                  {busy === 'generate' ? 'Starting…' : `Build my ${planYear} Blueprint`}
                </button>
              )}
              {(blueprint.status === 'ready' || blueprint.status === 'error') && blueprint.canRebuild && (
                <button type="button" className={J.primary} disabled={busy !== null} onClick={() => submit('rebuild', true)}>
                  {busy === 'rebuild' ? 'Starting…' : `Rebuild ${planYear} with these`}
                </button>
              )}
              {blueprint.status !== 'none' && (
                <button type="button" className={blueprint.canRebuild && blueprint.status !== 'generating' ? J.secondary : J.primary} disabled={busy !== null} onClick={() => submit('keep', true)}>
                  {busy === 'keep' ? 'Saving…' : blueprint.status === 'ready' && blueprint.canRebuild ? `Keep my current ${planYear} Blueprint` : 'Save my intentions'}
                </button>
              )}
            </div>
          </JourneyPanel>
          <JourneyNav onBack={backward} busy={busy !== null} />
        </>
      )}

      {!lapsed && step !== 'welcome' && !playing && <SavedNote where={store.where} />}
    </JourneyShell>
  )
}
