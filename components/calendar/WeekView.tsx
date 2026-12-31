import { MoonPhaseIcon } from '@/components/shared/MoonPhaseIcon'
import Link from 'next/link'
import { Stars } from '@/components/insights/HomeParts'
import { TransitBadge } from '@/components/shared/TransitBadge'
import { PlanChecklist } from '@/components/plan/PlanChecklist'
import { GoalChip } from '@/components/calendar/GoalChip'
import { cn } from '@/lib/utils'
import type { AspectType, EphemerisDay, MoonPhaseEvent, Planet, WeekBlueprint, ZodiacSign } from '@/types/blueprint'
import type { CurriculumSessionRow } from '@/types/curriculum'
import type { Tables } from '@/types/database'
import type { EnergyWindow } from '@/lib/planetary/energy-windows'
import { SHORT_DAY_NAMES, getWeekDates } from './utils'
import { PlainTerm, PlainWords } from '@/components/shared/PlainWords'
import { ASPECTS_PLAIN, ORB_PLAIN, TRANSIT_NAME_PLAIN, transitPlain } from '@/lib/plain-words/transits'

type PlanItemRow = Tables<'plan_items'>
type AreaGoalRow = Tables<'area_goals'>

const PLANET_GLYPH: Record<Planet, string> = {
  Sun: '☉',
  Moon: '☾',
  Mercury: '☿',
  Venus: '♀',
  Mars: '♂',
  Jupiter: '♃',
  Saturn: '♄',
  Uranus: '♅',
  Neptune: '♆',
  Pluto: '♇',
}

const ASPECT_GLYPH: Record<AspectType, string> = {
  conjunction: '☌',
  opposition: '☍',
  square: '□',
  trine: '△',
  sextile: '⚹',
}

const ASPECT_TONE: Record<AspectType, string> = {
  conjunction: 'text-almanac-violet-dim',
  opposition: 'text-ember-300',
  square: 'text-ember-300',
  trine: 'text-moss-300',
  sextile: 'text-moss-300',
}

const EXACT_ORB_DEG = 0.5

type PlanetEvent =
  | { kind: 'moon-phase'; date: string; phase: MoonPhaseEvent['phase']; sign: ZodiacSign }
  | { kind: 'station'; date: string; planet: Planet; direction: 'retrograde' | 'direct' }
  | { kind: 'ingress'; date: string; planet: Planet; sign: ZodiacSign }
  | {
      kind: 'aspect'
      date: string
      planet: Planet
      aspect: AspectType
      natalPlanet: Planet
      orb: number
      rangeStart: string
      rangeEnd: string
    }

function nextIso(date: string): string {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + 1)
  return d.toISOString().slice(0, 10)
}

function findAspectRange(
  peakDate: string,
  planet: Planet,
  aspect: AspectType,
  natalPlanet: Planet,
  dayMap: Map<string, EphemerisDay>
): { start: string; end: string } {
  const matches = (date: string) => {
    const day = dayMap.get(date)
    if (!day) return false
    return day.transits.some(
      (t) => t.planet === planet && t.aspect === aspect && t.natalPlanet === natalPlanet
    )
  }

  let start = peakDate
  while (true) {
    const prev = previousIso(start)
    if (!matches(prev)) break
    start = prev
  }

  let end = peakDate
  while (true) {
    const next = nextIso(end)
    if (!matches(next)) break
    end = next
  }

  return { start, end }
}

function formatRange(start: string, end: string, peak: string): string {
  if (start === end) return ''
  const startMonth = Number(start.slice(5, 7))
  const endMonth = Number(end.slice(5, 7))
  const startMD = `${startMonth}/${Number(start.slice(8))}`
  const endMD = `${endMonth}/${Number(end.slice(8))}`
  const peakMD = `${Number(peak.slice(5, 7))}/${Number(peak.slice(8))}`
  return `${startMD} → ${endMD} · exact ${peakMD}`
}

function previousIso(date: string): string {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() - 1)
  return d.toISOString().slice(0, 10)
}

