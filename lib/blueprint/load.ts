import 'server-only'

import { createAdminSupabase } from '@/lib/supabase/admin'
import { cache } from 'react'
import type { BlueprintOutput, HouseSystem, MoonPhase, Tradition } from '@/types/blueprint'
import type { Json } from '@/types/database'
import type { ArcPeriod } from '@/components/year/PushRestRibbon'
import { sanitizePushRestArc } from '@/lib/year/push-rest-arc'
import { getPlannerYearWithOverride } from '@/lib/commerce/planner-year'
import { isMonthlyBlueprintWindowEnabled } from '@/lib/feature-flags'
import {
  getBlueprintYearCapability,
  type BlueprintYearCapability,
} from '@/lib/commerce/capabilities'
import {
  resolveUserAccess,
  loadOrderSubscriptionMap,
  extractStripeOrderIds,
  type ProductEntitlementRecord,
} from '@/lib/commerce/entitlements'
import {
  projectBlueprintForAccess,
  projectPushRestArcForAccess,
} from '@/lib/blueprint/access-projection'

function asStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []
}

function asArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : []
}

function sanitizePeriodRanges(value: unknown): BlueprintOutput['pushPeriods'] {
  return asArray<Record<string, unknown>>(value).map((item) => ({
    startDate: typeof item.startDate === 'string' ? item.startDate : '',
    endDate: typeof item.endDate === 'string' ? item.endDate : '',
    reason: typeof item.reason === 'string' ? item.reason : '',
  }))
}

function sanitizeMoonPhase(value: unknown): MoonPhase {
  return value === 'new' || value === 'first-quarter' || value === 'full' || value === 'last-quarter'
    ? value
    : 'new'
}

function sanitizeMonths(value: unknown): BlueprintOutput['months'] {
  return asArray<Record<string, unknown>>(value).map((item, index) => ({
    month: typeof item.month === 'number' ? item.month : index + 1,
    name: typeof item.name === 'string' ? item.name : `Month ${index + 1}`,
    theme: typeof item.theme === 'string' ? item.theme : '',
    intentions: asStringArray(item.intentions),
    keyTransits: asStringArray(item.keyTransits),
    moonPhases: asArray<Record<string, unknown>>(item.moonPhases).map((phase) => ({
      phase: sanitizeMoonPhase(phase.phase),
      date: typeof phase.date === 'string' ? phase.date : '',
      significance: typeof phase.significance === 'string' ? phase.significance : '',
    })),
    energyArc: typeof item.energyArc === 'string' ? item.energyArc : '',
  }))
}

function sanitizeQuarters(value: unknown): BlueprintOutput['quarters'] {
  return asArray<Record<string, unknown>>(value).map((item, index) => ({
    quarter: typeof item.quarter === 'number' ? item.quarter : index + 1,
    theme: typeof item.theme === 'string' ? item.theme : `Quarter ${index + 1}`,
    intention: typeof item.intention === 'string' ? item.intention : '',
    focusAreas: asStringArray(item.focusAreas),
    cosmicHighlights: asStringArray(item.cosmicHighlights),
    pushPeriods: sanitizePeriodRanges(item.pushPeriods),
    restPeriods: sanitizePeriodRanges(item.restPeriods),
  }))
}

function sanitizeWeeks(value: unknown): BlueprintOutput['weeks'] {
  return asArray<Record<string, unknown>>(value).map((item, index) => ({
    weekNumber: typeof item.weekNumber === 'number' ? item.weekNumber : index + 1,
    startDate: typeof item.startDate === 'string' ? item.startDate : '',
    endDate: typeof item.endDate === 'string' ? item.endDate : '',
    theme: typeof item.theme === 'string' ? item.theme : '',
    intentions: asStringArray(item.intentions),
    energyType:
      item.energyType === 'push' ||
      item.energyType === 'rest' ||
      item.energyType === 'reflect' ||
      item.energyType === 'initiate'
        ? item.energyType
        : 'reflect',
    cosmicContext: typeof item.cosmicContext === 'string' ? item.cosmicContext : '',
    goalCategoryFocus: asStringArray(item.goalCategoryFocus),
  }))
}

