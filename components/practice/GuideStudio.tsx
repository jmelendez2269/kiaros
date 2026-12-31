'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { guidePath, longDate, type PracticeGuide, type PracticeGuideEntry } from '@/lib/practice/model'
import { addGuideEntryAction, publishGuideAction } from '@/app/(app)/forecasts/practice/actions'
import { field, primary, quiet } from './fields'

export function GuideStudio({
  guide,
  entries,
  origin,
  canWrite,
}: {
  guide: PracticeGuide
  entries: PracticeGuideEntry[]
  origin: string
  canWrite: boolean
}) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [occursOn, setOccursOn] = useState('')
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')

  return (
    <div className="grid gap-6">
      <section className="channel-panel space-y-3 px-5 py-6">
        <p className="text-sm text-bone-muted">{guide.credit}</p>
        <a className="text-sm text-leather-200 underline" href={guide.original_url} rel="noreferrer" target="_blank">Original forecast</a>
        {guide.taken_down_at ? (
          <p className="text-sm text-bone-muted">This guide was taken down and cannot be published again.</p>
        ) : guide.published_at ? (
          <p className="break-all text-sm text-bone">{origin}{guidePath(guide.share_code)}</p>
        ) : (
          <p className="text-sm text-bone-muted">Draft. Publish when the dated entries are ready. Credit uses the approved practice name.</p>
        )}
        <a className={quiet} href={`/forecasts/practice/guides/${guide.id}/calendar`}>Download dates</a>
      </section>
      <section className="channel-panel space-y-4 px-5 py-6">
        <h2 className="font-display text-[1.35rem] text-bone">Dated entries</h2>
        <ul className="grid gap-3">
          {entries.map((entry) => (
            <li key={entry.id} className="rounded-xl border border-border/70 px-4 py-3">
              <p className="text-xs text-bone-muted">{longDate(entry.occurs_on)}</p>
              <p className="mt-1 text-sm text-bone">{entry.title}</p>
              {entry.body ? <p className="mt-1 text-sm leading-6 text-bone-muted">{entry.body}</p> : null}
            </li>
          ))}
        </ul>
        <form
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            setError(null)
            start(async () => {
              const result = await addGuideEntryAction({ guideId: guide.id, occursOn, title, body })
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
          <input className={field} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Entry title" disabled={!canWrite} />
          <textarea className={`${field} resize-y`} rows={3} value={body} onChange={(e) => setBody(e.target.value)} disabled={!canWrite} />
          <button type="submit" className={primary} disabled={pending || !canWrite}>Add entry</button>
        </form>
        {!guide.published_at && !guide.taken_down_at ? (
          <button
            type="button"
            className={quiet}
            disabled={pending || !canWrite}
            onClick={() => {
              setError(null)
              start(async () => {
                const result = await publishGuideAction(guide.id)
                if (result.error) setError(result.error)
                else router.refresh()
              })
            }}
          >
            Publish guide
          </button>
        ) : null}
        {error ? <p role="alert" className="text-sm text-red-300">{error}</p> : null}
      </section>
    </div>
  )
}
