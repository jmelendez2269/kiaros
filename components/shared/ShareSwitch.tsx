'use client'
import { useState, useTransition } from 'react'

/** One on/off choice about what Stelloquy and look backs may use. */
export function ShareSwitch({ label, hint, initial, save }: { label: string; hint: string; initial: boolean; save: (on: boolean) => Promise<{ error?: string }> }) {
  const [on, setOn] = useState(initial)
  const [error, setError] = useState('')
  const [pending, start] = useTransition()
  return (
    <div className="grid gap-1 text-sm">
      <label className="flex min-h-11 cursor-pointer items-center gap-3">
        <input type="checkbox" role="switch" className="h-5 w-5 shrink-0 accent-current" checked={on} disabled={pending}
          onChange={(e) => {
            const next = e.target.checked
            if (!next && !confirm('Turn this off? Saved look backs that used shared forecasts or questions will be cleared, and you can create them again.')) return
            setOn(next); setError('')
            start(async () => {
              const r = await save(next).catch(() => ({ error: 'Could not change this. Please try again.' }))
              if (r.error) { setOn(!next); setError(r.error) }
            })
          }} />
        <span>{label}</span>
      </label>
      <p className="text-xs leading-5 text-bone-muted">{hint}</p>
      {error && <p role="alert" className="text-amber-200">{error}</p>}
    </div>
  )
}
