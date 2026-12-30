'use client'

import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react'
import { featureAccentVars, type FeatureKey } from '@/components/almanac/feature-tones'
import { Stars } from '@/components/insights/HomeParts'
import styles from './journey.module.css'

export const J = {
  primary: 'inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-leather-300 px-7 py-3 text-[15px] font-semibold text-stone-950 shadow-[0_12px_40px_-14px_hsl(var(--leather-400))] transition hover:bg-leather-200 disabled:cursor-not-allowed disabled:opacity-45',
  secondary: 'inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-white/20 px-6 py-3 text-[15px] text-bone transition-colors hover:border-leather-300/60 hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-45',
  quiet: 'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full px-3 text-sm text-bone-muted underline-offset-4 transition-colors hover:text-bone hover:underline disabled:opacity-45',
  chip: 'inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-white/15 px-4 py-2 text-left text-sm text-bone-muted transition-colors hover:border-white/35 hover:text-bone aria-pressed:border-leather-300 aria-pressed:bg-leather-400/20 aria-pressed:text-bone disabled:opacity-50',
  field: 'w-full min-w-0 rounded-2xl border border-white/15 bg-stone-950/70 px-4 py-3 text-base text-bone placeholder:text-bone-muted/60 focus:border-leather-300/70 focus:outline-none',
  label: 'block text-[15px] font-medium text-bone',
  body: 'text-[15px] leading-7 text-bone-muted',
  small: 'text-[13px] leading-6 text-bone-muted',
  tile: 'rounded-2xl border border-white/10 bg-white/[0.03] p-4 sm:p-5',
}

export const tone = (feature: FeatureKey) => featureAccentVars(feature) as CSSProperties
export const delay = (s: number) => ({ '--delay': `${s}s` }) as CSSProperties
export const motion = styles

export interface JourneyStepInfo { key: string; label: string }

/** The night-sky frame both journeys share: where you are, a way out, and the current step. */
export function JourneyShell({ name, steps, current, feature, aside, wide = false, children }: {
  name: string
  steps: JourneyStepInfo[]
  current: string
  feature: FeatureKey
  aside?: ReactNode
  wide?: boolean
  children: ReactNode
}) {
  const index = Math.max(0, steps.findIndex((s) => s.key === current))
  const main = useRef<HTMLElement>(null)
  const shown = useRef(current)
  useEffect(() => {
    if (shown.current === current) return
    shown.current = current
    window.scrollTo({ top: 0 })
    main.current?.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true })
  }, [current])

  return (
    <div className={`${styles.shell} text-bone`} style={tone(feature)}>
      <div aria-hidden className={styles.wash}><Stars seed={412} count={40} /></div>
      <div className={`mx-auto flex min-h-screen w-full flex-col gap-7 px-4 pb-28 pt-5 sm:px-6 sm:pt-8 ${wide ? 'max-w-5xl' : 'max-w-3xl'}`}>
        <header className="grid gap-3">
          <div className="flex min-h-11 items-center justify-between gap-3">
            <p className="shell-kicker">{name}</p>
            {aside}
          </div>
          <div className="flex items-center gap-3">
            <ol className="flex flex-1 gap-1.5" aria-label={`Step ${index + 1} of ${steps.length}: ${steps[index]?.label}`}>
              {steps.map((s, i) => (
                <li key={s.key} aria-hidden className={`h-1 flex-1 rounded-full transition-colors duration-500 ${i <= index ? 'bg-leather-300' : 'bg-white/10'}`} style={{ opacity: i < index ? 0.55 : 1 }} />
              ))}
            </ol>
            <span className="shrink-0 text-xs text-bone-muted">{steps[index]?.label} · {index + 1}/{steps.length}</span>
          </div>
        </header>
        <main ref={main} key={current} className={`${styles.enter} flex flex-col gap-6`}>{children}</main>
      </div>
    </div>
  )
}

export function JourneyHeading({ kicker, title, children, center = false }: { kicker?: string; title: ReactNode; children?: ReactNode; center?: boolean }) {
  return (
    <div className={`grid gap-3 ${center ? 'mx-auto max-w-2xl text-center' : 'max-w-2xl'}`}>
      {kicker ? <p className="shell-kicker">{kicker}</p> : null}
      <h1 tabIndex={-1} className="text-balance font-serif text-[2.1rem] leading-[1.1] text-bone sm:text-5xl">{title}</h1>
      {children ? <p className="text-base leading-7 text-bone-muted">{children}</p> : null}
    </div>
  )
}

export function JourneyPanel({ feature, children, className = '' }: { feature?: FeatureKey; children: ReactNode; className?: string }) {
  return <section className={`${styles.panel} ${className}`} style={feature ? tone(feature) : undefined}>{children}</section>
}

export function JourneyNav({ onBack, onNext, next = 'Continue', disabled = false, skip, onSkip, busy = false }: {
  onBack?: () => void
  onNext?: () => void
  next?: string
  disabled?: boolean
  skip?: string
  onSkip?: () => void
  busy?: boolean
}) {
  return (
    <nav aria-label="Journey" className="flex flex-wrap-reverse items-center justify-between gap-3 pt-2">
      {onBack ? <button type="button" className={J.quiet} onClick={onBack} disabled={busy}>← Back</button> : <span />}
      <div className="flex flex-wrap items-center justify-end gap-2">
        {skip && onSkip ? <button type="button" className={J.quiet} onClick={onSkip} disabled={busy}>{skip}</button> : null}
        {onNext ? <button type="button" className={J.primary} onClick={onNext} disabled={disabled || busy}>{next}</button> : null}
      </div>
    </nav>
  )
}

export function JourneyError({ children }: { children: ReactNode }) {
  if (!children) return null
  return <p role="alert" className="rounded-2xl border border-red-400/30 bg-red-950/30 px-4 py-3 text-sm text-red-100">{children}</p>
}

export function SavedNote({ where }: { where: 'account' | 'device' }) {
  return <p className="text-center text-xs text-bone-muted">{where === 'account' ? 'Your progress is saved to your account. You can stop and come back.' : 'Your progress is saved in this browser. You can stop and come back.'}</p>
}

/** A slow orbit, used while something is being prepared. */
export function Orbit({ size = 120, children }: { size?: number; children?: ReactNode }) {
  return (
    <div className="relative mx-auto grid place-items-center" style={{ width: size, height: size }}>
      <svg aria-hidden viewBox="0 0 120 120" className="absolute inset-0 h-full w-full">
        <circle cx="60" cy="60" r="56" fill="none" stroke="hsl(var(--leather-300) / 0.3)" />
        <circle cx="60" cy="60" r="44" fill="none" stroke="hsl(var(--leather-300) / 0.35)" strokeDasharray="1.5 5" />
        <g className={styles.orbit}><circle cx="116" cy="60" r="3.5" fill="hsl(var(--leather-200))" /></g>
        {!children && <circle className={styles.glow} cx="60" cy="60" r="8" fill="hsl(var(--leather-200))" />}
      </svg>
      <div className="relative text-center">{children}</div>
    </div>
  )
}
