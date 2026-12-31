'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { acceptInviteAction, declineInviteAction, rememberInviteAction } from '@/app/(app)/year/shared/actions'
import { FEATURE_ACCENT } from '@/components/almanac/feature-tones'
import { BRAND } from '@/lib/brand'
import { NEVER_SHARED, SHARE_DISCLOSURE, relationshipLabel, type Relationship } from '@/lib/shared-year/model'

const ACCENT = FEATURE_ACCENT.year
const primary = 'inline-flex min-h-11 items-center justify-center rounded-xl px-5 py-2.5 text-sm font-medium text-stone-950 disabled:opacity-50'
const quiet = 'inline-flex min-h-11 items-center rounded-xl border border-border/70 px-4 py-2 text-sm text-bone-muted hover:text-bone'

export function JoinInvite({
  token,
  relationship,
  inviterName,
  open,
  signedIn,
  profileReady,
  hasChart,
  onboardingComplete,
}: {
  token: string
  relationship: Relationship
  inviterName: string
  open: boolean
  signedIn: boolean
  profileReady: boolean
  hasChart: boolean
  onboardingComplete: boolean
}) {
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  const [pending, start] = useTransition()
  const returnTo = `/shared-year/join/${token}`

  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-10">
      <p className="text-xs font-semibold" style={{ color: ACCENT.hi }}>{BRAND.product}</p>
      <h1 className="font-display text-4xl text-bone">A shared year</h1>
      <p className="text-sm leading-6 text-bone-muted">
        {inviterName} invited you as a {relationshipLabel(relationship).toLowerCase()}. Nothing is shared until you accept.
      </p>

      <section className="rounded-2xl border border-border/70 px-5 py-5">
        <h2 className="font-display text-xl text-bone">What will be shared</h2>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-6 text-bone-muted">
          {SHARE_DISCLOSURE.map((line) => <li key={line}>{line}</li>)}
        </ul>
      </section>

      <section className="rounded-2xl border border-border/70 px-5 py-5">
        <h2 className="font-display text-xl text-bone">What stays private</h2>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-6 text-bone-muted">
          {NEVER_SHARED.map((line) => <li key={line}>{line}</li>)}
        </ul>
      </section>

      {!open ? (
        <p role="alert" className="text-sm text-red-200">This invite is no longer open.</p>
      ) : !signedIn ? (
        <div className="flex flex-wrap gap-3">
          <Link className={primary} style={{ background: ACCENT.base }} href={`/sign-up?redirect_url=${encodeURIComponent(returnTo)}`}>Create an account</Link>
          <Link className={quiet} href={`/sign-in?redirect_url=${encodeURIComponent(returnTo)}`}>Sign in</Link>
        </div>
      ) : !profileReady ? (
        <p role="status" className="text-sm leading-6 text-bone-muted">Your account is still being prepared. Refresh in a moment.</p>
      ) : !hasChart ? (
        <div className="space-y-3">
          <p className="text-sm leading-6 text-bone-muted">
            A calculated chart is needed so the year can be drawn from the sky. Add your birth details, then return to this invite. The link stays with you.
          </p>
          <button
            type="button"
            className={primary}
            style={{ background: ACCENT.base }}
            disabled={pending}
            onClick={() => {
              setError(null)
              start(async () => {
                const result = await rememberInviteAction(token).catch(() => ({ error: 'Something went wrong. Please try again.' }))
                if (result.error) setError(result.error)
                else router.push('/onboarding')
              })
            }}
          >
            Add birth details
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {!onboardingComplete ? (
            <p className="text-sm leading-6 text-bone-muted">
              You already have a chart, so you can join now. A plan is not required to accept. You can finish setup later.
            </p>
          ) : (
            <p className="text-sm leading-6 text-bone-muted">A plan is not required to accept this invite.</p>
          )}
          <button
            type="button"
            className={primary}
            style={{ background: ACCENT.base }}
            disabled={pending}
            onClick={() => {
              setError(null)
              start(async () => {
                const result = await acceptInviteAction(token).catch(() => ({ error: 'Something went wrong. Please try again.' }))
                if (result.error) setError(result.error)
                else if ('next' in result && result.next) router.push(result.next)
              })
            }}
          >
            {pending ? 'Joining…' : 'Accept and open the shared year'}
          </button>
        </div>
      )}
      {open && signedIn ? (
        <button
          type="button"
          className={quiet}
          disabled={pending}
          onClick={() => {
            setError(null)
            start(async () => {
              const result = await declineInviteAction().catch(() => ({ error: 'Something went wrong. Please try again.' }))
              if (result.error) setError(result.error)
              else if ('next' in result && result.next) router.push(result.next)
            })
          }}
        >
          Decline this invite
        </button>
      ) : null}
      {error ? <p role="alert" className="text-sm text-red-300">{error}</p> : null}
    </div>
  )
}
