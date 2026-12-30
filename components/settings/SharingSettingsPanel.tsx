'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { BRAND } from '@/lib/brand'

type Source = 'checkIns' | 'plans'
type Choices = Record<Source, boolean> & { available: boolean }

const SOURCES: Array<{ key: Source; label: string; helper: string }> = [
  { key: 'checkIns', label: 'Include my check-ins', helper: 'The energy and mood you note on Today. They stay saved either way.' },
  { key: 'plans', label: 'Include my plans', helper: 'The items in your planner. Your goals and learning sessions are separate and stay included.' },
]
const SAVE_FAILED = "We couldn't save that. Please try again."

export function SharingSettingsPanel() {
  const router = useRouter()
  const [choices, setChoices] = useState<Choices | null>(null)
  const [confirming, setConfirming] = useState<Source | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    let cancelled = false
    fetch('/api/settings/sharing', { cache: 'no-store' })
      .then(async (res) => {
        if (!res.ok) throw new Error()
        const data = (await res.json()) as Choices
        if (!cancelled && data.available) setChoices(data)
      })
      .catch(() => { if (!cancelled) setError("We couldn't load these choices. Refresh the page to try again.") })
    return () => { cancelled = true }
  }, [])

  const loaded = choices !== null
  useEffect(() => {
    if (loaded && window.location.hash === '#sharing') document.getElementById('sharing')?.scrollIntoView({ block: 'center' })
  }, [loaded])

  async function save(source: Source, include: boolean) {
    setSaving(true)
    setError(null)
    setSaved(false)
    try {
      const res = await fetch('/api/settings/sharing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ source, include }),
      })
      if (!res.ok) throw new Error()
      setChoices((await res.json()) as Choices)
      setConfirming(null)
      setSaved(true)
      router.refresh()
    } catch {
      setError(SAVE_FAILED)
    } finally {
      setSaving(false)
    }
  }

  if (!choices && !error) return null

  return (
    <section id="sharing" className="channel-card space-y-4 p-5">
      <div>
        <h2 className="font-serif text-[1.25rem] text-bone">Check-ins and plans</h2>
        <p className="mt-2 text-sm leading-6 text-bone-muted">
          Choose whether Insights, your reviews and {BRAND.oracle} can draw on these.
        </p>
      </div>

      {choices ? SOURCES.map(({ key, label, helper }) => (
        <div key={key} className="space-y-3">
          <label className="flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              checked={choices[key]}
              disabled={saving}
              onChange={(event) => {
                setSaved(false)
                setError(null)
                if (event.target.checked) void save(key, true)
                else setConfirming(key)
              }}
              className="mt-1 h-4 w-4 shrink-0 rounded border-border/80 bg-stone-950/80 text-moss-300 disabled:opacity-40"
            />
            <span>
              <span className="block text-sm font-medium text-bone">{label}</span>
              <span className="mt-1 block text-xs leading-5 text-bone-muted">{helper}</span>
            </span>
          </label>
          {confirming === key ? (
            <div role="group" aria-label="Confirm turning this off" className="rounded-xl border border-border/65 bg-stone-950/45 p-4">
              <p className="text-sm leading-6 text-bone-muted">
                Turning this off clears the look backs, reflections and quarterly summaries written for you, so they can be written again without it. Everything you wrote yourself stays.
              </p>
              <div className="mt-3 flex flex-wrap gap-3">
                <button type="button" disabled={saving} onClick={() => save(key, false)}
                  className="min-h-10 rounded-xl border border-moss-400/50 bg-moss-500/20 px-4 py-2 text-sm text-bone disabled:opacity-50">
                  {saving ? 'Saving…' : 'Turn off'}
                </button>
                <button type="button" disabled={saving} onClick={() => { setConfirming(null); setError(null) }}
                  className="min-h-10 rounded-xl border border-border/70 px-4 py-2 text-sm text-bone disabled:opacity-50">
                  Keep included
                </button>
              </div>
            </div>
          ) : null}
        </div>
      )) : null}

      {choices ? (
        <p className="text-xs leading-5 text-bone-muted">
          Self-discovery questions you set up to follow your energy keep reading it. Earlier {BRAND.oracle} conversations stay as they were.
        </p>
      ) : null}
      {error ? <p role="alert" className="text-sm text-red-300">{error}</p> : null}
      {saved ? <p role="status" className="text-sm text-moss-200">Saved.</p> : null}
    </section>
  )
}
