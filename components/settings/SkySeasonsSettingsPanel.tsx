'use client'

import { useEffect, useState } from 'react'
import type { SkyHemisphere, SkyHemisphereChoice } from '@/components/today/sky-moods'

type OptionValue = 'auto' | SkyHemisphere

const HEMISPHERE_NAME: Record<SkyHemisphere, string> = { north: 'northern', south: 'southern' }

function toOption(choice: SkyHemisphereChoice): OptionValue {
  return choice ?? 'auto'
}

function toChoice(option: OptionValue): SkyHemisphereChoice {
  return option === 'auto' ? null : option
}

/**
 * Which hemisphere's seasons tint the sky banner on Today. Saved on the
 * account, so it follows the member to every device. Left unchosen, Today
 * follows the latitude of where they plan from.
 */
export function SkySeasonsSettingsPanel() {
  const [value, setValue] = useState<OptionValue>('auto')
  const [fromLocation, setFromLocation] = useState<SkyHemisphere | null>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'saving' | 'load-error'>('loading')
  const [saveError, setSaveError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    fetch('/api/profile/sky-hemisphere')
      .then(async (res) => {
        if (!res.ok) throw new Error()
        return (await res.json()) as { choice: SkyHemisphereChoice; fromLocation: SkyHemisphere }
      })
      .then((data) => {
        if (cancelled) return
        setValue(toOption(data.choice))
        setFromLocation(data.fromLocation)
        setStatus('ready')
      })
      .catch(() => {
        if (!cancelled) setStatus('load-error')
      })
    return () => {
      cancelled = true
    }
  }, [])

  async function choose(next: OptionValue) {
    const previous = value
    setValue(next)
    setSaveError(null)
    setStatus('saving')
    try {
      const res = await fetch('/api/profile/sky-hemisphere', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ choice: toChoice(next) }),
      })
      if (!res.ok) throw new Error()
    } catch {
      setValue(previous)
      setSaveError('That didn’t save. Please try again.')
    }
    setStatus('ready')
  }

  const options: { value: OptionValue; label: string; hint: string }[] = [
    {
      value: 'auto',
      label: 'Match where I plan from',
      hint: fromLocation
        ? `Your planner location gives the ${HEMISPHERE_NAME[fromLocation]} seasons.`
        : 'Uses the latitude of your planner location.',
    },
    { value: 'north', label: 'Northern hemisphere', hint: 'Winter around December, summer around June.' },
    { value: 'south', label: 'Southern hemisphere', hint: 'Summer around December, winter around June.' },
  ]

  return (
    <fieldset
      className="rounded-[1rem] border border-border/70 bg-stone-950/55 px-4 py-4"
      disabled={status === 'loading' || status === 'saving' || status === 'load-error'}
      aria-busy={status === 'loading' || status === 'saving'}
    >
      <legend className="sr-only">The sky’s seasons</legend>
      <p aria-hidden className="text-sm font-medium text-bone">
        The sky’s seasons
      </p>
      <p className="mt-1 text-sm leading-6 text-bone-muted">
        The sky on Today takes on a soft seasonal colour. Choose where you live so it matches the season outside. Saved
        to your account.
      </p>
      <div className="mt-3 grid gap-2 sm:grid-cols-3">
        {options.map((option) => (
          <label
            key={option.value}
            className={`flex min-h-[44px] cursor-pointer items-start gap-3 rounded-[0.75rem] border px-3 py-3 transition-colors ${
              value === option.value
                ? 'border-leather-400/60 bg-leather-500/10'
                : 'border-border/60 hover:border-border'
            }`}
          >
            <input
              type="radio"
              name="sky-hemisphere"
              value={option.value}
              checked={value === option.value}
              onChange={() => choose(option.value)}
              className="mt-1 h-4 w-4 accent-[hsl(var(--leather-400))]"
            />
            <span>
              <span className="block text-sm font-medium text-bone">{option.label}</span>
              <span className="mt-0.5 block text-[0.8rem] leading-5 text-bone-muted">{option.hint}</span>
            </span>
          </label>
        ))}
      </div>
      {status === 'load-error' ? (
        <p role="alert" className="mt-3 text-sm text-bone-muted">
          This setting couldn’t load just now. Refresh the page to try again.
        </p>
      ) : null}
      {saveError ? (
        <p role="alert" className="mt-3 text-sm text-bone-muted">
          {saveError}
        </p>
      ) : null}
    </fieldset>
  )
}
