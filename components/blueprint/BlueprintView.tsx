'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { LayoutList, Printer, Rows3 } from 'lucide-react'
import { BlueprintNarrative } from './BlueprintNarrative'
import { QuarterSection } from './QuarterSection'
import { BlueprintListMode } from './BlueprintListMode'
import type { BlueprintOutput, PeriodRange } from '@/types/blueprint'
import type { BlueprintYearCapability } from '@/lib/commerce/capabilities'
import { cn } from '@/lib/utils'
import { CalendarTabs } from '@/components/calendar/CalendarTabs'
import { BlueprintYearStrip } from './BlueprintYearStrip'
import { AsideLines, ShareRing, SkyHeader, Stars } from '@/components/insights/HomeParts'
import { dayOfYear, daysInYear } from '@/lib/reviews/year-timeline'
import { currentWeekNumber } from '@/lib/blueprint/year-strip'
import { FEATURE_ACCENT } from '@/components/almanac/feature-tones'

/** This section's accent (see feature-tones.ts). */
const ACCENT = FEATURE_ACCENT.blueprint

interface BlueprintViewProps {
  blueprint: BlueprintOutput
  planYear: number
  /** ISO date the user's purchased window runs through; null when never entitled. */
  accessEndsAt?: string | null
  /** ISO date full access extends through (may be later than accessEndsAt for eligible annual subs); null when never entitled. */
  fullAccessThrough?: string | null
  accessState?: 'active' | 'read_only' | 'expired' | 'revoked' | null
  /** ACCESS-02 server-enforced scope. Null/'full' renders unchanged. */
  capability?: BlueprintYearCapability | null
  calendarDayEnabled?: boolean
  /** The year's turning points (profection year and eclipses), rendered on the server. */
  turningPoints?: React.ReactNode
  /** The year by house (slow planets, eclipses, profection year), rendered on the server. */
  houseGrid?: React.ReactNode
  /** Where the printable version of this year lives. */
  printHref?: string
}

type Mode = 'layered' | 'list'
const MODE_KEY = 'kiaros.blueprint.mode'

function shortDate(date: string) {
  const parsed = new Date(`${date}T12:00:00`)
  if (Number.isNaN(parsed.getTime())) return date
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(parsed)
}

function longDate(date: string) {
  const parsed = new Date(`${date}T12:00:00`)
  if (Number.isNaN(parsed.getTime())) return date
  return new Intl.DateTimeFormat('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }).format(parsed)
}

export function BlueprintView({
  blueprint,
  planYear,
  accessEndsAt = null,
  fullAccessThrough = null,
  accessState = null,
  capability = null,
  calendarDayEnabled = false,
  turningPoints = null,
  houseGrid = null,
  printHref,
}: BlueprintViewProps) {
  const currentMonth = new Date().getMonth() + 1
  const currentQuarter = Math.ceil(currentMonth / 3)

  const [mode, setMode] = useState<Mode>('layered')
  const todayIso = new Date().toISOString().slice(0, 10)
  const thisYear = new Date().getFullYear()

  useEffect(() => {
    const stored = window.localStorage.getItem(MODE_KEY)
    if (stored === 'list' || stored === 'layered') setMode(stored)
  }, [])

  function updateMode(next: Mode) {
    setMode(next)
    window.localStorage.setItem(MODE_KEY, next)
  }

  return (
    <div className="bp-page mx-auto max-w-6xl space-y-8 pb-20">
      <SkyHeader
        feature="blueprint"
        kicker={`${planYear} Blueprint`}
        title={blueprint.yearTheme || 'Your year, laid out'}
        lede={<>
          Everything for the year — quarters, months, and weeks — on one page.
          {accessEndsAt ? (
            <span className="mt-2 block text-sm text-bone-muted/80">
              {accessState === 'active' ? (
                <>
                  Your planner year runs through{' '}
                  <span className="text-bone">{longDate(fullAccessThrough && fullAccessThrough > accessEndsAt ? fullAccessThrough : accessEndsAt)}</span>.
                </>
              ) : (
                <>
                  Your planner year ran through{' '}
                  <span className="text-bone">{longDate(accessEndsAt)}</span>.
                </>
              )}
            </span>
          ) : null}
        </>}
        aside={<>
          {planYear === thisYear ? (
            <div className="flex items-center gap-3">
              <ShareRing count={dayOfYear(todayIso)} of={daysInYear(planYear)} size={60} feature="blueprint" />
              <AsideLines top={currentWeekNumber(blueprint.weeks, todayIso) ? `Week ${currentWeekNumber(blueprint.weeks, todayIso)} of ${blueprint.weeks.length}` : `Day ${dayOfYear(todayIso)}`} bottom={`${Math.round((dayOfYear(todayIso) / daysInYear(planYear)) * 100)}% through ${planYear}`} />
            </div>
          ) : null}
        {printHref ? (
          <Link href={printHref} className="inline-flex items-center gap-1.5 rounded-full border border-border/60 bg-stone-950/60 px-3 py-1.5 text-xs font-semibold text-bone-muted transition-colors hover:border-leather-400/45 hover:text-bone">
            <Printer size={13} aria-hidden />
            Print
          </Link>
        ) : null}
        <div
          className="flex items-center gap-1 rounded-full border border-border/60 bg-stone-950/60 p-1"
          role="tablist"
          aria-label="View mode"
        >
          <ModeButton
            active={mode === 'layered'}
            onClick={() => updateMode('layered')}
            icon={<Rows3 size={14} />}
            label="Layered"
          />
          <ModeButton
            active={mode === 'list'}
            onClick={() => updateMode('list')}
            icon={<LayoutList size={14} />}
            label="List"
          />
        </div>
        </>}
      />
      {calendarDayEnabled ? <CalendarTabs /> : null}

      {capability?.access === 'windowed' ? (
        <WindowedAccessBanner windowEnd={capability.windowEnd} />
      ) : null}

      <YearOverview blueprint={blueprint} />

      {turningPoints}

      {houseGrid}

      {planYear === new Date().getFullYear() ? (
        <BlueprintYearStrip weeks={blueprint.weeks} planYear={planYear} today={new Date().toISOString().slice(0, 10)} />
      ) : null}

      {mode === 'layered' ? (
        <div className="space-y-6">
          {blueprint.quarters.map((quarter) => (
            <QuarterSection
              key={quarter.quarter}
              quarter={quarter}
              months={blueprint.months}
              weeks={blueprint.weeks}
              isCurrentQuarter={quarter.quarter === currentQuarter}
              isPast={quarter.quarter < currentQuarter}
            />
          ))}
        </div>
      ) : (
        <BlueprintListMode blueprint={blueprint} currentQuarter={currentQuarter} />
      )}
    </div>
  )
}

function WindowedAccessBanner({ windowEnd }: { windowEnd: string | null }) {
  return (
    <div className="shell-panel flex flex-col gap-3 border-leather-400/40 bg-leather-500/10 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="space-y-0.5">
        <p className="text-sm font-medium text-bone">
          You&apos;re seeing the weeks your monthly plan covers right now.
        </p>
        <p className="text-xs leading-relaxed text-bone-muted">
          {windowEnd
            ? `Open through ${longDate(windowEnd)}. Weeks and quarters outside this window, and your full-year themes, are part of the annual Blueprint.`
            : 'Weeks outside your current window, and your full-year themes, are part of the annual Blueprint.'}
        </p>
      </div>
      <Link
        href="/pricing"
        className="shrink-0 rounded-xl bg-leather-500/30 px-4 py-2 text-center text-sm font-medium text-bone shadow-glow hover:bg-leather-500/45"
        style={{ border: '1px solid var(--almanac-violet-outline)' }}
      >
        See annual access
      </Link>
    </div>
  )
}

function ModeButton({
  active,
  onClick,
  icon,
  label,
}: {
  active: boolean
  onClick: () => void
  icon: React.ReactNode
  label: string
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors',
        active ? 'bg-leather-500/30 text-bone shadow-[0_0_0_1px_hsl(var(--leather-400)/0.45)]' : 'text-bone-muted hover:text-bone'
      )}
    >
      {icon}
      {label}
    </button>
  )
}