export interface LoadedBlueprint {
  access: BlueprintYearCapability
  blueprint: BlueprintOutput
  blueprintId: string
  houseSystem: HouseSystem | null
  planYear: number
  /** Authored push/rest/edit arc; null when the column is empty (UI falls back to deriving). */
  pushRestArc: ArcPeriod[] | null
  tradition: Tradition | null
}

export function toBlueprintPromptRecord(loaded: LoadedBlueprint | null): {
  year_theme: string | null
  year_summary: string | null
  quarters: Json
  months: Json
  weeks: Json
} | null {
  if (!loaded) return null

  return {
    year_theme: loaded.blueprint.yearTheme,
    year_summary: loaded.blueprint.yearSummary,
    quarters: loaded.blueprint.quarters as unknown as Json,
    months: loaded.blueprint.months as unknown as Json,
    weeks: loaded.blueprint.weeks as unknown as Json,
  }
}

async function loadBlueprintForYearUncached(
  supabaseUserId: string,
  planYear: number,
  isAdmin: boolean,
  /** Capability date; defaults to now. Previews pass their mock day. */
  asOf?: Date | string,
): Promise<LoadedBlueprint | null> {
  const admin = createAdminSupabase()

  const blueprintQuery = admin
      .from('blueprints')
      .select(
        'id, plan_year, year_theme, year_summary, quarters, months, weeks, push_periods, rest_periods, push_rest_arc, tradition, house_system'
      )
      .eq('user_id', supabaseUserId)
      .eq('plan_year', planYear)
      .eq('status', 'ready')
      .order('version', { ascending: false })
      .limit(1)
      .maybeSingle()

  const [blueprintResult, entitlementResult] = await Promise.all([
    blueprintQuery,
    isMonthlyBlueprintWindowEnabled() && !isAdmin
      ? admin
          .from('product_entitlements')
          .select(
            'id, user_id, source, source_order_id, product_tier, planner_year, oracle_enabled, starts_at, ends_at, status, created_at, access_plan'
          )
          .eq('user_id', supabaseUserId)
          .neq('status', 'revoked')
      : Promise.resolve({ data: [] as ProductEntitlementRecord[], error: null }),
  ])

  const { data: row, error: blueprintError } = blueprintResult
  if (blueprintError) {
    console.error('[blueprint-load] Blueprint query failed:', blueprintError.message)
    return null
  }

  if (!row) return null

  let access: BlueprintYearCapability = { access: 'full', windowEnd: null, windowStart: null }
  if (isMonthlyBlueprintWindowEnabled() && !isAdmin) {
    if (entitlementResult.error) {
      console.error('[blueprint-load] Entitlement query failed:', entitlementResult.error.message)
      return null
    }
    const orderIds = extractStripeOrderIds(entitlementResult.data ?? []);
    const subscriptionMap = await loadOrderSubscriptionMap(admin, orderIds, { userId: supabaseUserId });
    
    const capabilities = resolveUserAccess(
      (entitlementResult.data ?? []) as ProductEntitlementRecord[],
      asOf,
      undefined,
      subscriptionMap
    ).capabilities
    access = getBlueprintYearCapability(capabilities, row.plan_year)
  }

  const rawBlueprint: BlueprintOutput = {
    yearTheme: row.year_theme ?? '',
    yearSummary: row.year_summary ?? '',
    quarters: sanitizeQuarters(row.quarters),
    months: sanitizeMonths(row.months),
    weeks: sanitizeWeeks(row.weeks),
    pushPeriods: sanitizePeriodRanges(row.push_periods),
    restPeriods: sanitizePeriodRanges(row.rest_periods),
  }
  const blueprint = projectBlueprintForAccess(rawBlueprint, row.plan_year, access)
  if (!blueprint) return null

  const rawPushRestArc = sanitizePushRestArc(row.push_rest_arc)

  return {
    access,
    blueprint,
    blueprintId: row.id,
    houseSystem: row.house_system as HouseSystem | null,
    planYear: row.plan_year,
    pushRestArc: projectPushRestArcForAccess(rawPushRestArc, row.plan_year, access),
    tradition: row.tradition as Tradition | null,
  }
}

