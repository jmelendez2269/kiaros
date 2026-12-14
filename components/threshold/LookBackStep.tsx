'use client'

import Link from 'next/link'
import { useId, useState } from 'react'

import { FEATURE_ACCENT } from '@/components/almanac/feature-tones'
import { useStelloquy } from '@/components/oracle/StelloquyProvider'
import { GOAL_CHOICE_COPY, GOAL_CHOICES, MAX_RESHAPED_TITLE, type GoalChoice, type ReviewGoal } from '@/lib/look-ahead/goals'
import {
  goalItemKey,
  intentionCopy,
  stelloquyLookBackPrompt,
  MAX_NEW_TEXT,
  type ChoiceOption,
  type IntentionAnswer,
  type IntentionAnswers,
  type IntentionChoice,
  type IntentionKey,
  type Intentions,
  type LookBackItemKey,
  type LookBackReading,
} from '@/lib/threshold/look-back'

/** The readings are part of the year's look back: Insights cyan. Talking it through is Stelloquy blue. */
const READ = FEATURE_ACCENT.insights
const TALK = FEATURE_ACCENT.stelloquy

export type LookBackGoal = ReviewGoal

interface Props {
  priorYear: number
  planYear: number
  prior: Intentions
  answers: IntentionAnswers
  onAnswer: (key: IntentionKey, answer: IntentionAnswer) => void
  goals: LookBackGoal[]
  onGoal: (goalId: string, choice: GoalChoice | null, reshapedTitle: string | null) => void
  readings: Partial<Record<LookBackItemKey, LookBackReading>>
  /** False when answers can't be saved just now: they still shape this crossing, but aren't kept. */
  canSave: boolean
  onBack: () => void
  onContinue: () => void
}

const pill =
  'rounded-full border px-4 text-left text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-60'
const secondary =
  'rounded-2xl border border-white/15 px-5 py-3 text-sm text-bone-muted hover:border-white/30 hover:text-bone disabled:opacity-50'
const primary =
  'rounded-2xl border border-leather-400/50 bg-leather-500/35 px-6 py-3 font-medium text-bone shadow-glow hover:bg-leather-500/45 disabled:cursor-not-allowed disabled:opacity-50'
const field =
  'w-full rounded-xl border border-white/10 bg-stone-950/60 px-4 py-3 text-bone placeholder:text-bone-muted/50 focus:border-leather-400/60 focus:outline-none'

