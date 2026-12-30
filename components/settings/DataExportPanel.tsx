'use client'

import { useState } from 'react'
import { BRAND } from '@/lib/brand'

export function DataExportPanel() {
  const [status, setStatus] = useState<'idle' | 'working' | 'done' | 'error'>('idle')
  const [hasPhotos, setHasPhotos] = useState(false)

  async function download() {
    setStatus('working')
    try {
      const res = await fetch('/api/settings/export', { method: 'POST' })
      if (!res.ok) throw new Error()
      const blob = await res.blob()
      // Only a finished document is saved.
      const doc = JSON.parse(await blob.text()) as { complete?: boolean; data?: { journal_photos?: unknown[] } }
      if (doc.complete !== true) throw new Error()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `kairos-export-${new Date().toLocaleDateString('en-CA')}.json`
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 10_000)
      setHasPhotos(Boolean(doc.data?.journal_photos?.length))
      setStatus('done')
    } catch {
      setStatus('error')
    }
  }

  return (
    <section id="export" className="channel-card space-y-4 p-5">
      <div>
        <h2 className="font-serif text-[1.25rem] text-bone">Download your data</h2>
        <p className="mt-2 text-sm leading-6 text-bone-muted">
          One file with your profile and chart, journal, check-ins, goals, plans, saved {BRAND.oracle} conversations,
          reviews, forecasts and studies. It is saved as JSON, an open format other apps can read.
        </p>
      </div>
      <button
        type="button"
        onClick={download}
        disabled={status === 'working'}
        className="min-h-10 rounded-xl bg-leather-300 px-4 py-2 text-sm font-medium text-stone-950 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {status === 'working' ? 'Gathering your data…' : 'Download my data'}
      </button>
      <div aria-live="polite" className="text-sm leading-6 text-bone-muted empty:hidden">
        {status === 'done'
          ? `Your file is ready. It holds private writing, so keep it somewhere safe.${hasPhotos ? ' Links to your journal photos inside it work for seven days.' : ''}`
          : null}
      </div>
      {status === 'error' ? (
        <p role="alert" className="text-sm text-bone-muted">Your export couldn’t be finished. Please try again in a moment.</p>
      ) : null}
    </section>
  )
}