function collectPlanetEvents(weekDates: string[], dayMap: Map<string, EphemerisDay>): PlanetEvent[] {
  const events: PlanetEvent[] = []
  const tightestAspect = new Map<string, { date: string; orb: number; planet: Planet; aspect: AspectType; natalPlanet: Planet }>()

  for (const date of weekDates) {
    const day = dayMap.get(date)
    if (!day) continue
    const prev = dayMap.get(previousIso(date))

    if (day.moonPhaseEvent) {
      events.push({
        kind: 'moon-phase',
        date,
        phase: day.moonPhaseEvent.phase,
        sign: day.moonPhaseEvent.sign,
      })
    }

    if (prev) {
      const prevSet = new Set(prev.retrogrades)
      const currSet = new Set(day.retrogrades)
      for (const planet of day.retrogrades) {
        if (!prevSet.has(planet)) {
          events.push({ kind: 'station', date, planet, direction: 'retrograde' })
        }
      }
      for (const planet of prev.retrogrades) {
        if (!currSet.has(planet)) {
          events.push({ kind: 'station', date, planet, direction: 'direct' })
        }
      }

      if (prev.sun.sign !== day.sun.sign) {
        events.push({ kind: 'ingress', date, planet: 'Sun', sign: day.sun.sign })
      }
    }

    for (const t of day.transits) {
      if (t.orb > EXACT_ORB_DEG) continue
      const key = `${t.planet}-${t.aspect}-${t.natalPlanet}`
      const existing = tightestAspect.get(key)
      if (!existing || t.orb < existing.orb) {
        tightestAspect.set(key, { date, orb: t.orb, planet: t.planet, aspect: t.aspect, natalPlanet: t.natalPlanet })
      }
    }
  }

  for (const peak of tightestAspect.values()) {
    const range = findAspectRange(peak.date, peak.planet, peak.aspect, peak.natalPlanet, dayMap)
    events.push({
      kind: 'aspect',
      date: peak.date,
      planet: peak.planet,
      aspect: peak.aspect,
      natalPlanet: peak.natalPlanet,
      orb: peak.orb,
      rangeStart: range.start,
      rangeEnd: range.end,
    })
  }

  events.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
  return events
}

const ENERGY_STYLES: Record<string, string> = {
  push: 'bg-leather-500/15 text-leather-200 border-[var(--almanac-violet-outline)]',
  rest: 'border-moss-500/30 bg-moss-500/15 text-moss-200',
  reflect: 'border-plum-400/30 bg-plum-400/15 text-plum-300',
  initiate: 'border-ember-400/30 bg-ember-400/15 text-ember-300',
}

const ENERGY_LABELS: Record<string, string> = {
  push: 'Active',
  rest: 'Passive',
  reflect: 'Reflect',
  initiate: 'Initiate',
}

const ENERGY_DOT: Record<string, string> = {
  push: 'bg-leather-400',
  initiate: 'bg-ember-400',
  reflect: 'bg-plum-400',
  rest: 'bg-moss-400',
}

const PHASE_LABELS: Record<string, string> = {
  new: 'New Moon',
  full: 'Full Moon',
  'first-quarter': 'First Quarter',
  'last-quarter': 'Last Quarter',
}

interface WeekViewProps {
  selectedDate: string
  dayMap: Map<string, EphemerisDay>
  weeks: WeekBlueprint[]
  curriculumByDate: Map<string, CurriculumSessionRow[]>
  planItemsByDate?: Map<string, PlanItemRow[]>
  areaGoals?: AreaGoalRow[]
  energyByDate?: Map<string, EnergyWindow>
  today: string
  /** Forecast topic titles covering each date. */
  forecastTitlesByDate?: Map<string, string[]>
}

function findWeekBlueprint(weeks: WeekBlueprint[], weekDates: string[]): WeekBlueprint | null {
  const weekStart = weekDates[0]
  const weekEnd = weekDates[6]
  return weeks.find((week) => week.startDate <= weekEnd && week.endDate >= weekStart) ?? null
}

