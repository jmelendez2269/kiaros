import Link from 'next/link'
import type { ReactNode } from 'react'
import { Stars } from '@/components/insights/HomeParts'
import { cn } from '@/lib/utils'
import { dateFinderEnabled } from '@/lib/timing/flag'
import { DATE_FINDER_PATH, PAGE } from '@/lib/timing/copy'

/**
 * The top of the planner (and the calendar's day view): a small sky with the
 * kicker and date, the prev / today / next stepping, and the view tabs.
 */
export function PlannerHeader({ kicker, title, prevHref, todayHref, nextHref, tabs, below }: {
  kicker: string
  title: string
  prevHref: string
  todayHref: string
  nextHref: string
  tabs?: Array<{ label: string; href: string; active: boolean }>
  below?: ReactNode
}) {
  const step = 'inline-flex items-center rounded-full border border-border/70 bg-stone-950/60 px-3.5 py-1.5 text-sm text-bone-muted transition-colors hover:border-leather-400/50 hover:text-bone'
  return (
    <header className="pl-hero ar-hero shell-panel-hero relative overflow-hidden px-6 py-6 md:px-8">
      <Stars seed={title.length * 13 + 7} count={22} />
      <div aria-hidden className="ih-horizon pointer-events-none absolute inset-x-0 bottom-0 h-px" style={{ background: 'linear-gradient(90deg, transparent, hsl(var(--leather-400) / 0.55), transparent)' }} />
      <div className="relative flex flex-col gap-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="shell-kicker mb-2">{kicker}</p>
            <h1 className="font-serif text-[2rem] leading-tight text-bone md:text-[2.3rem]">{title}</h1>
          </div>
          <nav aria-label="Move through dates" className="flex flex-wrap items-center gap-2">
            <Link href={prevHref} className={step}>← Prev</Link>
            <Link href={todayHref} className={cn(step, 'border-leather-400/45 text-bone')}>Today</Link>
            <Link href={nextHref} className={step}>Next →</Link>
            {dateFinderEnabled() ? (
              <Link href={DATE_FINDER_PATH} className={cn(step, 'border-leather-400/45 text-bone')}>
                {PAGE.title}
              </Link>
            ) : null}
          </nav>
        </div>
        {tabs?.length ? (
          <nav aria-label="Planner views" className="flex w-fit gap-1 rounded-full border border-border/60 bg-stone-950/60 p-1 text-[0.8125rem] font-semibold">
            {tabs.map((tab) => (
              <Link
                key={tab.label}
                href={tab.href}
                aria-current={tab.active ? 'page' : undefined}
                className={cn(
                  'rounded-full px-4 py-1.5 transition-colors',
                  tab.active ? 'bg-leather-500/25 text-bone shadow-[0_0_0_1px_hsl(var(--leather-400)/0.5),0_0_18px_-6px_hsl(var(--leather-400))]' : 'text-bone-muted hover:text-bone'
                )}
              >
                {tab.label}
              </Link>
            ))}
          </nav>
        ) : null}
        {below ? <div className="w-full min-w-0">{below}</div> : null}
      </div>
    </header>
  )
}
