'use client'

import type { CSSProperties, ReactNode } from 'react'
import { usePathname } from 'next/navigation'
import { FEATURE_TONE, featureAccentVars, featureForPath } from './feature-tones'

/**
 * The app's <main>. Sets the current section's feature colour as
 * --feature-tone / --feature-rgb (Tailwind: text-feature, border-feature/40),
 * recolours the shared accent to match, and lays a soft wash of it across the top of the page, so each part of
 * Kiaros reads as its own place.
 */
export function FeatureToneScope({
  className,
  calendarDayEnabled,
  goalsIaEnabled,
  children,
}: {
  className?: string
  calendarDayEnabled: boolean
  goalsIaEnabled: boolean
  children: ReactNode
}) {
  const pathname = usePathname() ?? ''
  const feature = featureForPath(pathname, { calendarDayEnabled, goalsIaEnabled })
  const tone = feature ? FEATURE_TONE[feature] : null

  // Re-points the violet accent (Tailwind leather-*, accent, ring and the
  // almanac copper/brick/violet vars) at this section's hue.
  const style = feature ? (featureAccentVars(feature) as CSSProperties) : undefined

  return (
    <main className={className} data-feature={feature ?? undefined} style={{ position: 'relative', ...style }}>
      {tone ? (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-[460px]"
          style={{
            background: `radial-gradient(ellipse 70% 100% at 25% 0%, ${tone}24, transparent 70%), linear-gradient(to right, ${tone}66, ${tone}14 45%, transparent 80%) top / 100% 1px no-repeat`,
            transition: 'background 300ms ease',
          }}
        />
      ) : null}
      <div style={{ position: 'relative' }}>{children}</div>
    </main>
  )
}
