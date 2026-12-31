'use client'

import { useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { longDate, upcomingMoments, type PracticeMoment, type PracticeNote, type PracticeRecap } from '@/lib/practice/model'
import { endClientSpaceAction, saveNoteAction, sendRecapAction } from '@/app/(practice)/forecasts/practice/actions'
import { field, primary, quiet } from './fields'

export function ClientSpace({
  spaceId,
  title,
  themes,
  status,
  practitionerName,
  moments,
  notes,
  recaps,
  today,
}: {
  spaceId: string
  title: string
  themes: string[]
  status: string
  practitionerName: string
  moments: PracticeMoment[]
  notes: PracticeNote[]
  recaps: PracticeRecap[]
  today: string
}) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const noteByMoment = useMemo(() => new Map(notes.map((n) => [n.moment_id, n])), [notes])
  const upcoming = upcomingMoments(moments, today)
  const open = status !== 'ended'
  const [chosen, setChosen] = useState<string[]>([])
  const [covering, setCovering] = useState('')
  const [preview, setPreview] = useState(false)

  return (
    <div className="grid gap-6">
      <header className="space-y-2">
        <p className="text-sm text-bone-muted">{practitionerName}</p>
        <h1 className="font-display text-3xl text-bone">{title}</h1>
        {themes.length ? <p className="text-sm text-bone-muted">{themes.join(' · ')}</p> : null}
        <a className={quiet} href={`/forecasts/practice/with/${spaceId}/calendar`}>Download dates</a>
        {!open ? <p className="text-sm leading-6 text-bone-muted">This space is closed. The dates stay visible, and your notes stay here for you to read. Nothing new can be added.</p> : null}
      </header>

      <section className="space-y-3">
        <h2 className="font-display text-xl text-bone">Upcoming moments</h2>
        {upcoming.length === 0 ? <p className="text-sm text-bone-muted">No upcoming dates are listed.</p> : null}
        {upcoming.map((moment) => (
          <MomentNote
            key={moment.id}
            spaceId={spaceId}
            moment={moment}
            note={noteByMoment.get(moment.id)?.body ?? ''}
            open={open}
            onSaved={() => router.refresh()}
          />
        ))}
      </section>

      {moments.filter((m) => m.occurs_on < today).length ? (
        <section className="space-y-3">
          <h2 className="font-display text-xl text-bone">Earlier moments</h2>
          {moments.filter((m) => m.occurs_on < today).map((moment) => (
            <MomentNote
              key={moment.id}
              spaceId={spaceId}
              moment={moment}
              note={noteByMoment.get(moment.id)?.body ?? ''}
              open={open}
              onSaved={() => router.refresh()}
            />
          ))}
        </section>
      ) : null}

      {open ? (
        <section className="channel-panel space-y-4 px-5 py-6">
          <h2 className="font-display text-xl text-bone">Recap for the next session</h2>
          <p className="text-sm leading-6 text-bone-muted">Choose exactly which notes to include. Your astrologer sees only what you send.</p>
          <ul className="grid gap-2">
            {notes.map((note) => {
              const moment = moments.find((m) => m.id === note.moment_id)
              return (
                <li key={note.id}>
                  <label className="flex gap-3 rounded-xl border border-border/70 px-4 py-3 text-sm">
                    <input
                      type="checkbox"
                      checked={chosen.includes(note.id)}
                      onChange={(e) => {
                        setPreview(false)
                        setChosen((cur) => e.target.checked ? [...cur, note.id] : cur.filter((id) => id !== note.id))
                      }}
                    />
                    <span>
                      <span className="block text-bone">{moment ? `${longDate(moment.occurs_on)} · ${moment.title}` : 'Note'}</span>
                      <span className="mt-1 block text-bone-muted">{note.body}</span>
                    </span>
                  </label>
                </li>
              )
            })}
          </ul>
          <textarea className={`${field} resize-y`} rows={3} value={covering} onChange={(e) => { setCovering(e.target.value); setPreview(false) }} placeholder="A covering note, if you want one" />
          {preview ? (
            <div className="rounded-xl border border-leather-400/40 px-4 py-3">
              <p className="text-sm text-bone-muted">Preview</p>
              {covering ? <p className="mt-2 text-sm text-bone">{covering}</p> : null}
              {notes.filter((n) => chosen.includes(n.id)).map((note) => (
                <p key={note.id} className="mt-2 text-sm leading-6 text-bone">{note.body}</p>
              ))}
            </div>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <button type="button" className={quiet} disabled={!chosen.length} onClick={() => setPreview(true)}>Preview recap</button>
            <button
              type="button"
              className={primary}
              disabled={pending || !preview || !chosen.length}
              onClick={() => {
                setError(null)
                start(async () => {
                  const result = await sendRecapAction({ spaceId, noteIds: chosen, coveringNote: covering })
                  if (result.error) setError(result.error)
                  else {
                    setChosen([])
                    setCovering('')
                    setPreview(false)
                    router.refresh()
                  }
                })
              }}
            >
              Send recap
            </button>
          </div>
        </section>
      ) : (
        <p className="text-sm text-bone-muted">This space is closed.</p>
      )}

      {recaps.length ? (
        <section className="space-y-3">
          <h2 className="font-display text-xl text-bone">Recaps you sent</h2>
          {recaps.map((recap) => (
            <article key={recap.id} className="rounded-xl border border-border/70 px-4 py-3">
              <p className="text-xs text-bone-muted">{new Date(recap.sent_at).toLocaleString()}</p>
              {recap.items.map((item) => (
                <p key={item.id} className="mt-2 text-sm text-bone">{item.note_body}</p>
              ))}
            </article>
          ))}
        </section>
      ) : null}

      {open ? (
        <button
          type="button"
          className={quiet}
          disabled={pending}
          onClick={() => {
            setError(null)
            start(async () => {
              const result = await endClientSpaceAction(spaceId)
              if (result.error) setError(result.error)
              else router.refresh()
            })
          }}
        >
          Close this space
        </button>
      ) : null}
      {error ? <p role="alert" className="text-sm text-red-300">{error}</p> : null}
    </div>
  )
}

function MomentNote({
  spaceId,
  moment,
  note,
  open,
  onSaved,
}: {
  spaceId: string
  moment: PracticeMoment
  note: string
  open: boolean
  onSaved: () => void
}) {
  const [pending, start] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [body, setBody] = useState(note)
  return (
    <article className="rounded-xl border border-border/70 px-4 py-3">
      <p className="text-xs text-bone-muted">{longDate(moment.occurs_on)}</p>
      <p className="mt-1 text-sm text-bone">{moment.title}</p>
      {moment.body ? <p className="mt-1 text-sm leading-6 text-bone-muted">{moment.body}</p> : null}
      {open ? (
        <form
          className="mt-3 grid gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            setError(null)
            start(async () => {
              const result = await saveNoteAction({ spaceId, momentId: moment.id, body })
              if (result.error) setError(result.error)
              else onSaved()
            })
          }}
        >
          <textarea className={`${field} resize-y`} rows={3} value={body} onChange={(e) => setBody(e.target.value)} placeholder="A private note. Your astrologer does not see this unless you send it in a recap." />
          {error ? <p role="alert" className="text-sm text-red-300">{error}</p> : null}
          <button type="submit" className={quiet} disabled={pending}>Save note</button>
        </form>
      ) : note ? <p className="mt-2 text-sm text-bone-muted">{note}</p> : null}
    </article>
  )
}
