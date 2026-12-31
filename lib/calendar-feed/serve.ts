import 'server-only'

import { createAdminSupabase } from '@/lib/supabase/admin'
import { loadBlueprintForYear } from '@/lib/blueprint/load'
import {
  extractStripeOrderIds,
  loadOrderSubscriptionMap,
  resolveUserAccess,
  type ProductEntitlementRecord,
} from '@/lib/commerce/entitlements'
import { getMoonPhasesForYear } from '@/lib/ephemeris/astronomia-adapter'
import { resolvePlannerLocation } from '@/lib/planner/resolve-planner-location'
import { collectiveCycles, personalCyclesBetween } from '@/lib/sky-cycles/load'
import { stationDayIn } from '@/lib/sky-cycles/station'
import { resolveTodayDateISO } from '@/lib/today/mock-today-date'
import type { NatalChart, WeekBlueprint } from '@/types/blueprint'
import { alarmUidsFor, collectFeedEvents, rollingWindow } from './events'
import { buildCalendarIcs } from './ics'
import {
  SETTINGS_COLUMNS,
  WINDOW_DAYS_AHEAD,
  WINDOW_DAYS_BACK,
  parseFeedToken,
  type CalendarFeedSettings,
} from './model'
import { hashFeedToken } from './token'

const ENTITLEMENT_SELECT =
  'id, user_id, source, source_order_id, product_tier, planner_year, oracle_enabled, starts_at, ends_at, status, created_at, access_plan'

function isNatalChart(value: unknown): value is NatalChart {
  if (!value || typeof value !== 'object') return false
  const chart = value as Partial<NatalChart>
  return typeof chart.sun?.longitude === 'number' && typeof chart.moon?.longitude === 'number'
}

async function plannerAccessActive(userId: string): Promise<boolean> {
  const admin = createAdminSupabase()
  const { data: entitlements, error } = await admin
    .from('product_entitlements')
    .select(ENTITLEMENT_SELECT)
    .eq('user_id', userId)
    .neq('status', 'revoked')
  if (error) {
    console.error('[calendar-feed] entitlements', error.message)
    return false
  }
  const orderIds = extractStripeOrderIds(entitlements ?? [])
  const subscriptionMap = await loadOrderSubscriptionMap(admin, orderIds, { userId })
  return resolveUserAccess(
    (entitlements ?? []) as ProductEntitlementRecord[],
    undefined,
    undefined,
    subscriptionMap,
  ).hasPlannerAccess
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

export async function renderFeedForToken(rawToken: string): Promise<
  | { status: 200; body: string; timeZone: string }
  | { status: 404 }
> {
  const token = parseFeedToken(rawToken)
  if (!token) return { status: 404 }

  const admin = createAdminSupabase()
  const tokenHash = hashFeedToken(token)
  const { data: feed, error: feedError } = await admin
    .from('calendar_feeds')
    .select(`user_id, ${SETTINGS_COLUMNS}`)
    .eq('token_hash', tokenHash)
    .maybeSingle()

  if (feedError) {
    console.error('[calendar-feed] lookup', feedError.message)
    return { status: 404 }
  }
  if (!feed || feed.enabled !== true) return { status: 404 }

  const userId = feed.user_id as string
  if (!(await plannerAccessActive(userId))) return { status: 404 }

  const { data: profile, error: profileError } = await admin
    .from('user_profiles')
    .select('id, natal_chart, birth_lat, birth_lng, birth_tz, planner_lat, planner_lng, planner_tz')
    .eq('id', userId)
    .maybeSingle()
  if (profileError || !profile) return { status: 404 }

  const { timeZone } = resolvePlannerLocation(profile)
  const today = resolveTodayDateISO({ timeZone })
  const { from, to } = rollingWindow(today, WINDOW_DAYS_BACK, WINDOW_DAYS_AHEAD)

  const settings = feed as CalendarFeedSettings & { user_id: string }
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
    stationDay: stationDayIn(timeZone),
  })

  const body = buildCalendarIcs({
    events,
    alarmUids: alarmUidsFor(events, settings.include_reminders),
    timeZone,
    stamp: new Date(),
  })
  return { status: 200, body, timeZone }
}
