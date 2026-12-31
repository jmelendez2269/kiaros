import 'server-only'

import { createAdminSupabase } from '@/lib/supabase/admin'
import { loadBlueprintForYear } from '@/lib/blueprint/load'
import { getMoonPhasesForYear } from '@/lib/ephemeris/astronomia-adapter'
import { resolvePlannerLocation } from '@/lib/planner/resolve-planner-location'
import { collectiveCycles, personalCyclesBetween } from '@/lib/sky-cycles/load'
import { stationDayIn } from '@/lib/sky-cycles/station'
import { resolveTodayDateISO } from '@/lib/today/mock-today-date'
import type { NatalChart, WeekBlueprint } from '@/types/blueprint'
import { alarmUidsFor, cachedStationDay, collectFeedEvents, nextReminderEvent, rollingWindow } from './events'
import { buildCalendarIcs } from './ics'
import {
  SETTINGS_COLUMNS,
  WINDOW_DAYS_AHEAD,
  WINDOW_DAYS_BACK,
  parseFeedToken,
  type CalendarFeedSettings,
  type FeedEvent,
} from './model'
import { profileHasCalendarFeedPlan } from './planner-access'
import { hashFeedToken } from './token'

function isNatalChart(value: unknown): value is NatalChart {
  if (!value || typeof value !== 'object') return false
  const chart = value as Partial<NatalChart>
  return typeof chart.sun?.longitude === 'number' && typeof chart.moon?.longitude === 'number'
}

async function loadBlueprintWeeks(userId: string, from: string, to: string): Promise<{
  weeks: WeekBlueprint[]
  restPeriods: Array<{ startDate: string; endDate: string; reason: string }>
}> {
  const years = Array.from(new Set([Number(from.slice(0, 4)), Number(to.slice(0, 4))]))
  const weeks: WeekBlueprint[] = []
  const restPeriods: Array<{ startDate: string; endDate: string; reason: string }> = []
  for (const year of years) {
    const loaded = await loadBlueprintForYear(userId, year, false)
    if (!loaded) continue
    weeks.push(...loaded.blueprint.weeks)
    restPeriods.push(...loaded.blueprint.restPeriods)
  }
  return { weeks, restPeriods }
}

type ActiveFeed = CalendarFeedSettings & { user_id: string }

async function loadActiveFeed(rawToken: string): Promise<ActiveFeed | null> {
  const token = parseFeedToken(rawToken)
  if (!token) return null

  const admin = createAdminSupabase()
  const tokenHash = hashFeedToken(token)
  const { data: feed, error: feedError } = await admin
    .from('calendar_feeds')
    .select(`user_id, ${SETTINGS_COLUMNS}`)
    .eq('token_hash', tokenHash)
    .maybeSingle()

  if (feedError) {
    console.error('[calendar-feed] lookup', feedError.message)
    return null
  }
  if (!feed || feed.enabled !== true) return null

  const userId = feed.user_id as string
  if (!(await profileHasCalendarFeedPlan(userId))) return null
  return feed as ActiveFeed
}

/** Token, enabled flag and planner access only. Does not build the calendar. */
export async function probeFeedForToken(rawToken: string): Promise<{ status: 200 } | { status: 404 }> {
  const feed = await loadActiveFeed(rawToken)
  return feed ? { status: 200 } : { status: 404 }
}

async function assembleMemberFeed(userId: string, settings: CalendarFeedSettings): Promise<
  | { status: 200; events: FeedEvent[]; timeZone: string; today: string }
  | { status: 404 }
> {
  const admin = createAdminSupabase()
  const { data: profile, error: profileError } = await admin
    .from('user_profiles')
    .select('id, natal_chart, birth_lat, birth_lng, birth_tz, planner_lat, planner_lng, planner_tz')
    .eq('id', userId)
    .maybeSingle()
  if (profileError || !profile) return { status: 404 }

  const { timeZone } = resolvePlannerLocation(profile)
  const today = resolveTodayDateISO({ timeZone })
  const { from, to } = rollingWindow(today, WINDOW_DAYS_BACK, WINDOW_DAYS_AHEAD)
  const chart = isNatalChart(profile.natal_chart) ? profile.natal_chart : null

  const years = Array.from(new Set([Number(from.slice(0, 4)), Number(to.slice(0, 4)), Number(today.slice(0, 4))]))
  const moons = years.flatMap((year) => getMoonPhasesForYear(year))
  const collective = collectiveCycles()
  const personal = chart ? personalCyclesBetween(chart, from, to) : []
  const blueprint = settings.include_rest_weeks ? await loadBlueprintWeeks(userId, from, to) : { weeks: [], restPeriods: [] }

  let plannerItems: Array<{ id: string; item_date: string; title: string; start_minute: number | null }> = []
  if (settings.include_planner_items) {
    const { data, error } = await admin
      .from('plan_items')
      .select('id, item_date, title, start_minute')
      .eq('user_id', userId)
      .gte('item_date', from)
      .lte('item_date', to)
      .order('item_date', { ascending: true })
      .limit(120)
    if (error) console.error('[calendar-feed] planner', error.message)
    else plannerItems = (data ?? []) as typeof plannerItems
  }

  const events = collectFeedEvents({
    settings,
    timeZone,
    from,
    to,
    collective,
    personal,
    moons,
    weeks: blueprint.weeks,
    restPeriods: blueprint.restPeriods,
    plannerItems,
    stationDay: cachedStationDay(timeZone, stationDayIn(timeZone)),
  })
  return { status: 200, events, timeZone, today }
}

export async function renderFeedForToken(rawToken: string): Promise<
  | { status: 200; body: string; timeZone: string }
  | { status: 404 }
> {
  const feed = await loadActiveFeed(rawToken)
  if (!feed) return { status: 404 }

  const assembled = await assembleMemberFeed(feed.user_id, feed)
  if (assembled.status !== 200) return { status: 404 }

  const body = buildCalendarIcs({
    events: assembled.events,
    alarmUids: alarmUidsFor(assembled.events, feed.include_reminders),
    timeZone: assembled.timeZone,
    stamp: new Date(),
  })
  return { status: 200, body, timeZone: assembled.timeZone }
}

/** One upcoming marked day, with its alarm, for a member who is signed in. */
export async function renderReminderFileForProfile(profileId: string): Promise<
  | { status: 200; body: string; filename: string }
  | { status: 404 }
  | { status: 409; error: string }
> {
  if (!(await profileHasCalendarFeedPlan(profileId))) return { status: 404 }

  const admin = createAdminSupabase()
  const { data: feed, error } = await admin
    .from('calendar_feeds')
    .select(SETTINGS_COLUMNS)
    .eq('user_id', profileId)
    .maybeSingle()
  if (error) {
    console.error('[calendar-feed] reminder lookup', error.message)
    return { status: 404 }
  }
  if (!feed || feed.enabled !== true) return { status: 404 }
  const settings = feed as CalendarFeedSettings
  if (!settings.include_reminders) {
    return { status: 409, error: 'Turn gentle reminders on before downloading a reminder file.' }
  }

  const assembled = await assembleMemberFeed(profileId, settings)
  if (assembled.status !== 200) return { status: 404 }

  const alarmUids = alarmUidsFor(assembled.events, true)
  const event = nextReminderEvent(assembled.events, alarmUids, assembled.today)
  if (!event) return { status: 409, error: 'There is no marked day ahead to put in a reminder file.' }

  const body = buildCalendarIcs({
    events: [event],
    alarmUids: new Set([event.uid]),
    timeZone: assembled.timeZone,
    stamp: new Date(),
  })
  return { status: 200, body, filename: 'kairos-reminder.ics' }
}
