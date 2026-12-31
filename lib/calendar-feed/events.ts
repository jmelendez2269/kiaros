/**
 * Collect feed events from sky cycles, moon phases, Blueprint rest weeks and
 * optional planner items. Pure besides the dates passed in.
 */
import { BRAND } from '@/lib/brand'
import { addDays } from '@/lib/sky-cycles/detect'
import type { SkyCycle } from '@/lib/sky-cycles/types'
import type { MoonPhaseEvent, WeekBlueprint } from '@/types/blueprint'
import {
  MAX_ALARMS_PER_MONTH,
  MAX_EVENTS,
  MAX_PLANNER_ITEMS,
  localDateFromUtc,
  overlapsWindow,
  type CalendarFeedSettings,
  type FeedEvent,
} from './model'

export interface PlannerItemInput {
  id: string
  item_date: string
  title: string
  start_minute: number | null
}

export interface RestPeriodInput {
  startDate: string
  endDate: string
  reason: string
}

const CALCULATED = `${BRAND.product} calculated this date from the sky.`
const FROM_BLUEPRINT = `From your ${BRAND.product} Blueprint.`
const FROM_PLANNER = `From your ${BRAND.product} planner.`

function clip(text: string, max: number): string {
  const trimmed = text.replace(/\s+/g, ' ').trim()
  return trimmed.length <= max ? trimmed : `${trimmed.slice(0, max - 1)}.`
}

function inWindow(day: string, from: string, to: string): boolean {
  return day >= from && day <= to
}

/**
 * A station is found in the two days before `keyDate`, and a time zone can
 * shift that local day by one. Skip the hourly search when even that span
 * cannot land inside the feed window.
 */
export function stationKeyDateMayAffectWindow(keyDate: string, from: string, to: string): boolean {
  return keyDate >= addDays(from, -1) && keyDate <= addDays(to, 3)
}

/** Remember station days for the life of the process. Time zone is part of the key. */
export function cachedStationDay(
  timeZone: string,
  resolve: (planet: NonNullable<SkyCycle['planet']>, keyDate: string) => string,
  cache: Map<string, string> = STATION_DAY_CACHE,
): (planet: NonNullable<SkyCycle['planet']>, keyDate: string) => string {
  return (planet, keyDate) => {
    const key = `${timeZone}|${planet}|${keyDate}`
    const hit = cache.get(key)
    if (hit) return hit
    const day = resolve(planet, keyDate)
    cache.set(key, day)
    return day
  }
}

const STATION_DAY_CACHE = new Map<string, string>()

function moonEvents(
  phases: MoonPhaseEvent[],
  timeZone: string,
  from: string,
  to: string,
): FeedEvent[] {
  const events: FeedEvent[] = []
  for (const phase of phases) {
    if (phase.phase !== 'new' && phase.phase !== 'full') continue
    const day = localDateFromUtc(phase.date, phase.time, timeZone)
    if (!inWindow(day, from, to)) continue
    const name = phase.phase === 'new' ? 'New moon' : 'Full moon'
    events.push({
      uid: `moon-${phase.phase}-${phase.date}@kairos`,
      kind: 'moon',
      startDate: day,
      endDate: day,
      summary: `${name} in ${phase.sign}`,
      description: CALCULATED,
      significance: 1,
    })
  }
  return events
}

function eclipseEvents(cycles: SkyCycle[], from: string, to: string): FeedEvent[] {
  const events: FeedEvent[] = []
  for (const cycle of cycles) {
    if (cycle.kind !== 'eclipse') continue
    for (let i = 0; i < cycle.keyDates.length; i++) {
      const day = cycle.keyDates[i]
      if (!inWindow(day, from, to)) continue
      const type = i % 2 === 0
        ? cycle.eclipseType
        : cycle.eclipseType === 'solar' ? 'lunar' : 'solar'
      const name = type === 'solar' ? 'Solar eclipse' : type === 'lunar' ? 'Lunar eclipse' : 'Eclipse'
      const sign = i === 0 && cycle.sign ? ` in ${cycle.sign}` : ''
      events.push({
        uid: `eclipse-${day}@kairos`,
        kind: 'eclipse',
        startDate: day,
        endDate: day,
        summary: `${name}${sign}`,
        description: `${CALCULATED} ${cycle.subtitle}`.trim(),
        significance: 4,
      })
    }
  }
  return events
}

function stationEvents(
  cycles: SkyCycle[],
  stationDay: (planet: NonNullable<SkyCycle['planet']>, keyDate: string) => string,
  from: string,
  to: string,
): FeedEvent[] {
  const events: FeedEvent[] = []
  for (const cycle of cycles) {
    if (cycle.kind !== 'retrograde' || !cycle.planet) continue
    const pairs: Array<{ keyDate: string; moment: 'retrograde' | 'direct' }> = [
      { keyDate: cycle.startDate, moment: 'retrograde' },
      { keyDate: cycle.endDate, moment: 'direct' },
    ]
    for (const pair of pairs) {
      if (!stationKeyDateMayAffectWindow(pair.keyDate, from, to)) continue
      const day = stationDay(cycle.planet, pair.keyDate)
      if (!inWindow(day, from, to)) continue
      events.push({
        uid: `station-${cycle.planet}-${pair.moment}-${pair.keyDate}@kairos`,
        kind: 'station',
        startDate: day,
        endDate: day,
        summary: `${cycle.planet} turns ${pair.moment}`,
        description: CALCULATED,
        significance: 3,
      })
    }
  }
  return events
}

