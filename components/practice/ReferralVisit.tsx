'use client'

import { useEffect, useState } from 'react'
import { recordCodeReferralAction } from '@/app/(practice)/forecasts/practice/actions'

export function ReferralVisit({
  code,
  name,
  bio,
  websiteUrl,
}: {
  code: string
  name: string
  bio: string
  websiteUrl: string | null
}) {
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    void recordCodeReferralAction(code).then((result) => {
      if (result.error) setError(result.error)
    })
  }, [code])

  return (
    <div className="channel-panel space-y-3 px-5 py-6">
      <h1 className="font-display text-3xl text-bone">{name}</h1>
      {bio ? <p className="text-sm leading-6 text-bone-muted">{bio}</p> : null}
      {websiteUrl ? <a className="text-sm text-leather-200 underline" href={websiteUrl} rel="noreferrer" target="_blank">Visit their work</a> : null}
      <p className="text-sm leading-6 text-bone-muted">This visit is recorded so the practice can see who arrived through their link.</p>
      {error ? <p role="alert" className="text-sm text-red-300">{error}</p> : null}
    </div>
  )
}