function formatDay(date: string): string {
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`))
}

async function saveAnswer(body: { key: LookBackItemKey; choice: string | null; newText?: string | null }): Promise<string | null> {
  try {
    const res = await fetch('/api/threshold/look-back', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    if (res.ok) return null
    const data = (await res.json().catch(() => ({}))) as { error?: string }
    return data.error ?? 'Your answer could not be saved just now. Please try again.'
  } catch {
    return "Couldn't reach the server. Check your connection and try again."
  }
}

/** What this item looked like in the closing year, written on request and kept. */
function Reading({ itemKey, label, text, priorYear, planYear, initial }: {
  itemKey: LookBackItemKey; label: string; text: string; priorYear: number; planYear: number; initial: LookBackReading | null
}) {
  const { openWith, hasOracleAccess } = useStelloquy()
  const [reading, setReading] = useState<LookBackReading | null>(initial)
  const [state, setState] = useState<'idle' | 'loading' | 'error'>('idle')
  const [error, setError] = useState('')

  async function read() {
    setState('loading')
    setError('')
    try {
      const res = await fetch('/api/threshold/look-back', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: itemKey }),
      })
      const data = (await res.json().catch(() => ({}))) as { data?: LookBackReading; error?: string }
      if (!res.ok || !data.data) {
        setError(data.error ?? 'This look back couldn’t be written just now. Please try again in a moment.')
        setState('error')
        return
      }
      setReading(data.data)
      setState('idle')
    } catch {
      setError("Couldn't reach the server. Check your connection and try again.")
      setState('error')
    }
  }

  const talk = (
    <div className="flex flex-wrap items-center gap-3">
      {hasOracleAccess ? (
        <button
          type="button"
          onClick={() => openWith(stelloquyLookBackPrompt({ label, text, reading }, priorYear, planYear))}
          className="rounded-full border px-4 py-2 text-sm font-medium"
          style={{ minHeight: 44, borderColor: `${TALK.base}88`, color: TALK.hi, background: `${TALK.deeper}55` }}
        >
          Talk this through with Stelloquy
        </button>
      ) : (
        <p className="text-xs text-bone-muted">
          Talking this through with Stelloquy comes with{' '}
          <Link href="/oracle" className="underline underline-offset-4" style={{ color: TALK.hi }}>Planner + Oracle</Link>.
        </p>
      )}
    </div>
  )

  if (!reading) {
    return (
      <div className="space-y-3 rounded-2xl border border-white/10 bg-stone-950/40 p-4">
        <button
          type="button"
          onClick={read}
          disabled={state === 'loading'}
          className="text-sm font-medium underline-offset-4 hover:underline disabled:opacity-70"
          style={{ color: READ.hi, minHeight: 44 }}
          aria-busy={state === 'loading'}
        >
          {state === 'loading' ? `Reading your ${priorYear}…` : `What this looked like in ${priorYear} →`}
        </button>
        {state === 'loading' ? (
          <p className="text-xs text-bone-muted">Going through your journal, check-ins and the sky. This takes a few seconds.</p>
        ) : null}
        {error ? <p role="alert" className="text-sm text-bone-muted">{error}</p> : null}
        {talk}
      </div>
    )
  }

  return (
    <div className="space-y-4 rounded-2xl border p-4 sm:p-5" style={{ borderColor: `${READ.base}33`, background: `${READ.deeper}22` }}>
      <p className="text-[11px] uppercase tracking-[0.18em]" style={{ color: READ.hi }}>In your {priorYear}</p>
      <p className="leading-relaxed text-bone">{reading.summary}</p>
      {reading.moments.length ? (
        <ol className="space-y-2" style={{ listStyle: 'none', padding: 0 }}>
          {reading.moments.map((m) => (
            <li key={`${m.date}-${m.line.slice(0, 12)}`} className="flex gap-3 text-sm leading-relaxed">
              <span className="w-14 shrink-0 font-mono text-xs text-bone-muted" style={{ paddingTop: 2 }}>{formatDay(m.date)}</span>
              <span className="text-bone-muted">{m.line}</span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-xs text-bone-muted">Little of this one was written down, so it&apos;s read through the sky. Time off the page is still lived time.</p>
      )}
      {reading.sky ? <p className="text-sm leading-relaxed text-bone-muted">{reading.sky}</p> : null}
      <p className="font-serif text-lg italic leading-snug text-bone">{reading.question}</p>
      {talk}
    </div>
  )
}

function Choices<C extends string>({ name, options, value, onPick, disabled }: {
  name: string; options: ChoiceOption<C>[]; value: C | null; onPick: (value: C) => void; disabled?: boolean
}) {
  const picked = options.find((o) => o.value === value)
  return (
    <div className="space-y-2">
      <div role="group" aria-label={name} className="flex flex-wrap gap-2">
        {options.map((o) => {
          const on = o.value === value
          return (
            <button
              key={o.value}
              type="button"
              aria-pressed={on}
              disabled={disabled}
              onClick={() => onPick(o.value)}
              className={`${pill} ${on ? 'border-leather-300/70 bg-leather-500/30 text-bone' : 'border-white/15 text-bone-muted hover:border-white/30 hover:text-bone'}`}
              style={{ minHeight: 44 }}
            >
              {o.label}
            </button>
          )
        })}
      </div>
      {picked ? <p className="text-xs text-bone-muted">{picked.hint}</p> : null}
    </div>
  )
}

function IntentionCard({ itemKey, prior, answer, onAnswer, priorYear, planYear, reading, canSave }: {
  itemKey: IntentionKey; prior: string; answer: IntentionAnswer; onAnswer: Props['onAnswer']
  priorYear: number; planYear: number; reading: LookBackReading | null; canSave: boolean
}) {
  const copy = intentionCopy(priorYear, planYear)[itemKey] as { label: string; question: string; options: ChoiceOption<IntentionChoice>[] }
  const textId = useId()
  const [draft, setDraft] = useState(answer.newText ?? prior)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function pick(choice: IntentionChoice, newText: string | null = null) {
    const before = answer
    const next = { choice, newText: choice === 'changed' ? newText : null }
    onAnswer(itemKey, next)
    if (!canSave) return
    setBusy(true)
    setError('')
    const err = await saveAnswer({ key: itemKey, choice, newText: next.newText })
    setBusy(false)
    if (err) {
      setError(err)
      onAnswer(itemKey, before)
    }
  }

  return (
    <article className="shell-panel space-y-5 px-5 py-6 sm:px-8">
      <div>
        <p className="shell-kicker">{copy.label}</p>
        <p className={`mt-2 whitespace-pre-line text-bone ${itemKey === 'word' ? 'font-serif text-3xl italic' : 'leading-relaxed'}`}>{prior}</p>
      </div>
      <Reading itemKey={itemKey} label={copy.label} text={prior} priorYear={priorYear} planYear={planYear} initial={reading} />
      <div className="space-y-3">
        <p className="text-sm text-bone">{copy.question}</p>
        <Choices name={copy.question} options={copy.options} value={answer.choice} onPick={(c) => void pick(c, c === 'changed' ? answer.newText : null)} disabled={busy} />
        {itemKey === 'vision' && answer.choice === 'changed' ? (
          <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); void pick('changed', draft.trim() || null) }}>
            <label htmlFor={textId} className="text-sm text-bone">How it reads now</label>
            <textarea id={textId} className={field} rows={4} maxLength={MAX_NEW_TEXT} value={draft} onChange={(e) => setDraft(e.target.value)} />
            <button type="submit" disabled={busy || !draft.trim()} className="rounded-full border border-leather-400/50 bg-leather-500/30 px-4 text-sm text-bone disabled:opacity-50" style={{ minHeight: 44 }}>
              {busy ? 'Saving…' : answer.newText && answer.newText === draft.trim() ? 'Saved' : 'Keep these words'}
            </button>
          </form>
        ) : null}
        {error ? <p role="alert" className="text-sm text-bone-muted">{error}</p> : null}
      </div>
    </article>
  )
}

function GoalCard({ goal, onGoal, priorYear, planYear, reading, canSave }: {
  goal: LookBackGoal; onGoal: Props['onGoal']; priorYear: number; planYear: number; reading: LookBackReading | null; canSave: boolean
}) {
  const inputId = useId()
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(goal.reshapedTitle ?? goal.title)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const options = GOAL_CHOICES.map((value) => ({ value, ...GOAL_CHOICE_COPY[value] }))

  async function pick(choice: GoalChoice, reshapedTitle: string | null = null) {
    const before = { choice: goal.choice, reshapedTitle: goal.reshapedTitle }
    onGoal(goal.id, choice, reshapedTitle)
    setEditing(false)
    if (!canSave) return
    setBusy(true)
    setError('')
    const err = await saveAnswer({ key: goalItemKey(goal.id), choice, newText: reshapedTitle })
    setBusy(false)
    if (err) {
      setError(err)
      onGoal(goal.id, before.choice, before.reshapedTitle)
    }
  }

  const label = `A goal in ${goal.areaLabel}`
  return (
    <article className="shell-panel space-y-5 px-5 py-6 sm:px-8">
      <div>
        <p className="shell-kicker">{goal.areaLabel}{goal.status === 'paused' ? ' · paused' : ''}</p>
        <p className="mt-2 font-serif text-xl leading-snug text-bone">“{goal.choice === 'reshape' && goal.reshapedTitle ? goal.reshapedTitle : goal.title}”</p>
        {goal.choice === 'reshape' && goal.reshapedTitle ? <p className="mt-1 text-xs text-bone-muted">was “{goal.title}”</p> : null}
      </div>
      <Reading itemKey={goalItemKey(goal.id)} label={label} text={goal.title} priorYear={priorYear} planYear={planYear} initial={reading} />
      <div className="space-y-3">
        <p className="text-sm text-bone">Where did it get to?</p>
        <Choices
          name={`Where “${goal.title}” got to`}
          options={options}
          value={editing ? 'reshape' : goal.choice}
          onPick={(c) => (c === 'reshape' ? setEditing(true) : void pick(c))}
          disabled={busy}
        />
        {editing ? (
          <form className="flex flex-wrap items-center gap-2.5" onSubmit={(e) => { e.preventDefault(); void pick('reshape', draft.trim() || null) }}>
            <label className="sr-only" htmlFor={inputId}>The goal in new words</label>
            <input id={inputId} className={`${field} min-w-0 flex-1`} style={{ flexBasis: 240 }} maxLength={MAX_RESHAPED_TITLE} value={draft} autoFocus onChange={(e) => setDraft(e.target.value)} />
            <button type="submit" disabled={busy} className="rounded-full border border-leather-400/50 bg-leather-500/30 px-4 text-sm text-bone" style={{ minHeight: 44 }}>
              {busy ? 'Saving…' : 'Keep these words'}
            </button>
            <button type="button" onClick={() => setEditing(false)} className="rounded-full px-3 text-sm text-bone-muted" style={{ minHeight: 44 }}>Not now</button>
          </form>
        ) : null}
        {error ? <p role="alert" className="text-sm text-bone-muted">{error}</p> : null}
      </div>
    </article>
  )
}

/**
 * The look back, between Unwrapped and new intentions: each thing set for the
 * closing year, what it looked like in that year, a way to talk it through,
 * and answers that fit it. Nothing has to be answered to move on.
 */
export function LookBackStep({ priorYear, planYear, prior, answers, onAnswer, goals, onGoal, readings, canSave, onBack, onContinue }: Props) {
  const keys = (['word', 'vision', 'release'] as IntentionKey[]).filter((k) => prior[k]?.trim())
  return (
    <section className="ob-step space-y-6">
      <div className="space-y-2 px-1">
        <p className="shell-kicker">Looking back</p>
        <h2 className="font-serif text-3xl text-bone">What you set for {priorYear}</h2>
        <p className="max-w-2xl text-sm leading-relaxed text-bone-muted">
          Before you set anything new, see what each of these looked like in your year. Talk any of them through with
          Stelloquy, then answer in whatever way is true. Nothing here is scored, and you can leave any of them unanswered.
        </p>
        {!canSave ? (
          <p className="text-sm text-bone-muted">Your answers can&apos;t be kept just now, but they still shape this crossing.</p>
        ) : null}
      </div>

      {keys.map((key) => (
        <IntentionCard
          key={key}
          itemKey={key}
          prior={prior[key]!}
          answer={answers[key]}
          onAnswer={onAnswer}
          priorYear={priorYear}
          planYear={planYear}
          reading={readings[key] ?? null}
          canSave={canSave}
        />
      ))}

      {goals.length ? (
        <div className="space-y-4">
          <div className="space-y-1 px-1 pt-2">
            <p className="shell-kicker">Your goals</p>
            <p className="max-w-2xl text-sm leading-relaxed text-bone-muted">
              Your journal, captures and patterns come with you untouched. Goals are worth a second look: your {planYear} Blueprint
              plans around the ones still unfolding or changed, and honours the rest.
            </p>
          </div>
          {goals.map((goal) => (
            <GoalCard key={goal.id} goal={goal} onGoal={onGoal} priorYear={priorYear} planYear={planYear} reading={readings[goalItemKey(goal.id)] ?? null} canSave={canSave} />
          ))}
        </div>
      ) : null}

      <nav className="flex justify-between gap-3">
        <button type="button" className={secondary} onClick={onBack}>← Back to {priorYear}</button>
        <button type="button" className={primary} onClick={onContinue}>Set my {planYear} intentions →</button>
      </nav>
    </section>
  )
}