export const loadBlueprintForYear = cache(loadBlueprintForYearUncached)

/**
 * The planner year that has rolled over (Dec 1) but whose calendar year has not
 * started yet, e.g. 2027 during December 2026. `null` the rest of the year.
 */
export function getUpcomingPlanYear(now: Date = new Date()): number | null {
  const plannerYear = getPlannerYearWithOverride(now)
  return plannerYear > now.getFullYear() ? plannerYear : null
}

/**
 * The Blueprint that covers today. This is the calendar year's Blueprint, which
 * keeps Today / Calendar / emails date-accurate through December. Only when
 * there is no calendar-year Blueprint at all (e.g. someone who joined after
 * Dec 1 and only owns the upcoming year) do we fall back to the upcoming one.
 */
export const loadCurrentBlueprint = cache(
  async (supabaseUserId: string, isAdmin = false): Promise<LoadedBlueprint | null> => {
    const now = new Date()
    const current = await loadBlueprintForYearUncached(supabaseUserId, now.getFullYear(), isAdmin)
    if (current) return current
    const upcomingYear = getUpcomingPlanYear(now)
    if (upcomingYear === null) return null
    return loadBlueprintForYearUncached(supabaseUserId, upcomingYear, isAdmin)
  },
)

/**
 * loadCurrentBlueprint() returns null both when no Blueprint was ever
 * generated and when one exists but the caller's access capability is
 * `none` (ACCESS-02) — those need different UI (onboarding vs. a locked
 * state pointing at an actual owned artifact). This distinguishes them
 * without duplicating the row query's shape into every caller.
 */
export const currentBlueprintRowExists = cache(
  async (supabaseUserId: string): Promise<boolean> => {
    const admin = createAdminSupabase()
    const now = new Date()
    const years = [now.getFullYear(), getUpcomingPlanYear(now)].filter(
      (year): year is number => year !== null,
    )
    const { data, error } = await admin
      .from('blueprints')
      .select('id')
      .eq('user_id', supabaseUserId)
      .in('plan_year', years)
      .eq('status', 'ready')
      .limit(1)
      .maybeSingle()

    if (error) {
      console.error('[blueprint-load] Row-existence query failed:', error.message)
      return false
    }
    return data !== null
  },
)

export interface BlueprintYearStatus {
  /** Status of the newest version for the year, or 'none' when never started. */
  latestStatus: 'none' | 'generating' | 'ready' | 'error'
  /** A ready version exists (it stays readable while a newer one is written). */
  hasReady: boolean
}

/** Where a year's Blueprint stands, for the year-ahead card. Fails closed to 'none'. */
export async function loadBlueprintYearStatus(
  supabaseUserId: string,
  planYear: number,
): Promise<BlueprintYearStatus> {
  const { data, error } = await createAdminSupabase()
    .from('blueprints')
    .select('status, version')
    .eq('user_id', supabaseUserId)
    .eq('plan_year', planYear)
    .order('version', { ascending: false })
    .limit(20)

  if (error) {
    console.error('[blueprint-load] Year status query failed:', error.message)
    return { latestStatus: 'none', hasReady: false }
  }
  const latest = data?.[0]?.status
  const latestStatus =
    latest === 'generating' || latest === 'ready' || latest === 'error' ? latest : latest ? 'error' : 'none'
  return { latestStatus, hasReady: (data ?? []).some((row) => row.status === 'ready') }
}
