'use client'

import { useEffect, useState } from 'react'
import { SKY_HEMISPHERE_COOKIE, parseSkyHemisphere, type SkyHemisphere } from '@/components/today/sky-moods'

const OPTIONS: { value: SkyHemisphere; label: string; hint: string }[] = [
  { value: 'north', label: 'Northern hemisphere', hint: 'Winter around December, summer around June.' },
  { value: 'south', label: 'Southern hemisphere', hint: 'Summer around December, winter around June.' },
]

function readCookie(): SkyHemisphere {
  const match = document.cookie.split('; ').find((part) => part.startsWith(`${SKY_HEMISPHERE_COOKIE}=`))
  return parseSkyHemisphere(match?.split('=')[1])
}

/**
 * Which hemisphere's seasons tint the sky banner on Today. Kept in a cookie
 * (like the theme) so Today paints the right season on its first render.
 */
export function SkySeasonsSettingsPanel() {
  const [value, setValue] = useState<SkyHemisphere>('north')
  const [hydrated, setHydrated] = useState(false)

  useEffect(() => {
    setValue(readCookie())
    setHydrated(true)
  }, [])

  function choose(next: SkyHemisphere) {
    setValue(next)
    document.cookie = `${SKY_HEMISPHERE_COOKIE}=${next}; path=/; max-age=${60 * 60 * 24 * 365}; SameSite=Lax`
  }

  return (
    <fieldset className="rounded-[1rem] border border-border/70 bg-stone-950/55 px-4 py-4" disabled={!hydrated}>
      <legend className="sr-only">The sky’s seasons</legend>
      <p aria-hidden className="text-sm font-medium text-bone">
        The sky’s seasons
      </p>
      <p className="mt-1 text-sm leading-6 text-bone-muted">
        The sky on Today takes on a soft seasonal colour. Choose where you live so it matches the season outside. Stored
        on this device.
      </p>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        {OPTIONS.map((option) => (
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
    </fieldset>
  )
}
