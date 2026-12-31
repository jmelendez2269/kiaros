'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { longDate, type PracticeGuideEntry } from '@/lib/practice/model'
import { followGuideAction, saveReflectionAction, unfollowGuideAction } from '@/app/(practice)/forecasts/practice/actions'
import { field, primary, quiet } from './fields'

export function GuideFollow({
  code,
  guide,
  entries,
  following,
  reflections,
}: {
  code: string
  guide: { id: string; title: string; credit: string; original_url: string; plan_year: number; practitioner_name: string }
  entries: PracticeGuideEntry[]
  following: boolean
  reflections: Array<{ entry_id: string; body: string }>
}) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const byEntry = new Map(reflections.map((r) => [r.entry_id, r.body]))

  return (
    <div className="grid gap-6">
      <header className="space-y-2">
        <p className="text-sm text-bone-muted">{guide.practitioner_name}</p>
        <h1 className="font-display text-3xl text-bone">{guide.title}</h1>
        <p className="text-sm text-bone-muted">{guide.credit} · {guide.plan_year}</p>
        <a className="text-sm text-leather-200 underline" href={guide.original_url} rel="noreferrer" target="_blank">Original forecast</a>
        <div className="flex flex-wrap gap-2 pt-2">
          {following ? (
            <button
              type="button"
              className={quiet}
              disabled={pending}
              onClick={() => {
                setError(null)
                start(async () => {
                  const result = await unfollowGuideAction(guide.id, code)
                  if (result.error) setError(result.error)
                  else router.refresh()
                })
              }}
            >
              Unfollow
            </button>
          ) : (
            <button
              type="button"
              className={primary}
              disabled={pending}
              onClick={() => {
                setError(null)
                start(async () => {
                  const result = await followGuideAction(code)
                  if (result.error) setError(result.error)
                  else router.refresh()
                })
              }}
            >
              Follow this guide
            </button>
          )}
          <a className={quiet} href={`/forecasts/practice/g/${code}/calendar`}>Download dates</a>
        </div>
      </header>
      <ul className="grid gap-4">
        {entries.map((entry) => (
          <li key={entry.id} className="rounded-xl border border-border/70 px-4 py-3">
            <p className="text-xs text-bone-muted">{longDate(entry.occurs_on)}</p>
            <p className="mt-1 text-sm text-bone">{entry.title}</p>
            {entry.body ? <p className="mt-1 text-sm leading-6 text-bone-muted">{entry.body}</p> : null}
            {following ? (
              <ReflectionForm
                code={code}
                guideId={guide.id}
                entryId={entry.id}
                initial={byEntry.get(entry.id) ?? ''}
              />
            ) : null}
          </li>
        ))}
      </ul>
      {error ? <p role="alert" className="text-sm text-red-300">{error}</p> : null}
    </div>
  )
}

function ReflectionForm({
  code,
  guideId,
  entryId,
  initial,
}: {
  code: string
  guideId: string
  entryId: string
  initial: string
}) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [body, setBody] = useState(initial)
  return (
    <form
      className="mt-3 grid gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        setError(null)
        start(async () => {
          const result = await saveReflectionAction({ code, guideId, entryId, body })
          if (result.error) setError(result.error)
          else router.refresh()
        })
      }}
    >
      <textarea className={`${field} resize-y`} rows={3} value={body} onChange={(e) => setBody(e.target.value)} placeholder="A private reflection. The author never sees this." />
      {error ? <p role="alert" className="text-sm text-red-300">{error}</p> : null}
      <button type="submit" className={quiet} disabled={pending}>Save reflection</button>
    </form>
  )
}
