'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { acceptInviteAction } from '@/app/(practice)/forecasts/practice/actions'
import { primary } from './fields'

export function InviteAccept({
  token,
  title,
  practitionerName,
  blocked,
}: {
  token: string
  title: string
  practitionerName: string
  blocked: string | null
}) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [error, setError] = useState<string | null>(null)

  return (
    <div className="channel-panel space-y-4 px-5 py-6">
      <p className="text-sm text-bone-muted">{practitionerName}</p>
      <h1 className="font-display text-3xl text-bone">{title}</h1>
      <p className="text-sm leading-6 text-bone-muted">
        Join this follow-along space to see the dates from your session and keep private notes. You choose what to send back.
      </p>
      {blocked ? <p role="alert" className="text-sm text-red-300">{blocked}</p> : null}
      {error ? <p role="alert" className="text-sm text-red-300">{error}</p> : null}
      {!blocked ? (
        <button
          type="button"
          className={primary}
          disabled={pending}
          onClick={() => {
            setError(null)
            start(async () => {
              const result = await acceptInviteAction(token)
              if (result.error) setError(result.error)
              else if (result.spaceId) router.push(`/forecasts/practice/with/${result.spaceId}`)
            })
          }}
        >
          {pending ? 'Joining…' : 'Join this space'}
        </button>
      ) : null}
    </div>
  )
}
