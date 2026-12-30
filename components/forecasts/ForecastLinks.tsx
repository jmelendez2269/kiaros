'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { updateConnections } from '@/app/(app)/insights/connections/actions'
import { hub } from '@/lib/connections/model'
import type { Reference } from '@/lib/forecasts/model'

export function OpenLinkedPattern() {
  useEffect(() => {
    function open() {
      if (!location.hash.startsWith('#pattern-')) return
      const card = document.getElementById(location.hash.slice(1))
      if (card instanceof HTMLDetailsElement) card.open = true
      card?.scrollIntoView({ block: 'start' })
    }
    open()
    window.addEventListener('hashchange', open)
    return () => window.removeEventListener('hashchange', open)
  }, [])
  return null
}

export function ForecastLinks({
  items,
  kind,
  target,
}: {
  items: Reference[]
  kind: 'pattern' | 'topic'
  target: string
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const linked = (item: Reference) => item.forecast_links.some((l) => l.kind === kind && l.target === target)
  const matches = items.filter(linked)
  async function update(id: string, remove: boolean) {
    setBusy(true)
    try {
      const result = await updateConnections(
        remove ? { op: 'unlink', id } : { op: 'connect', a: 'forecast:' + id, b: kind + ':' + target },
      )
      setError(result.error ?? '')
    } catch {
      setError('Could not save the connection. Try again.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="relative grid min-w-0 gap-2 text-sm">
      {matches.map((item) => (
        <div className="flex flex-wrap items-center justify-between gap-2" key={item.id}>
          <Link
            className="min-w-0 text-moss-200 underline [overflow-wrap:anywhere]"
            href={'/forecasts?open=' + item.id}
          >
            {item.astrologer} · {item.title}
          </Link>
          <button
            className="min-h-11 underline"
            disabled={busy}
            onClick={() =>
              update(item.forecast_links.find((l) => l.kind === kind && l.target === target)!.id, true)
            }
          >
            Unlink
          </button>
        </div>
      ))}
      <Link href={hub(kind + ':' + target)} className="py-2 text-moss-200 underline">
        Explore connections →
      </Link>
      <details>
        <summary className="cursor-pointer py-3 text-leather-200">Link a saved forecast</summary>
        <p className="mb-2 text-bone-muted">Your reference only. Counts and readings stay unchanged.</p>
        {items.length > matches.length && (
          <select
            aria-label="Choose a forecast to link"
            value=""
            disabled={busy}
            className="min-h-11 w-full min-w-0 rounded-lg bg-stone-950 px-2"
            onChange={(e) => void update(e.target.value, false)}
          >
            <option disabled value="">
              Choose a forecast…
            </option>
            {items
              .filter((i) => !linked(i))
              .map((i) => (
                <option key={i.id} value={i.id}>
                  {i.astrologer} · {i.title} · {i.starts}
                </option>
              ))}
          </select>
        )}
        <Link href="/forecasts?tab=library" className="inline-block py-3 underline">
          Open forecast library →
        </Link>
      </details>
      {error && <p role="alert">{error}</p>}
    </div>
  )
}