function personalTransitEvents(cycles: SkyCycle[], from: string, to: string): FeedEvent[] {
  const events: FeedEvent[] = []
  for (const cycle of cycles) {
    if (cycle.kind !== 'personal_transit') continue
    const days = cycle.keyDates.length > 0 ? cycle.keyDates : [cycle.startDate]
    for (const day of days) {
      if (!inWindow(day, from, to)) continue
      events.push({
        uid: `transit-${cycle.id}-${day}@kairos`,
        kind: 'personal_transit',
        startDate: day,
        endDate: day,
        summary: cycle.title,
        description: `${CALCULATED} This is a transit to your own chart. ${cycle.subtitle}`.trim(),
        significance: 3,
      })
    }
  }
  return events
}

function restWeekEvents(
  weeks: WeekBlueprint[],
  restPeriods: RestPeriodInput[],
  from: string,
  to: string,
): FeedEvent[] {
  const events: FeedEvent[] = []
  const restWeeks = weeks.filter((week) => week.energyType === 'rest')
  if (restWeeks.length > 0) {
    for (const week of restWeeks) {
      if (!overlapsWindow(week.startDate, week.endDate, from, to)) continue
      const start = week.startDate < from ? from : week.startDate
      const end = week.endDate > to ? to : week.endDate
      events.push({
        uid: `rest-week-${week.weekNumber}-${week.startDate}@kairos`,
        kind: 'rest_week',
        startDate: start,
        endDate: end,
        summary: week.theme ? `Rest week: ${clip(week.theme, 60)}` : 'Rest week',
        description: FROM_BLUEPRINT,
        significance: 0,
      })
    }
    return events
  }
  for (const period of restPeriods) {
    if (!period.startDate || !period.endDate) continue
    if (!overlapsWindow(period.startDate, period.endDate, from, to)) continue
    const start = period.startDate < from ? from : period.startDate
    const end = period.endDate > to ? to : period.endDate
    events.push({
      uid: `rest-period-${period.startDate}-${period.endDate}@kairos`,
      kind: 'rest_week',
      startDate: start,
      endDate: end,
      summary: period.reason ? `Rest: ${clip(period.reason, 60)}` : 'Rest period',
      description: FROM_BLUEPRINT,
      significance: 0,
    })
  }
  return events
}

function plannerEvents(items: PlannerItemInput[], from: string, to: string): FeedEvent[] {
  const events: FeedEvent[] = []
  for (const item of items.slice(0, MAX_PLANNER_ITEMS)) {
    if (!inWindow(item.item_date, from, to)) continue
    const time =
      item.start_minute != null && item.start_minute >= 0
        ? ` Starts at ${String(Math.floor(item.start_minute / 60)).padStart(2, '0')}:${String(item.start_minute % 60).padStart(2, '0')}.`
        : ''
    events.push({
      uid: `planner-${item.id}@kairos`,
      kind: 'planner',
      startDate: item.item_date,
      endDate: item.item_date,
      summary: clip(item.title, 80) || 'Planner item',
      description: `${FROM_PLANNER}${time}`,
      significance: 0,
    })
  }
  return events
}

export function collectFeedEvents(input: {
  settings: Pick<
    CalendarFeedSettings,
    | 'include_personal_transits'
    | 'include_moons'
    | 'include_eclipses_stations'
    | 'include_rest_weeks'
    | 'include_planner_items'
  >
  timeZone: string
  from: string
  to: string
  collective: SkyCycle[]
  personal: SkyCycle[]
  moons: MoonPhaseEvent[]
  weeks: WeekBlueprint[]
  restPeriods: RestPeriodInput[]
  plannerItems: PlannerItemInput[]
  stationDay: (planet: NonNullable<SkyCycle['planet']>, keyDate: string) => string
}): FeedEvent[] {
  const events: FeedEvent[] = []
  if (input.settings.include_personal_transits) {
    events.push(...personalTransitEvents(input.personal, input.from, input.to))
  }
  if (input.settings.include_moons) {
    events.push(...moonEvents(input.moons, input.timeZone, input.from, input.to))
  }
  if (input.settings.include_eclipses_stations) {
    events.push(...eclipseEvents(input.collective, input.from, input.to))
    events.push(...stationEvents(
      input.collective,
      cachedStationDay(input.timeZone, input.stationDay),
      input.from,
      input.to,
    ))
  }
  if (input.settings.include_rest_weeks) {
    events.push(...restWeekEvents(input.weeks, input.restPeriods, input.from, input.to))
  }
  if (input.settings.include_planner_items) {
    events.push(...plannerEvents(input.plannerItems, input.from, input.to))
  }

  events.sort((a, b) => a.startDate.localeCompare(b.startDate) || a.uid.localeCompare(b.uid))
  return events.slice(0, MAX_EVENTS)
}

/** Pick at most MAX_ALARMS_PER_MONTH of the most significant events in each month. */
export function alarmUidsFor(events: FeedEvent[], remindersOn: boolean): Set<string> {
  const chosen = new Set<string>()
  if (!remindersOn) return chosen
  const byMonth = new Map<string, FeedEvent[]>()
  for (const event of events) {
    if (event.significance <= 0) continue
    const month = event.startDate.slice(0, 7)
    const list = byMonth.get(month) ?? []
    list.push(event)
    byMonth.set(month, list)
  }
  for (const list of byMonth.values()) {
    list.sort((a, b) => b.significance - a.significance || a.startDate.localeCompare(b.startDate) || a.uid.localeCompare(b.uid))
    for (const event of list.slice(0, MAX_ALARMS_PER_MONTH)) chosen.add(event.uid)
  }
  return chosen
}

export function rollingWindow(today: string, back: number, ahead: number): { from: string; to: string } {
  return { from: addDays(today, -back), to: addDays(today, ahead) }
}

export function nextReminderEvent(events: FeedEvent[], alarmUids: ReadonlySet<string>, today: string): FeedEvent | null {
  return events.find((event) => alarmUids.has(event.uid) && event.startDate >= today) ?? null
}
