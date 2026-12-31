'use client'

import { useMemo, useState, useTransition } from 'react'
import { Frame } from '@/components/almanac'
import { FEATURE_ACCENT } from '@/components/almanac/feature-tones'
import { BASIS_LABEL, OUTCOME_LABEL, PAGE, SLOT_LABEL } from '@/lib/timing/copy'
import { TIMING_INTENTIONS, classifyTaskTitle, type TimingIntentionId } from '@/lib/timing/intentions'
import type { FindResult, Outcome, SavedChoice, SuggestedWindow, TimingReason } from '@/lib/timing/model'
import {
  chooseWindowAction,
  findWindowsAction,
  recordOutcomeAction,
  setTuningAction,
} from '@/app/(app)/planner/find-a-time/actions'

const ACCENT = FEATURE_ACCENT.today

function ReasonList({ title, reasons }: { title: string; reasons: TimingReason[] }) {
  if (!reasons.length) return null
  return (
    <div className="grid gap-2">
      <p className="text-xs font-semibold uppercase tracking-wide text-bone-muted">{title}</p>
      <ul className="grid gap-2">
        {reasons.map((r) => (
          <li key={r.text} className="text-sm leading-relaxed text-bone">
            {r.text}{' '}
            <span className="text-bone-muted">
              ({PAGE.sourcePrefix}: {BASIS_LABEL[r.basis]})
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function WindowCard({
  window,
  canWrite,
  pending,
  onChoose,
}: {
  window: SuggestedWindow
  canWrite: boolean
  pending: boolean
  onChoose: (addToPlanner: boolean) => void
}) {
  const [add, setAdd] = useState(true)
  return (
    <Frame feature="today" padding={20}>
      <div className="grid gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-sm font-semibold" style={{ color: ACCENT.hi }}>
            {SLOT_LABEL[window.slot]}
          </p>
          <p className="text-sm text-bone-muted">{window.tier}</p>
        </div>
        <p className="font-serif text-xl text-bone">{window.whenLabel}</p>
        <p className="text-sm text-bone-muted">{window.hourLabel}</p>
        {window.caution ? (
          <p className="text-sm text-bone-muted">This window carries a caution. It can still be chosen.</p>
        ) : null}
        <ReasonList title={PAGE.reasonsFor} reasons={window.reasonsFor} />
        <ReasonList title={PAGE.reasonsAgainst} reasons={window.reasonsAgainst} />
        {window.adaptation ? <p className="text-sm leading-relaxed text-bone-muted">{window.adaptation}</p> : null}
        {canWrite ? (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <label className="flex items-center gap-2 text-sm text-bone">
              <input type="checkbox" checked={add} onChange={(e) => setAdd(e.target.checked)} />
              {PAGE.addPlanner}
            </label>
            <button
              type="button"
              disabled={pending}
              onClick={() => onChoose(add)}
              className="rounded-full border border-leather-400/50 bg-leather-500/20 px-4 py-2 text-sm text-bone disabled:opacity-60"
            >
              {PAGE.choose}
            </button>
          </div>
        ) : (
          <p className="text-sm text-bone-muted">{PAGE.planNeeded}</p>
        )}
      </div>
    </Frame>
  )
}

function ChoiceRow({
  choice,
  today,
  canWrite,
  onSaved,
}: {
  choice: SavedChoice
  today: string
  canWrite: boolean
  onSaved: () => void
}) {
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, start] = useTransition()
  const passed = choice.item_date < today
  const when = `${choice.item_date} · ${choice.hour_ruler} hour`

  const send = (outcome: Outcome) => {
    setError(null)
    start(async () => {
      const result = await recordOutcomeAction({ id: choice.id, outcome, note })
      if (result.error) setError(result.error)
      else onSaved()
    })
  }

  return (
    <Frame feature="today" padding={16}>
      <div className="grid gap-2">
        <p className="text-sm text-bone">
          {choice.title || choice.intention_id} · {when}
        </p>
        <p className="text-xs text-bone-muted">
          {SLOT_LABEL[choice.slot as keyof typeof SLOT_LABEL] ?? choice.slot} · {choice.tier}
          {choice.plan_item_id ? ' · On the planner' : ''}
        </p>
        {choice.outcome ? (
          <p className="text-sm text-bone-muted">
            {OUTCOME_LABEL[choice.outcome]}
            {choice.outcome_note ? ` · ${choice.outcome_note}` : ''}
          </p>
        ) : passed && canWrite ? (
          <div className="grid gap-2">
            <p className="text-sm text-bone">{PAGE.howWent}</p>
            <div className="flex flex-wrap gap-2">
              {(['well', 'mixed', 'hard'] as const).map((o) => (
                <button
                  key={o}
                  type="button"
                  disabled={pending}
                  onClick={() => send(o)}
                  className="rounded-full border border-border/70 px-3 py-1.5 text-sm text-bone"
                >
                  {OUTCOME_LABEL[o]}
                </button>
              ))}
              <button
                type="button"
                disabled={pending}
                onClick={() => send('skipped')}
                className="rounded-full px-3 py-1.5 text-sm text-bone-muted"
              >
                {PAGE.skip}
              </button>
            </div>
            <label className="grid gap-1 text-sm text-bone-muted">
              {PAGE.noteLabel}
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={400}
                className="rounded-xl border border-border/70 bg-stone-950/50 px-3 py-2 text-bone"
              />
            </label>
            {error ? (
              <p role="alert" className="text-sm text-red-200">
                {error}
              </p>
            ) : null}
          </div>
        ) : null}
      </div>
    </Frame>
  )
}

export function DateFinder({
  today,
  defaultFrom,
  defaultTo,
  initialIntention,
  initialTitle,
  classifiedFromTitle,
  canWrite,
  personalTuning,
  choices,
  hasChart,
}: {
  today: string
  defaultFrom: string
  defaultTo: string
  initialIntention: string
  initialTitle: string
  classifiedFromTitle: boolean
  canWrite: boolean
  personalTuning: boolean
  choices: SavedChoice[]
  hasChart: boolean
}) {
  const [intention, setIntention] = useState(initialIntention)
  const [title, setTitle] = useState(initialTitle)
  const [from, setFrom] = useState(defaultFrom)
  const [to, setTo] = useState(defaultTo)
  const [tuning, setTuning] = useState(personalTuning)
  const [result, setResult] = useState<FindResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState<string | null>(null)
  const [pending, start] = useTransition()
  const [list, setList] = useState(choices)

  const suggested = useMemo(() => (title.trim() ? classifyTaskTitle(title) : null), [title])

  const upcoming = list.filter((c) => c.item_date >= today)
  const past = list.filter((c) => c.item_date < today)

  const search = () => {
    setError(null)
    setSaved(null)
    start(async () => {
      const picked = intention || suggested || ''
      const response = await findWindowsAction({
        intention: picked || undefined,
        title: title.trim() || undefined,
        from,
        to,
        personalTuning: tuning,
      })
      if (response.error) {
        setError(response.error)
        setResult(null)
        return
      }
      const data = response.data as FindResult
      setResult(data)
      if (data.intentionId) setIntention(data.intentionId)
    })
  }

  const choose = (window: SuggestedWindow, addToPlanner: boolean) => {
    setError(null)
    start(async () => {
      const response = await chooseWindowAction({
        intention: intention || result?.intentionId,
        title: title.trim() || undefined,
        from,
        to,
        windowId: window.id,
        addToPlanner,
        personalTuning: tuning,
      })
      if (response.error) {
        setError(response.error)
        return
      }
      const data = response.data as { choice: SavedChoice }
      setList((prev) => [data.choice, ...prev])
      setSaved(PAGE.chosen)
    })
  }

  const toggleTuning = (on: boolean) => {
    setTuning(on)
    start(async () => {
      const response = await setTuningAction({ personalTuning: on })
      if (response.error) setError(response.error)
    })
  }

  return (
    <div className="grid gap-6">
      <Frame feature="today">
        <form
          className="grid gap-5"
          onSubmit={(e) => {
            e.preventDefault()
            search()
          }}
        >
          <fieldset className="grid gap-2">
            <legend className="text-sm font-semibold text-bone">{PAGE.intentionLegend}</legend>
            <div className="flex flex-wrap gap-2">
              {TIMING_INTENTIONS.map((item) => {
                const active = intention === item.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setIntention(item.id)}
                    className={`rounded-full border px-3 py-1.5 text-sm ${
                      active ? 'border-leather-400/60 bg-leather-500/25 text-bone' : 'border-border/70 text-bone-muted'
                    }`}
                  >
                    {item.label}
                  </button>
                )
              })}
            </div>
          </fieldset>

          <label className="grid gap-1 text-sm text-bone">
            {PAGE.titleLabel}
            <input
              value={title}
              onChange={(e) => {
                const next = e.target.value
                setTitle(next)
                const hit = classifyTaskTitle(next)
                if (hit) setIntention(hit)
              }}
              maxLength={120}
              placeholder={PAGE.titlePlaceholder}
              className="rounded-xl border border-border/70 bg-stone-950/50 px-3 py-2 text-bone"
            />
            <span className="text-xs text-bone-muted">
              {classifiedFromTitle || suggested
                ? `Suggested intention: ${TIMING_INTENTIONS.find((i) => i.id === (intention || suggested))?.label ?? ''}`
                : PAGE.classifyHint}
            </span>
          </label>

          <fieldset className="grid gap-3 sm:grid-cols-2">
            <legend className="text-sm font-semibold text-bone sm:col-span-2">{PAGE.rangeLegend}</legend>
            <label className="grid gap-1 text-sm text-bone">
              {PAGE.fromLabel}
              <input
                type="date"
                value={from}
                min={today}
                onChange={(e) => setFrom(e.target.value)}
                className="rounded-xl border border-border/70 bg-stone-950/50 px-3 py-2 text-bone"
              />
            </label>
            <label className="grid gap-1 text-sm text-bone">
              {PAGE.toLabel}
              <input
                type="date"
                value={to}
                min={from}
                onChange={(e) => setTo(e.target.value)}
                className="rounded-xl border border-border/70 bg-stone-950/50 px-3 py-2 text-bone"
              />
            </label>
          </fieldset>

          <fieldset className="grid gap-2">
            <legend className="text-sm font-semibold text-bone">{PAGE.tuningLegend}</legend>
            <label className="flex items-center gap-2 text-sm text-bone">
              <input
                type="checkbox"
                checked={tuning}
                disabled={!canWrite}
                onChange={(e) => toggleTuning(e.target.checked)}
              />
              {tuning ? PAGE.tuningOn : PAGE.tuningOff}
            </label>
          </fieldset>

          {!hasChart ? <p className="text-sm text-bone-muted">{PAGE.noChart}</p> : null}

          <button
            type="submit"
            disabled={pending}
            className="w-fit rounded-full border border-leather-400/50 bg-leather-500/20 px-5 py-2 text-sm text-bone disabled:opacity-60"
          >
            {pending ? PAGE.searching : PAGE.search}
          </button>
        </form>
      </Frame>

      {error ? (
        <p role="alert" className="rounded-2xl border border-red-500/30 bg-red-950/25 p-4 text-sm text-red-100">
          {error}
        </p>
      ) : null}
      {saved ? <p className="text-sm text-bone">{saved}</p> : null}

      {result ? (
        <div className="grid gap-4">
          {result.notes.map((n) => (
            <p key={n} className="text-sm leading-relaxed text-bone-muted">
              {n}
            </p>
          ))}
          {result.tuningNotes.map((n) => (
            <p key={n} className="text-sm leading-relaxed text-bone">
              {n}
            </p>
          ))}
          {result.windows.map((w) => (
            <WindowCard
              key={w.id}
              window={w}
              canWrite={canWrite}
              pending={pending}
              onChoose={(addToPlanner) => choose(w, addToPlanner)}
            />
          ))}
          <p className="text-sm leading-relaxed text-bone-muted">{PAGE.footer}</p>
        </div>
      ) : null}

      <section className="grid gap-3">
        <h2 className="font-serif text-2xl text-bone">{PAGE.upcoming}</h2>
        {upcoming.length ? (
          upcoming.map((c) => (
            <ChoiceRow key={c.id} choice={c} today={today} canWrite={canWrite} onSaved={() => window.location.reload()} />
          ))
        ) : (
          <p className="text-sm text-bone-muted">{PAGE.emptyUpcoming}</p>
        )}
      </section>

      <section className="grid gap-3">
        <h2 className="font-serif text-2xl text-bone">{PAGE.past}</h2>
        {past.length ? (
          past.map((c) => (
            <ChoiceRow key={c.id} choice={c} today={today} canWrite={canWrite} onSaved={() => window.location.reload()} />
          ))
        ) : (
          <p className="text-sm text-bone-muted">{PAGE.emptyPast}</p>
        )}
      </section>
    </div>
  )
}

export type { TimingIntentionId }
