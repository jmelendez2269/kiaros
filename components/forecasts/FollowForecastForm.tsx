'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

/** Paste a YouTube link to follow a forecast. */
export function FollowForecastForm() {
  const router = useRouter()
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (!url.trim() || busy) return
    setBusy(true)
    setError(null)
    try {
      const res = await fetch('/api/forecasts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url }),
      })
      const body = (await res.json().catch(() => null)) as { success?: boolean; data?: { id: string }; error?: string } | null
      if (!res.ok || !body?.success || !body.data) {
        setError(body?.error ?? 'Something went wrong. Please try again.')
        return
      }
      router.push(`/year/forecasts/${body.data.id}`)
    } catch {
      setError("We couldn't reach Kiaros. Check your connection and try again.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-3">
      <label htmlFor="forecast-url" className="block text-sm font-medium text-bone">
        YouTube link
      </label>
      <div className="flex flex-col gap-3 sm:flex-row">
        <input
          id="forecast-url"
          type="url"
          inputMode="url"
          autoComplete="off"
          placeholder="https://www.youtube.com/watch?v=…"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          className="w-full rounded-xl border border-border/80 bg-stone-950/70 px-4 py-3 text-bone placeholder:text-bone-muted/45 focus:outline-none focus:ring-2 focus:ring-leather-400"
        />
        <button
          type="submit"
          disabled={busy || !url.trim()}
          className="shrink-0 rounded-2xl border border-leather-400/50 bg-leather-500/35 px-5 py-3 text-sm font-semibold text-bone disabled:opacity-50"
        >
          {busy ? 'Adding…' : 'Follow this forecast'}
        </button>
      </div>
      {error ? (
        <p role="alert" className="rounded-2xl border border-red-500/30 bg-red-950/25 p-4 text-sm text-red-100">
          {error}
        </p>
      ) : null}
    </form>
  )
}
