'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createInviteAction, revokeInviteAction } from '@/app/(app)/year/shared/actions'
import { Frame } from '@/components/almanac'
import { FEATURE_ACCENT } from '@/components/almanac/feature-tones'
import {
  RELATIONSHIPS,
  RELATIONSHIP_LABEL,
  invitePath,
  longDate,
  relationshipLabel,
  type OpenInviteView,
  type Relationship,
} from '@/lib/shared-year/model'

const ACCENT = FEATURE_ACCENT.year
const field = 'w-full rounded-xl border border-border/80 bg-stone-950/80 px-4 py-3 text-sm text-bone'
const primary = 'inline-flex min-h-11 items-center justify-center rounded-xl px-5 py-2.5 text-sm font-medium text-stone-950 disabled:opacity-50'
const quiet = 'inline-flex min-h-11 items-center rounded-xl border border-border/70 px-4 py-2 text-sm text-bone-muted hover:text-bone disabled:opacity-50'

export function SharedYearHome({
  spaces,
  invites,
  canInvite,
  hasChart,
  origin,
}: {
  spaces: Array<{ id: string; relationship: Relationship; planYear: number; otherName: string }>
  invites: OpenInviteView[]
  canInvite: boolean
  hasChart: boolean
  origin: string
}) {
  const router = useRouter()
  const [relationship, setRelationship] = useState<Relationship>('partner')
  const [token, setToken] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pending, start] = useTransition()
  const link = token ? `${origin}${invitePath(token)}` : null

  return (
    <div className="space-y-6">
      {spaces.length > 0 ? (
        <section className="space-y-3">
          <h2 className="font-display text-[1.3rem] text-bone">Open shared years</h2>
          <ul className="grid gap-3 md:grid-cols-2">
            {spaces.map((space) => (
              <li key={space.id}>
                <Link href={`/year/shared?space=${space.id}`} className="block">
                  <Frame feature="year" padding={20}>
                    <p className="text-xs font-semibold" style={{ color: ACCENT.hi }}>{relationshipLabel(space.relationship)} · {space.planYear}</p>
                    <p className="mt-2 font-display text-xl text-bone">With {space.otherName}</p>
                    <p className="mt-2 text-sm text-bone-muted">Open the overlay, connections and windows.</p>
                  </Frame>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <p className="text-sm leading-6 text-bone-muted">No shared year is open yet. An invite can bring in someone new.</p>
      )}

      <Frame feature="year" padding={20}>
        <h2 className="font-display text-[1.3rem] text-bone">Invite someone</h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-bone-muted">
          The link works once and expires in 14 days. Before they accept, they see exactly what will be shared.
        </p>
        {!hasChart ? (
          <p role="alert" className="mt-4 text-sm text-red-200">A calculated chart is needed before you can invite someone.</p>
        ) : !canInvite ? (
          <p className="mt-4 text-sm text-bone-muted">Inviting someone comes with an active plan. You can still join a shared year if someone invites you and you have a chart.</p>
        ) : (
          <form
            className="mt-4 space-y-4"
            onSubmit={(event) => {
              event.preventDefault()
              setError(null)
              start(async () => {
                const result = await createInviteAction(relationship).catch(() => ({ error: 'Something went wrong. Please try again.' }))
                if (result.error) setError(result.error)
                else {
                  setToken('token' in result ? result.token ?? null : null)
                  router.refresh()
                }
              })
            }}
          >
            <fieldset>
              <legend className="mb-2 text-sm text-bone-muted">Who is this for</legend>
              <div className="flex flex-wrap gap-2">
                {RELATIONSHIPS.map((value) => (
                  <label key={value} className={`inline-flex min-h-11 cursor-pointer items-center rounded-full border px-4 text-sm ${relationship === value ? 'border-leather-400/60 text-bone' : 'border-border/70 text-bone-muted'}`}>
                    <input type="radio" className="sr-only" name="relationship" checked={relationship === value} onChange={() => setRelationship(value)} />
                    {RELATIONSHIP_LABEL[value]}
                  </label>
                ))}
              </div>
            </fieldset>
            <button type="submit" className={primary} style={{ background: ACCENT.base }} disabled={pending}>
              {pending ? 'Making a link…' : 'Make a single-use link'}
            </button>
          </form>
        )}
        {link ? (
          <label className="mt-4 block space-y-2">
            <span className="text-sm text-bone-muted">Copy this link now. It is not stored in readable form.</span>
            <input className={field} readOnly value={link} onFocus={(event) => event.currentTarget.select()} />
          </label>
        ) : null}
        {error ? <p role="alert" className="mt-3 text-sm text-red-300">{error}</p> : null}
      </Frame>

      {invites.length > 0 ? (
        <section className="space-y-3">
          <h2 className="font-display text-[1.3rem] text-bone">Open invites</h2>
          <ul className="space-y-2">
            {invites.map((invite) => (
              <li key={invite.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/70 px-4 py-3">
                <p className="text-sm text-bone">{relationshipLabel(invite.relationship)} · expires {longDate(invite.expiresAt.slice(0, 10))}</p>
                <button
                  type="button"
                  className={quiet}
                  disabled={pending}
                  onClick={() => {
                    setError(null)
                    start(async () => {
                      const result = await revokeInviteAction(invite.id).catch(() => ({ error: 'Something went wrong. Please try again.' }))
                      if (result.error) setError(result.error)
                      else router.refresh()
                    })
                  }}
                >
                  Revoke
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  )
}
