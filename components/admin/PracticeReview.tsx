'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { decidePracticeAction, resolveOptOutAction, takeDownGuideAction } from '@/app/(admin)/admin/practice/actions'

export function PracticeDecision({ id }: { id: string }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const act = (decision: 'approved' | 'declined' | 'suspended') => {
    setError(null)
    start(async () => {
      const result = await decidePracticeAction(id, decision)
      if (result.error) setError(result.error)
      else router.refresh()
    })
  }
  return (
    <div className="mt-3 flex flex-wrap gap-2">
      <button type="button" className="rounded-md border border-border px-3 py-1.5 text-sm" disabled={pending} onClick={() => act('approved')}>Approve</button>
      <button type="button" className="rounded-md border border-border px-3 py-1.5 text-sm" disabled={pending} onClick={() => act('declined')}>Decline</button>
      <button type="button" className="rounded-md border border-border px-3 py-1.5 text-sm" disabled={pending} onClick={() => act('suspended')}>Suspend</button>
      {error ? <p role="alert" className="w-full text-sm text-red-300">{error}</p> : null}
    </div>
  )
}

export function OptOutActions({
  optOutId,
  guides,
  practices,
}: {
  optOutId: string
  guides: Array<{ id: string; title: string }>
  practices: Array<{ id: string; name: string }>
}) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [guideId, setGuideId] = useState(guides[0]?.id ?? '')
  const [practiceId, setPracticeId] = useState(practices[0]?.id ?? '')
  return (
    <div className="mt-3 grid gap-2">
      {guides.length ? (
        <div className="flex flex-wrap items-center gap-2">
          <select className="rounded-md border border-border bg-background px-2 py-1.5 text-sm" value={guideId} onChange={(e) => setGuideId(e.target.value)}>
            {guides.map((guide) => <option key={guide.id} value={guide.id}>{guide.title}</option>)}
          </select>
          <button type="button" className="rounded-md border border-border px-3 py-1.5 text-sm" disabled={pending || !guideId} onClick={() => {
            setError(null)
            start(async () => {
              const result = await takeDownGuideAction(guideId)
              if (result.error) setError(result.error)
              else router.refresh()
            })
          }}>Take down guide</button>
        </div>
      ) : null}
      {practices.length ? (
        <div className="flex flex-wrap items-center gap-2">
          <select className="rounded-md border border-border bg-background px-2 py-1.5 text-sm" value={practiceId} onChange={(e) => setPracticeId(e.target.value)}>
            {practices.map((practice) => <option key={practice.id} value={practice.id}>{practice.name}</option>)}
          </select>
          <button type="button" className="rounded-md border border-border px-3 py-1.5 text-sm" disabled={pending || !practiceId} onClick={() => {
            setError(null)
            start(async () => {
              const result = await decidePracticeAction(practiceId, 'suspended')
              if (result.error) setError(result.error)
              else router.refresh()
            })
          }}>Suspend practice</button>
        </div>
      ) : null}
      <button type="button" className="w-fit rounded-md border border-border px-3 py-1.5 text-sm" disabled={pending} onClick={() => {
        setError(null)
        start(async () => {
          const result = await resolveOptOutAction(optOutId)
          if (result.error) setError(result.error)
          else router.refresh()
        })
      }}>Mark resolved</button>
      {error ? <p role="alert" className="text-sm text-red-300">{error}</p> : null}
    </div>
  )
}
