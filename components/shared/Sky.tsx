import type { ReactNode } from 'react'
import { Stars } from '@/components/insights/HomeParts'

/** A night sky behind a page: stars, a soft halo at the top, a faint horizon. Fixed decoration, never in the way. */
export function SkyBackdrop({ seed = 613, count = 64, horizon = true }: { seed?: number; count?: number; horizon?: boolean }) {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <Stars seed={seed} count={count} />
      <div className="ob-halo-sky absolute left-1/2 top-[-16rem] h-[34rem] w-[34rem] -translate-x-1/2 rounded-full" />
      {horizon ? <div className="absolute inset-x-0 bottom-0 h-px" style={{ background: 'linear-gradient(90deg, transparent, hsl(var(--leather-400) / 0.5), transparent)' }} /> : null}
    </div>
  )
}

/** The slow ring with its one planet, used above headings on quiet pages. */
export function SkyRing({ className = 'h-14 w-14' }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 120 120" className={`ob-ring mx-auto ${className}`}>
      <circle cx="60" cy="60" r="52" fill="none" stroke="hsl(var(--leather-300) / 0.35)" strokeDasharray="2 6" />
      <circle cx="60" cy="60" r="34" fill="none" stroke="hsl(var(--leather-300) / 0.5)" />
      <circle cx="60" cy="60" r="7" fill="hsl(var(--leather-200))" style={{ filter: 'drop-shadow(0 0 8px hsl(var(--leather-300)))' }} />
      <circle cx="112" cy="60" r="3.5" fill="hsl(var(--leather-200))" />
    </svg>
  )
}

/**
 * A quiet page in the sky: a mark, a kicker, a title, a few lines and its
 * actions. For not found, errors, loading and data we couldn't reach.
 */
export function SkyState({ mark, kicker, title, children, actions, fullScreen = false }: {
  mark?: ReactNode
  kicker?: string
  title: ReactNode
  children?: ReactNode
  actions?: ReactNode
  /** Fill the screen with its own sky (outside the app shell). Inside the app, the shell already has one. */
  fullScreen?: boolean
}) {
  return (
    <div className={`relative flex items-center justify-center overflow-hidden px-4 py-12 ${fullScreen ? 'min-h-screen bg-stone-950' : 'min-h-[60vh]'}`}>
      {fullScreen ? <SkyBackdrop /> : null}
      <div className="sky-state relative w-full max-w-md text-center">
        <div className="mb-6 flex justify-center">{mark ?? <SkyRing />}</div>
        <div className="ob-panel shell-panel-hero relative overflow-hidden px-6 py-8 md:px-8">
          <Stars seed={29} count={12} />
          <div className="relative">
            {kicker ? <p className="shell-kicker mb-3">{kicker}</p> : null}
            <h1 className="font-serif text-[1.75rem] leading-tight text-bone">{title}</h1>
            {children ? <div className="mx-auto mt-3 max-w-sm text-sm leading-7 text-bone-muted">{children}</div> : null}
            {actions ? <div className="mt-6 flex flex-wrap items-center justify-center gap-2">{actions}</div> : null}
          </div>
        </div>
      </div>
    </div>
  )
}

/** The two button looks quiet pages use. */
export const SKY_PRIMARY = 'inline-flex items-center gap-2 rounded-full border border-leather-400/55 bg-leather-500/25 px-5 py-2.5 text-sm font-semibold text-bone shadow-[0_10px_30px_-14px_hsl(var(--leather-400))] transition-colors hover:bg-leather-500/35 disabled:opacity-60'
export const SKY_SECONDARY = 'inline-flex items-center gap-2 rounded-full border border-border/80 bg-stone-950/70 px-5 py-2.5 text-sm text-bone-muted transition-colors hover:border-leather-400/45 hover:text-bone'
