'use client'

import { useEffect, useState } from 'react'
import { ACTION_COPY } from '@/lib/stelloquy-actions/copy'

export function BlueprintActionHistory({ planYear }: { planYear: number }) {
  const [versions, setVersions] = useState<Array<{ version: number; year_theme: string | null }>>([])
  const [aside, setAside] = useState<Array<{ id: string; title: string; itemDate: string }>>([])
  const [error, setError] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)

  async function load() {
    setError(null)
    const [versionRes, asideRes] = await Promise.all([
      fetch(`/api/stelloquy-actions/blueprint?planYear=${planYear}`),
      fetch('/api/stelloquy-actions/set-aside'),
    ])
    const versionPayload = await versionRes.json() as { error?: string; versions?: Array<{ version: number; year_theme: string | null }> }
    const asidePayload = await asideRes.json() as { error?: string; items?: Array<{ id: string; title: string; itemDate: string }> }
    if (!versionRes.ok) {
      setError(versionPayload.error || 'Versions could not load.')
      return
    }
    if (!asideRes.ok) {
      setError(asidePayload.error || 'Set aside items could not load.')
      return
    }
    setVersions(versionPayload.versions ?? [])
    setAside(asidePayload.items ?? [])
  }

  useEffect(() => {
    void load()
    // Load once for this plan year.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [planYear])

  async function restore(version: number) {
    setError(null)
    const response = await fetch('/api/stelloquy-actions/blueprint', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ planYear, version }),
    })
    const payload = await response.json() as { error?: string; version?: number }
    if (!response.ok) {
      setError(payload.error || 'That version could not be restored.')
      return
    }
    setNote(`Restored as version ${payload.version}.`)
    await load()
  }

  async function putBack(id: string) {
    setError(null)
    const response = await fetch('/api/stelloquy-actions/set-aside', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id }),
    })
    const payload = await response.json() as { error?: string }
    if (!response.ok) {
      setError(payload.error || 'That item could not be put back.')
      return
    }
    await load()
  }

  return (
    <section className="mx-auto mb-6 max-w-3xl rounded-2xl border border-leather-400/25 bg-stone-950/40 px-5 py-4">
      <p className="text-sm text-bone">{ACTION_COPY.viewVersions}</p>
      {versions.length > 0 ? (
        <ul className="mt-2 space-y-1 text-xs text-bone-muted">
          {versions.map((version) => (
            <li key={version.version} className="flex items-center justify-between gap-2">
              <span>Version {version.version}{version.year_theme ? ` · ${version.year_theme}` : ''}</span>
              <button type="button" onClick={() => restore(version.version)} className="underline">{ACTION_COPY.restore}</button>
            </li>
          ))}
        </ul>
      ) : null}
      <p className="mt-4 text-sm text-bone">{ACTION_COPY.setAsideTitle}</p>
      <p className="mt-1 text-xs text-bone-muted">{ACTION_COPY.setAsideNote}</p>
      {aside.length === 0 ? <p className="mt-2 text-xs text-bone-muted">{ACTION_COPY.setAsideEmpty}</p> : (
        <ul className="mt-2 space-y-1 text-xs text-bone-muted">
          {aside.map((item) => (
            <li key={item.id} className="flex items-center justify-between gap-2">
              <span>{item.title} · {item.itemDate}</span>
              <button type="button" onClick={() => putBack(item.id)} className="underline">{ACTION_COPY.putBack}</button>
            </li>
          ))}
        </ul>
      )}
      {note ? <p className="mt-2 text-xs text-moss-100">{note}</p> : null}
      {error ? <p className="mt-2 text-xs text-red-200">{error}</p> : null}
    </section>
  )
}
