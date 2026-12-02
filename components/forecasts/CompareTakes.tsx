'use client'

import { useState } from 'react'

/**
 * Where the astrologers agree and differ on one sky event. Shows the stored
 * note when it is current; otherwise offers to write one (a model call, so
 * only on request).
 */
export function CompareTakes({
  planYear,
  cycleId,
  initialSummary,
  stale,
}: {
  planYear: number
  cycleId: string
  initialSummary: string | null
  /** A note exists but was written before a take changed. */
  stale: boolean
}) {
  const [summary, setSummary] = useState(stale ? null : initialSummary)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function compare() {
    setBusy(true)
    setError(null)
    try {
      const res = await fetch('/api/forecasts/compare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ planYear, cycleId }),
      })
      const body = (await res.json().catch(() => null)) as { success?: boolean; data?: { summary: string }; error?: string } | null
      if (!res.ok || !body?.success || !body.data) setError(body?.error ?? 'Something went wrong. Please try again.')
      else setSummary(body.data.summary)
    } catch {
      setError("We couldn't reach Kiaros. Check your connection and try again.")
    } finally {
      setBusy(false)
    }
  }

  if (summary) {
    return (
      <div className="rounded-2xl bg-stone-950/60 p-4">
        <p className="text-[0.78rem] font-semibold text-leather-300">Where they meet</p>
        <p className="mt-1 text-sm leading-6 text-bone">{summary}</p>
      </div>
    )
  }

  return (
    <div className="grid gap-2">
      <button
        type="button"
        onClick={compare}
        disabled={busy}
        className="justify-self-start rounded-2xl border border-leather-400/50 bg-leather-500/35 px-5 py-3 text-sm font-semibold text-bone disabled:opacity-50"
      >
        {busy ? 'Comparing…' : stale ? 'Compare their takes again' : 'Compare their takes'}
      </button>
      {error ? (
        <p role="alert" className="rounded-2xl border border-red-500/30 bg-red-950/25 p-4 text-sm text-red-100">
          {error}
        </p>
      ) : null}
    </div>
  )
}