export function WeekView({
  selectedDate,
  dayMap,
  weeks,
  curriculumByDate,
  planItemsByDate,
  areaGoals = [],
  energyByDate,
  today,
  forecastTitlesByDate,
}: WeekViewProps) {
  const weekDates = getWeekDates(selectedDate)
  const weekBlueprint = findWeekBlueprint(weeks, weekDates)
  const planetEvents = collectPlanetEvents(weekDates, dayMap)
  const weekSessions = weekDates.flatMap((date) =>
    (curriculumByDate.get(date) ?? []).map((session) => ({ ...session, scheduled_for: date }))
  )

  return (
    <div className="space-y-6">
      {weekBlueprint ? (
        <div className="wv-hero ar-hero shell-panel-hero relative space-y-5 overflow-hidden px-7 py-8">
          <Stars seed={weekBlueprint.weekNumber * 19 + 3} count={26} />
          <div aria-hidden className="ih-horizon pointer-events-none absolute inset-x-0 bottom-0 h-px" style={{ background: 'linear-gradient(90deg, transparent, hsl(var(--leather-400) / 0.55), transparent)' }} />
          <div className="relative flex flex-wrap items-center justify-between gap-3">
            <span className="text-[0.8125rem] font-medium text-bone-muted/70">
              Week {weekBlueprint.weekNumber}
            </span>
            <span
              className={cn(
                'rounded-full border px-3 py-1 text-[0.8125rem] font-medium',
                ENERGY_STYLES[weekBlueprint.energyType] ?? 'border-border bg-muted text-muted-foreground'
              )}
            >
              {ENERGY_LABELS[weekBlueprint.energyType] ?? weekBlueprint.energyType}
            </span>
          </div>

          <h2 className="relative font-serif text-3xl leading-snug text-bone md:text-4xl">{weekBlueprint.theme}</h2>
          <p className="relative max-w-3xl text-base leading-8 text-bone-muted">{weekBlueprint.cosmicContext}</p>

          <ul className="relative space-y-2.5">
            {weekBlueprint.intentions.map((intention, i) => (
              <li key={i} className="flex gap-3 text-base text-bone">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-leather-300 shadow-[0_0_8px_hsl(var(--leather-300))]" />
                <span className="leading-7">{intention}</span>
              </li>
            ))}
          </ul>

          {weekBlueprint.goalCategoryFocus.length > 0 && (
            <div className="relative flex flex-wrap gap-2">
              {weekBlueprint.goalCategoryFocus.map((area) => (
                <span
                  key={area}
                  className="rounded-full bg-leather-500/15 px-3 py-1 text-[0.8125rem] text-leather-200 font-semibold"
                  style={{ border: '1px solid var(--almanac-violet-outline)' }}
                >
                  {area}
                </span>
              ))}
            </div>
          )}

          {areaGoals.length > 0 && (
            <div className="relative border-t border-border/60 pt-4">
              <p className="mb-2 text-[0.8125rem] font-medium text-bone-muted/60">
                From your goals
              </p>
              <div className="flex flex-wrap gap-2">
                {areaGoals.map((goal) => {
                  const alreadyAdded = weekDates.some((date) =>
                    (planItemsByDate?.get(date) ?? []).some((item) => item.area_goal_id === goal.id)
                  )
                  return (
                    <GoalChip
                      key={`${goal.id}-${weekDates[0]}`}
                      goal={goal}
                      weekDates={weekDates}
                      defaultDate={selectedDate}
                      alreadyAdded={alreadyAdded}
                    />
                  )
                })}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="shell-panel flex min-h-[120px] items-center justify-center px-6 py-6">
          <p className="text-center text-base text-bone-muted">No blueprint guidance for this week.</p>
        </div>
      )}

      <div className="shell-panel overflow-hidden">
        <div className="border-b border-border/80 px-6 py-5">
          <p className="shell-kicker mb-2">Week view</p>
          <p className="text-base text-bone-muted">
            Daily transits, moon movement, and the week&apos;s blueprint guidance in one lane.
          </p>
        </div>
        <div className="overflow-x-auto">
        <div className="grid min-w-[560px] grid-cols-7 gap-px bg-border/80">
          {weekDates.map((date, i) => {
            const day = dayMap.get(date)
            const curriculumSessions = curriculumByDate.get(date) ?? []
            const character = energyByDate?.get(date)
            const isToday = date === today
            const dayNum = Number.parseInt(date.slice(8), 10)
            const showMonth = i === 0 || dayNum === 1

            return (
              <div
                key={date}
                className={cn(
                  'wv-day flex min-h-[320px] flex-col gap-2 bg-stone-900/90 px-2 py-4',
                  isToday && 'wv-today'
                )}
              >
                <Link
                  href={`/planner?date=${date}`}
                  aria-label={`Open day planner for ${date}`}
                  className="mb-1 block rounded-lg py-1 text-center transition-colors hover:bg-leather-500/10"
                >
                  <div className="text-xs font-medium text-bone-muted/65">
                    {SHORT_DAY_NAMES[i]}
                  </div>
                  <div className={cn('font-serif text-[1.75rem] leading-tight', isToday ? 'text-leather-100' : 'text-bone')}>
                    {dayNum}
                  </div>
                  {showMonth && <div className="text-[11px] text-bone-muted/60">{date.slice(5, 7)}/{date.slice(8)}</div>}
                  <span className="mt-1 block text-xs text-bone-muted/45 font-semibold">Day plan</span>
                </Link>
                {(forecastTitlesByDate?.get(date) ?? []).slice(0, 3).map((title) => (
                  <p key={title} className="line-clamp-2 text-left text-[11px] leading-tight text-leather-200">
                    {title}
                  </p>
                ))}

                {day ? (
                  <div className="flex flex-1 flex-col gap-2">
                    <div className="flex flex-col items-center gap-1">
                      <MoonPhaseIcon phase={day.moon.lunarPhase} size={28} />
                      <span className="text-center text-[11px] leading-tight text-bone-muted">
                        {day.moon.degree.toFixed(0)}° <span className="text-bone-muted/80">{day.moon.sign.slice(0, 3)}</span>
                      </span>
                    </div>

                    <div className="text-center text-[11px] leading-tight text-bone-muted/75">
                      Sun {day.sun.degree.toFixed(0)}° <span className="text-bone-muted/90">{day.sun.sign.slice(0, 3)}</span>
                    </div>

                    {character ? (
                      <div
                        title={character.reason}
                        className="flex items-center justify-center gap-1.5 text-xs text-bone-muted/70 font-semibold"
                      >
                        <span
                          className={cn(
                            'h-1.5 w-1.5 shrink-0 rounded-full',
                            ENERGY_DOT[character.energyType] ?? 'bg-bone-muted'
                          )}
                        />
                        <span>{character.label}</span>
                      </div>
                    ) : null}

                    {day.retrogrades.length > 0 && (
                      <div className="flex flex-wrap justify-center gap-1">
                        {day.retrogrades.slice(0, 3).map((planet) => (
                          <span key={planet} title={`${planet} retrograde`} className="text-[10px] font-medium leading-none text-plum-300">
                            {planet.slice(0, 2)}Rx
                          </span>
                        ))}
                      </div>
                    )}

                    {day.transits.length > 0 && (
                      <div className="mt-auto flex flex-wrap justify-center gap-1 pt-1.5">
                        {day.transits.slice(0, 2).map((t, ti) => (
                          <TransitBadge key={ti} transit={t} size="sm" />
                        ))}
                        {day.transits.length > 2 && <span className="self-center text-[10px] text-bone-muted">+{day.transits.length - 2}</span>}
                      </div>
                    )}

                  </div>
                ) : (
                  <div className="flex flex-1 items-center justify-center">
                    <span className="text-center text-xs text-bone-muted/30">Sky data pending</span>
                  </div>
                )}
                <div className="mt-1 border-t border-border/50 pt-2">
                  <PlanChecklist
                    key={`${date}-${(planItemsByDate?.get(date) ?? []).map((item) => item.id).join(',')}-${curriculumSessions
                      .map((session) => session.id)
                      .join(',')}`}
                    date={date}
                    manualItems={planItemsByDate?.get(date) ?? []}
                    curriculumSessions={curriculumSessions}
                    variant="compact"
                  />
                </div>
              </div>
            )
          })}
        </div>
        </div>
      </div>

      {(planetEvents.length > 0 || weekSessions.length > 0) && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {planetEvents.length > 0 && (
            <div className="shell-panel space-y-3 px-6 py-6">
              <span className="text-[0.8125rem] font-medium text-bone-muted/65">Planet events</span>
              <ul className="space-y-3">
                {planetEvents.map((evt, i) => {
                  let icon: React.ReactNode
                  let label: React.ReactNode

                  if (evt.kind === 'moon-phase') {
                    icon = <MoonPhaseIcon phase={evt.phase} size={22} />
                    label = (
                      <>
                        {PHASE_LABELS[evt.phase] ?? evt.phase} in {evt.sign}
                      </>
                    )
                  } else if (evt.kind === 'station') {
                    icon = (
                      <span className="inline-flex h-[22px] w-[22px] items-center justify-center text-lg text-plum-300">
                        {PLANET_GLYPH[evt.planet]}
                      </span>
                    )
                    label = (
                      <>
                        {evt.planet} stations {evt.direction === 'retrograde' ? 'retrograde' : 'direct'}
                      </>
                    )
                  } else if (evt.kind === 'ingress') {
                    icon = (
                      <span className="inline-flex h-[22px] w-[22px] items-center justify-center text-lg text-leather-200">
                        {PLANET_GLYPH[evt.planet]}
                      </span>
                    )
                    label = (
                      <>
                        {evt.planet} enters {evt.sign}
                      </>
                    )
                  } else {
                    icon = (
                      <span className="inline-flex items-center gap-1 text-base">
                        <span className="text-bone">{PLANET_GLYPH[evt.planet]}</span>
                        <span className={ASPECT_TONE[evt.aspect]}>
                          {ASPECT_GLYPH[evt.aspect]}
                        </span>
                        <span className="text-bone">{PLANET_GLYPH[evt.natalPlanet]}</span>
                      </span>
                    )
                    const rangeText = formatRange(evt.rangeStart, evt.rangeEnd, evt.date)
                    label = (
                      <span className="flex flex-col">
                        <span className="text-bone">
                          {evt.planet} {evt.aspect} natal {evt.natalPlanet}
                          <span className="ml-2 text-xs text-bone-muted/70">{evt.orb.toFixed(2)}°</span>
                        </span>
                        {rangeText ? (
                          <span className="text-xs tabular-nums text-bone-muted/65">{rangeText}</span>
                        ) : null}
                      </span>
                    )
                  }

                  const rightLabel =
                    evt.kind === 'aspect' && evt.rangeStart !== evt.rangeEnd
                      ? `${evt.rangeStart.slice(5)} → ${evt.rangeEnd.slice(5)}`
                      : evt.date.slice(5)

                  return (
                    <li key={`${evt.kind}-${evt.date}-${i}`} className="flex items-start gap-3 text-base">
                      <span className="mt-0.5">{icon}</span>
                      <span className="flex-1 text-bone">{label}</span>
                      <span className="mt-0.5 shrink-0 text-sm tabular-nums text-bone-muted">{rightLabel}</span>
                    </li>
                  )
                })}
              </ul>
              <PlainWords className="pt-1">
                <p style={{ margin: 0 }}>{TRANSIT_NAME_PLAIN}</p>
                <p style={{ margin: 0 }}>{ASPECTS_PLAIN}</p>
                <p style={{ margin: 0 }}>
                  {ORB_PLAIN} The dates beside a transit are the days it is in range.
                </p>
                {planetEvents.some((e) => e.kind === 'station') ? (
                  <PlainTerm term="Stations">
                    A planet stations when it seems to stand still in the sky before changing
                    direction. Retrograde means it appears to move backwards from where we stand:
                    a time that suits reviewing and revisiting more than starting fresh. Direct
                    means it is moving forwards again.
                  </PlainTerm>
                ) : null}
                {planetEvents.some((e) => e.kind === 'ingress') ? (
                  <PlainTerm term="Enters a sign">
                    The planet moves into a new zodiac sign, which changes the tone of what it
                    brings for the weeks or months it stays there.
                  </PlainTerm>
                ) : null}
                {planetEvents.flatMap((e) =>
                  e.kind === 'aspect'
                    ? [
                        <PlainTerm
                          key={`${e.planet}-${e.aspect}-${e.natalPlanet}-${e.date}`}
                          term={`${e.planet} ${e.aspect} natal ${e.natalPlanet}`}
                        >
                          {transitPlain(e)}
                        </PlainTerm>,
                      ]
                    : [],
                )}
              </PlainWords>
            </div>
          )}

          {weekSessions.length > 0 && (
            <div className="shell-panel space-y-3 px-6 py-6">
              <span className="text-[0.8125rem] font-medium text-bone-muted/65">Curriculum sessions</span>
              <ul className="space-y-3">
                {weekSessions.map((session) => (
                  <li key={session.id} className="rounded-xl border border-leather-400/25 bg-leather-500/10 px-4 py-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-base font-semibold text-bone">{session.title}</p>
                        <p className="mt-1 text-[0.8125rem] text-leather-200 font-semibold">
                          {session.curriculum_title}
                        </p>
                      </div>
                      <span className="shrink-0 text-xs tabular-nums text-bone-muted">
                        {session.scheduled_for.slice(5)} · {session.estimated_minutes}m
                      </span>
                    </div>
                    {session.description ? (
                      <p className="mt-2 text-sm leading-6 text-bone-muted">{session.description}</p>
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
