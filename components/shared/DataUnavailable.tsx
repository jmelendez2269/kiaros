'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { SkyState, SKY_PRIMARY } from '@/components/shared/Sky'

/**
 * Shown when a gate query failed rather than returned nothing.
 *
 * The distinction matters: before this existed, an unreachable data API read as
 * "this user has no profile" and bounced signed-in users into onboarding.
 * A retry state keeps them where they are until the dependency recovers.
 */
export function DataUnavailable({
  title = 'We couldn’t reach your chart just now.',
  body = 'This one is on our side, not yours — nothing you’ve written has been lost. Give it a moment and try again.',
}: {
  title?: string
  body?: string
}) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [retried, setRetried] = useState(false)

  function retry() {
    setRetried(true)
    startTransition(() => router.refresh())
  }

  return (
    <SkyState
      kicker="The sky is quiet"
      title={title}
      mark={<span aria-hidden className="ob-quiet grid h-14 w-14 place-items-center rounded-full font-serif text-2xl text-leather-100">☾</span>}
      actions={
        <button type="button" onClick={retry} disabled={isPending} className={SKY_PRIMARY}>
          {isPending ? 'Trying again…' : 'Try again'}
        </button>
      }
    >
      {body}
      {retried && !isPending ? (
        <p className="mt-4 text-xs text-bone-muted">
          Still quiet. It should clear on its own — your data is intact either way.
        </p>
      ) : null}
    </SkyState>
  )
}
