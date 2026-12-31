'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import {
  findWindowsAction,
  leaveSpaceAction,
  saveIntentionAction,
  shareJournalAction,
  withdrawNoteAction,
} from '@/app/(app)/year/shared/actions'
import { Frame } from '@/components/almanac'
import { FEATURE_ACCENT } from '@/components/almanac/feature-tones'
import {
  MAX_INTENTION,
  PURPOSES,
  PURPOSE_LABEL,
  longDate,
  relationshipLabel,
  shortRange,
  type JournalPick,
  type Purpose,
  type SharedSpaceView,
  type SharedWindow,
} from '@/lib/shared-year/model'

const ACCENT = FEATURE_ACCENT.year
const field = 'w-full rounded-xl border border-border/80 bg-stone-950/80 px-4 py-3 text-sm text-bone'
const primary = 'inline-flex min-h-11 items-center justify-center rounded-xl px-5 py-2.5 text-sm font-medium text-stone-950 disabled:opacity-50'
const quiet = 'inline-flex min-h-11 items-center rounded-xl border border-border/70 px-4 py-2 text-sm text-bone-muted hover:text-bone disabled:opacity-50'

export function SharedYearSpace({
  space,
  journal,
  homeHref,
}: {
  space: SharedSpaceView
  journal: JournalPick[]
  homeHref: string
}) {
  const router = useRouter()
  const [purpose, setPurpose] = useState<Purpose>('talk')
  const [from, setFrom] = useState(`${space.planYear}-01-01`)
  const [to, setTo] = useState(`${space.planYear}-03-31`)
  const [windows, setWindows] = useState<SharedWindow[] | null>(null)
  const [intention, setIntention] = useState('')
  const [entryId, setEntryId] = useState(journal[0]?.id ?? '')
  const [error, setError] = useState<string | null>(null)
  const [pending, start] = useTransition()
  const [confirmLeave, setConfirmLeave] = useState(false)

  const run = (fn: () => Promise<{ error?: string; next?: string; windows?: unknown }>, after?: (result: { windows?: unknown; next?: string }) => void) => {
    setError(null)
    start(async () => {
      const result = await fn().catch(() => ({ error: 'Something went wrong. Please try again.' }))
      if (result.error) setError(result.error)
      else {
        after?.(result as { windows?: unknown; next?: string })
        if ('next' in result && result.next) router.push(result.next)
        else router.refresh()
      }
    })
  }

  return (
    <div className="space-y-6">
      <p className="text-sm text-bone-muted">
        {relationshipLabel(space.relationship)} · {space.planYear} · with {space.otherName}
      </p>

      <section className="grid gap-4 lg:grid-cols-2">
        {space.people.map((person) => (
          <Frame key={person.name + String(person.mine)} feature="year" padding={20}>
            <h2 className="font-display text-xl text-bone">{person.mine ? 'Your year' : `${person.name}'s year`}</h2>
            <p className="mt-1 text-xs text-bone-muted">Major calculated transits. Software records these. No chart is shown.</p>
            {person.transits.length === 0 ? (
              <p className="mt-4 text-sm text-bone-muted">No major slow transit to the Sun, Moon, rising or midheaven falls in this year.</p>
            ) : (
              <ul className="mt-4 space-y-3">
                {person.transits.map((transit) => (
                  <li key={transit.title + transit.from} className="border-t border-border/50 pt-3">
                    <p className="text-sm text-bone">{transit.title}</p>
                    <p className="mt-1 text-xs text-bone-muted">{transit.detail}</p>
                    <p className="mt-1 text-xs" style={{ color: ACCENT.hi }}>{shortRange(transit.from, transit.to)}</p>
                  </li>
                ))}
              </ul>
            )}
          </Frame>
        ))}
      </section>

      <Frame feature="year" padding={20}>
        <h2 className="font-display text-xl text-bone">Connections between the charts</h2>
        <p className="mt-2 text-sm leading-6 text-bone-muted">{space.connectionNote}</p>
        {space.connections.length === 0 ? (
          <p className="mt-3 text-sm text-bone-muted">No notable connections are listed for this pair.</p>
        ) : (
          <ul className="mt-4 space-y-4">
            {space.connections.map((connection) => (
              <li key={connection.line}>
                <p className="text-xs font-semibold" style={{ color: ACCENT.hi }}>{connection.title}</p>
                <p className="mt-1 text-sm text-bone">{connection.line}</p>
                <p className="mt-1 text-sm leading-6 text-bone-muted">{connection.reading}</p>
              </li>
            ))}
          </ul>
        )}
      </Frame>

      <Frame feature="year" padding={20}>
        <h2 className="font-display text-xl text-bone">Windows that suit both</h2>
        <p className="mt-2 text-sm leading-6 text-bone-muted">
          Choose a purpose and a range. Each window lists a plain reason for each person, from the calculated sky.
        </p>
        <form
          className="mt-4 grid gap-3 sm:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault()
            run(() => findWindowsAction({ spaceId: space.id, purpose, from, to }), (result) => {
              setWindows((result.windows as SharedWindow[]) ?? [])
            })
          }}
        >
          <label className="space-y-2 sm:col-span-2">
            <span className="text-sm text-bone-muted">Purpose</span>
            <select className={field} value={purpose} onChange={(event) => setPurpose(event.target.value as Purpose)}>
              {PURPOSES.map((value) => <option key={value} value={value}>{PURPOSE_LABEL[value]}</option>)}
            </select>
          </label>
          <label className="space-y-2">
            <span className="text-sm text-bone-muted">From</span>
            <input className={field} type="date" value={from} onChange={(event) => setFrom(event.target.value)} />
          </label>
          <label className="space-y-2">
            <span className="text-sm text-bone-muted">To</span>
            <input className={field} type="date" value={to} onChange={(event) => setTo(event.target.value)} />
          </label>
          <button type="submit" className={`${primary} sm:col-span-2`} style={{ background: ACCENT.base }} disabled={pending}>
            {pending ? 'Looking…' : 'Find windows'}
          </button>
        </form>
        {windows ? (
          windows.length === 0 ? (
            <p className="mt-4 text-sm text-bone-muted">No stretch of two or more days in that range suited both charts for this purpose.</p>
          ) : (
            <ul className="mt-4 space-y-3">
              {windows.map((window) => (
                <li key={window.from + window.to} className="rounded-xl border border-border/60 px-4 py-3">
                  <p className="text-sm text-bone">{shortRange(window.from, window.to)} · {window.days} days</p>
                  {window.people.map((person) => (
                    <div key={person.name} className="mt-2">
                      <p className="text-xs font-semibold" style={{ color: ACCENT.hi }}>{person.name}</p>
                      {person.reasons.map((reason) => <p key={reason} className="text-sm text-bone-muted">{reason}</p>)}
                    </div>
                  ))}
                </li>
              ))}
            </ul>
          )
        ) : null}
      </Frame>

      <Frame feature="year" padding={20}>
        <h2 className="font-display text-xl text-bone">Shared intentions</h2>
        <p className="mt-2 text-sm text-bone-muted">Optional. Only what either of you writes here is visible in this space.</p>
        <ul className="mt-4 space-y-2">
          {space.intentions.map((item) => (
            <li key={item.id} className="text-sm text-bone">{item.mine ? 'You' : space.otherName}: {item.body}</li>
          ))}
        </ul>
        <form
          className="mt-4 space-y-3"
          onSubmit={(event) => {
            event.preventDefault()
            run(() => saveIntentionAction(space.id, intention), () => setIntention(''))
          }}
        >
          <textarea className={field} rows={3} maxLength={MAX_INTENTION} value={intention} onChange={(event) => setIntention(event.target.value)} placeholder="A few words for this shared year" />
          <button type="submit" className={primary} style={{ background: ACCENT.base }} disabled={pending || !intention.trim()}>Add intention</button>
        </form>
      </Frame>

      <Frame feature="year" padding={20}>
        <h2 className="font-display text-xl text-bone">Journal snapshots</h2>
        <p className="mt-2 text-sm leading-6 text-bone-muted">
          An entry stays private unless you choose it. The space keeps a snapshot. You can withdraw it later.
        </p>
        <ul className="mt-4 space-y-3">
          {space.notes.map((note) => (
            <li key={note.id} className="rounded-xl border border-border/60 px-4 py-3">
              <p className="text-xs text-bone-muted">{note.mine ? 'You' : space.otherName} · {longDate(note.entryDate)}</p>
              {note.title ? <p className="mt-1 text-sm text-bone">{note.title}</p> : null}
              <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-bone-muted">{note.body}</p>
              {note.mine ? (
                <button type="button" className={`${quiet} mt-3`} disabled={pending} onClick={() => run(() => withdrawNoteAction(note.id))}>Withdraw</button>
              ) : null}
            </li>
          ))}
        </ul>
        {journal.length > 0 ? (
          <form
            className="mt-4 space-y-3"
            onSubmit={(event) => {
              event.preventDefault()
              if (!entryId) return
              run(() => shareJournalAction(space.id, entryId))
            }}
          >
            <label className="block space-y-2">
              <span className="text-sm text-bone-muted">Share one of your entries</span>
              <select className={field} value={entryId} onChange={(event) => setEntryId(event.target.value)}>
                {journal.map((entry) => (
                  <option key={entry.id} value={entry.id}>{longDate(entry.entryDate)}{entry.title ? ` · ${entry.title}` : ''}</option>
                ))}
              </select>
            </label>
            <button type="submit" className={primary} style={{ background: ACCENT.base }} disabled={pending || !entryId}>Share this snapshot</button>
          </form>
        ) : (
          <p className="mt-3 text-sm text-bone-muted">You have no journal entries to choose from yet.</p>
        )}
      </Frame>

      <div className="flex flex-wrap items-center gap-3">
        <a href={homeHref} className={quiet}>Back to shared years</a>
        {confirmLeave ? (
          <>
            <span className="text-sm text-bone">Leave this shared year? Access ends at once for both of you. Shared intentions and journal snapshots are deleted.</span>
            <button type="button" className={quiet} disabled={pending} onClick={() => run(() => leaveSpaceAction(space.id))}>Leave</button>
            <button type="button" className={quiet} onClick={() => setConfirmLeave(false)}>Stay</button>
          </>
        ) : (
          <button type="button" className={quiet} onClick={() => setConfirmLeave(true)}>Leave this shared year</button>
        )}
      </div>
      {error ? <p role="alert" className="text-sm text-red-300">{error}</p> : null}
    </div>
  )
}
