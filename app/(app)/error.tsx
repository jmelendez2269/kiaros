'use client'

import Link from 'next/link'
import { useEffect } from 'react'
import { SkyState, SKY_PRIMARY, SKY_SECONDARY } from '@/components/shared/Sky'

/** When a page in the app fails: a calm note and a way to try again, inside the app's own shell. */
export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error('[app] page error', error)
  }, [error])

  return (
    <SkyState
      kicker="A small cloud"
      title="This page didn’t open"
      actions={
        <>
          <button type="button" onClick={reset} className={SKY_PRIMARY}>Try again</button>
          <Link href="/today" className={SKY_SECONDARY}>Back to Today</Link>
        </>
      }
    >
      Something on our side got in the way. Your entries and plans are safe. Trying again usually clears it.
      {error.digest ? <span className="mt-3 block text-xs text-bone-muted/60">Reference {error.digest}</span> : null}
    </SkyState>
  )
}
