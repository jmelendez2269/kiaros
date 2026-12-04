'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { BRAND } from '@/lib/brand'
import {
  addDaysISO,
  FOLLOW_UP_ABOUT_MAX,
  FOLLOW_UP_MAX_DAYS,
  FOLLOW_UP_OUTCOME_MAX,
  followUpDateLabel,
  type ReadingFollowUp,
} from '@/lib/journal/reading-import'

export type FollowUpAction =
  | { action: 'set'; about: string | null; on: string }
  | { action: 'snooze'; on: string }
  | { action: 'close'; outcome: string | null }
  | { action: 'clear' }

/** Saves a follow-up change for a reading; shared with the Today card. */
export async function saveFollowUp(entryId: string, body: FollowUpAction): Promise<ReadingFollowUp | null> {
  const response = await fetch(`/api/journal/${entryId}/follow-up`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const payload = (await response.json().catch(() => null)) as { followUp?: ReadingFollowUp | null; error?: string } | null
  if (!response.ok || !payload) throw new Error(payload?.error || 'That could not be saved just now.')
  return payload.followUp ?? null
}

const fieldClass =
  'w-full rounded-xl border border-border/80 bg-stone-950/80 px-4 py-3 text-sm text-bone placeholder:text-bone-muted/40 focus:outline-none focus:ring-1 focus:ring-moss-400'
const labelClass = 'mb-2 block text-[0.8125rem] font-medium text-bone-muted/60'
const quietButton =
  'text-sm text-bone-muted underline decoration-border underline-offset-4 transition-colors hover:text-bone disabled:opacity-50'
const saveButton =
  'rounded-xl border border-moss-400/50 bg-moss-500/30 px-4 py-2 text-sm font-medium text-bone transition-colors hover:bg-moss-500/40 disabled:cursor-not-allowed disabled:opacity-50'

type Mode = 'view' | 'set' | 'outcome'

type Props = {
  entryId: string
  entryDate: string
  todayISO: string
  value: ReadingFollowUp | null
  onChange: (next: ReadingFollowUp | null) => void
}

/**
 * "Waiting to hear back?" on a reading. The member says what and roughly
 * when; Today asks on that day, and what they say is kept with the reading.
 */
export function ReadingFollowUpPanel({ entryId, entryDate, todayISO, value, onChange }: Props) {
  const router = useRouter()
  const [mode, setMode] = useState<Mode>('view')
  const earliest = entryDate > todayISO ? entryDate : todayISO
  const [about, setAbout] = useState(value?.about ?? '')
  const [on, setOn] = useState(value?.on && !value.closedAt ? value.on : addDaysISO(earliest, 7))
  const [outcome, setOutcome] = useState(value?.outcome ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function run(body: FollowUpAction) {
    setSaving(true)
    setError(null)
    try {
      const next = await saveFollowUp(entryId, body)
      onChange(next)
      setMode('view')
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That could not be saved just now.')
    } finally {
      setSaving(false)
    }
  }

  const open = value && !value.closedAt && value.on ? { ...value, on: value.on } : null
  const closed = value?.closedAt ? value : null

  let content: React.ReactNode
  if (mode === 'set') {
    content = (
      <form
        className="mt-3 space-y-4"
        onSubmit={(event) => {
          event.preventDefault()
          void run({ action: 'set', about: about.trim() || null, on })
        }}
      >
        <div className="grid gap-4 md:grid-cols-[1fr_180px]">
          <label className="block">
            <span className={labelClass}>What are you waiting to hear?</span>
            <input
              value={about}
              onChange={(event) => setAbout(event.target.value)}
              placeholder="For example: whether I got the job"
              maxLength={FOLLOW_UP_ABOUT_MAX}
              className={fieldClass}
            />
          </label>
          <label className="block">
            <span className={labelClass}>Around when?</span>
            <input
              type="date"
              value={on}
              min={entryDate}
              max={addDaysISO(todayISO, FOLLOW_UP_MAX_DAYS)}
              onChange={(event) => setOn(event.target.value)}
              className={fieldClass}
              required
            />
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <button type="submit" disabled={saving || !on} className={saveButton}>
            {saving ? 'Saving…' : 'Remind me'}
          </button>
          <button type="button" onClick={() => setMode('view')} className={quietButton}>
            Cancel
          </button>
        </div>
      </form>
    )
  } else if (mode === 'outcome') {
    content = (
      <form
        className="mt-3 space-y-4"
        onSubmit={(event) => {
          event.preventDefault()
          void run({ action: 'close', outcome: outcome.trim() || null })
        }}
      >
        <label className="block">
          <span className={labelClass}>What happened?</span>
          <textarea
            value={outcome}
            onChange={(event) => setOutcome(event.target.value)}
            rows={4}
            maxLength={FOLLOW_UP_OUTCOME_MAX}
            placeholder="In your own words, as much or as little as you like."
            className={`resize-y leading-7 ${fieldClass}`}
          />
        </label>
        <div className="flex flex-wrap items-center gap-4">
          <button type="submit" disabled={saving || !outcome.trim()} className={saveButton}>
            {saving ? 'Saving…' : 'Keep it with the reading'}
          </button>
          <button type="button" onClick={() => setMode('view')} className={quietButton}>
            Cancel
          </button>
        </div>
      </form>
    )
  } else if (open) {
    content = (
      <>
        <p className="mt-3 text-[0.95rem] leading-7 text-bone">
          {open.about ? `Waiting to hear: ${open.about}` : 'Waiting to hear back.'}{' '}
          <span className="text-bone-muted">
            {open.on <= todayISO
              ? 'Today is the day you gave.'
              : `${BRAND.product} will ask on Today around ${followUpDateLabel(open.on)}.`}
          </span>
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-4">
          <button type="button" onClick={() => setMode('outcome')} className={saveButton}>
            I&rsquo;ve heard
          </button>
          <button type="button" onClick={() => setMode('set')} className={quietButton}>
            Change
          </button>
          <button type="button" disabled={saving} onClick={() => void run({ action: 'clear' })} className={quietButton}>
            Not waiting any more
          </button>
        </div>
      </>
    )
  } else if (closed) {
    content = closed.outcome ? (
      <>
        {closed.about ? <p className="mt-3 text-sm text-bone-muted">You were waiting to hear: {closed.about}</p> : null}
        <p className="mt-2 whitespace-pre-line text-[0.95rem] leading-7 text-bone">{closed.outcome}</p>
        <div className="mt-4">
          <button type="button" onClick={() => setMode('outcome')} className={quietButton}>
            Edit what happened
          </button>
        </div>
      </>
    ) : (
      <>
        <p className="mt-3 text-sm leading-7 text-bone-muted">You let this one go{closed.about ? `: ${closed.about}` : ''}.</p>
        <div className="mt-3 flex flex-wrap items-center gap-4">
          <button type="button" onClick={() => setMode('outcome')} className={quietButton}>
            Add what happened
          </button>
          <button type="button" onClick={() => setMode('set')} className={quietButton}>
            Wait on something again
          </button>
        </div>
      </>
    )
  } else {
    content = (
      <>
        <p className="mt-3 text-sm leading-7 text-bone-muted">
          If this reading was about something still to come, say what and roughly when. {BRAND.product} will ask you on
          Today how it went, and keep what you say with the reading.
        </p>
        <div className="mt-4">
          <button type="button" onClick={() => setMode('set')} className={saveButton}>
            Remind me to come back to it
          </button>
        </div>
      </>
    )
  }

  return (
    <section className="channel-panel px-6 py-5" aria-labelledby={`follow-up-${entryId}`}>
      <p id={`follow-up-${entryId}`} className="channel-kicker">
        {closed?.outcome ? 'What happened' : 'Waiting to hear back?'}
      </p>
      {content}
      {error ? (
        <p role="alert" className="mt-3 text-sm text-red-300">
          {error}
        </p>
      ) : null}
    </section>
  )
}
