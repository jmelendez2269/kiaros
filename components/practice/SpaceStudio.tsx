'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { invitePath, longDate, type PracticeInvite, type PracticeMoment, type PracticeRecap, type PracticeSpace } from '@/lib/practice/model'
import { addMomentAction, createInviteAction, endSpaceAction } from '@/app/(app)/forecasts/practice/actions'
import { field, primary, quiet } from './fields'

export function SpaceStudio({
  space,
  moments,
  invites,
  recaps,
  origin,
  canWrite,
}: {
  space: PracticeSpace
  moments: PracticeMoment[]
  invites: PracticeInvite[]
  recaps: PracticeRecap[]
  origin: string
  canWrite: boolean
}) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [inviteUrl, setInviteUrl] = useState<string | null>(null)
  const [occursOn, setOccursOn] = useState('')
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const open = space.status !== 'ended'

  return (
    <div className="grid gap-6">
      <section className="channel-panel space-y-3 px-5 py-6">
        <p className="text-sm text-bone-muted">{open ? (space.client_user_id ? 'Your client has joined.' : 'Waiting for your client to join.') : 'This space is closed. The dates stay visible. No new moments or invites can be added.'}</p>
        {space.themes.length ? (
          <ul className="flex flex-wrap gap-2">
            {space.themes.map((theme) => (
              <li key={theme} className="rounded-full border border-border/70 px-3 py-1 text-xs text-bone">{theme}</li>
            ))}
          </ul>
        ) : null}
        <a className={quiet} href={`/forecasts/practice/spaces/${space.id}/calendar`}>Download dates</a>
      </section>

      <section className="channel-panel space-y-4 px-5 py-6">
        <h2 className="font-display text-[1.35rem] text-bone">Key moments</h2>
        <ul className="grid gap-3">
          {moments.map((moment) => (
            <li key={moment.id} className="rounded-xl border border-border/70 px-4 py-3">
              <p className="text-xs text-bone-muted">{longDate(moment.occurs_on)}</p>
              <p className="mt-1 text-sm text-bone">{moment.title}</p>
              {moment.body ? <p className="mt-1 text-sm leading-6 text-bone-muted">{moment.body}</p> : null}
            </li>
          ))}
        </ul>
        {open ? (
          <form
            className="grid gap-3"
            onSubmit={(e) => {
              e.preventDefault()
              setError(null)
              start(async () => {
                const result = await addMomentAction({ spaceId: space.id, occursOn, title, body })
                if (result.error) setError(result.error)
                else {
                  setTitle('')
                  setBody('')
                  router.refresh()
                }
              })
            }}
          >
            <input className={field} type="date" value={occursOn} onChange={(e) => setOccursOn(e.target.value)} disabled={!canWrite} />
            <input className={field} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="What you named" disabled={!canWrite} />
            <textarea className={`${field} resize-y`} rows={3} value={body} onChange={(e) => setBody(e.target.value)} placeholder="In your words" disabled={!canWrite} />
            <button type="submit" className={primary} disabled={pending || !canWrite}>Add moment</button>
          </form>
        ) : null}
      </section>

      {open && !space.client_user_id ? (
        <section className="channel-panel space-y-3 px-5 py-6">
          <h2 className="font-display text-[1.35rem] text-bone">Invite</h2>
          <p className="text-sm leading-6 text-bone-muted">The link works once and then expires. Share it only with this client.</p>
          {invites[0] ? <p className="text-sm text-bone-muted">Last invite {invites[0].used_at ? 'was used' : `expires ${new Date(invites[0].expires_at).toLocaleString()}`}.</p> : null}
          <button
            type="button"
            className={primary}
            disabled={pending || !canWrite}
            onClick={() => {
              setError(null)
              start(async () => {
                const result = await createInviteAction(space.id)
                if (result.error) setError(result.error)
                else if (result.token) {
                  setInviteUrl(`${origin}${invitePath(result.token)}`)
                  router.refresh()
                }
              })
            }}
          >
            Create invite link
          </button>
          {inviteUrl ? <p className="break-all text-sm text-bone">{inviteUrl}</p> : null}
        </section>
      ) : null}

      <section className="channel-panel space-y-4 px-5 py-6">
        <h2 className="font-display text-[1.35rem] text-bone">Recaps your client sent</h2>
        <p className="text-sm leading-6 text-bone-muted">Private notes stay with your client. You see only what they chose to send.</p>
        {recaps.length === 0 ? <p className="text-sm text-bone-muted">No recap has been sent yet.</p> : null}
        {recaps.map((recap) => (
          <article key={recap.id} className="rounded-xl border border-border/70 px-4 py-3">
            <p className="text-xs text-bone-muted">{new Date(recap.sent_at).toLocaleString()}</p>
            {recap.covering_note ? <p className="mt-2 text-sm leading-6 text-bone">{recap.covering_note}</p> : null}
            <ul className="mt-3 grid gap-2">
              {recap.items.map((item) => (
                <li key={item.id}>
                  <p className="text-xs text-bone-muted">{longDate(item.occurs_on)} · {item.moment_title}</p>
                  <p className="text-sm leading-6 text-bone">{item.note_body}</p>
                </li>
              ))}
            </ul>
          </article>
        ))}
      </section>

      {open ? (
        <button
          type="button"
          className={quiet}
          disabled={pending}
          onClick={() => {
            setError(null)
            start(async () => {
              const result = await endSpaceAction(space.id)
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