function YearOverview({ blueprint }: { blueprint: BlueprintOutput }) {
  const hasInvitations = blueprint.pushPeriods.length > 0 || blueprint.restPeriods.length > 0

  return (
    <section className="bp-overview shell-panel relative overflow-hidden px-6 py-6 md:px-8 md:py-7"
      style={{ background: `radial-gradient(70% 90% at 100% 0%, ${ACCENT.base}14, transparent 60%), radial-gradient(60% 80% at 0% 100%, ${ACCENT.deeper}10, transparent 70%)` }}>
      <Stars seed={109} count={22} />
      <div className="relative">
      {blueprint.yearSummary ? (
        <BlueprintNarrative
          text={blueprint.yearSummary}
          tone="leather"
          className="max-w-[68ch] font-serif text-[1.12rem] leading-[1.85] text-bone"
        />
      ) : (
        <p className="text-sm text-bone-muted">No year summary was generated.</p>
      )}

      {hasInvitations ? (
        <div className="mt-6 grid gap-4 border-t border-border/50 pt-5 md:grid-cols-2">
          <InvitationStrip
            label="Active windows"
            tone="active"
            periods={blueprint.pushPeriods}
            empty="No active windows were named."
          />
          <InvitationStrip
            label="Passive windows"
            tone="passive"
            periods={blueprint.restPeriods}
            empty="No passive windows were named."
          />
        </div>
      ) : null}
      </div>
    </section>
  )
}

function InvitationStrip({
  label,
  tone,
  periods,
  empty,
}: {
  label: string
  tone: 'active' | 'passive'
  periods: PeriodRange[]
  empty: string
}) {
  const accent = tone === 'active' ? 'text-amber-200/85' : 'text-emerald-200/85'
  const chip =
    tone === 'active'
      ? 'border-amber-500/35 bg-amber-950/30 text-amber-100'
      : 'border-emerald-500/35 bg-emerald-950/30 text-emerald-100'

  return (
    <div>
      <p className={cn('shell-eyebrow mb-2.5', accent)}>{label}</p>
      {periods.length === 0 ? (
        <p className="text-sm text-bone-muted/80">{empty}</p>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {periods.map((p, i) => (
            <span
              key={`${p.startDate}-${i}`}
              className={cn('bp-chip inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[0.72rem]', chip)}
              title={p.reason}
            >
              <span className="font-mono text-[0.7rem] tabular-nums">
                {shortDate(p.startDate)}–{shortDate(p.endDate)}
              </span>
            </span>
          ))}
        </div>
      )}
    </div>
  )
}
