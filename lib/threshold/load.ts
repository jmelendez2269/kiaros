import 'server-only'

import { cache } from 'react'
import { currentUser } from '@clerk/nextjs/server'
import { createAdminSupabase } from '@/lib/supabase/admin'
import {
  extractStripeOrderIds,
  loadOrderSubscriptionMap,
  resolveUserAccess,
  type ProductEntitlementRecord,
} from '@/lib/commerce/entitlements'
import { getPlannerYearWithOverride } from '@/lib/commerce/planner-year'
import { thresholdInvitation, todayInNewYork, type ThresholdInvitation } from './state'

type Admin = ReturnType<typeof createAdminSupabase>

export interface YearThresholdRow {
  id: string
  plan_year: number
  prior_word: string | null
  prior_vision: string | null
  prior_release: string | null
  word_of_year: string | null
  year_vision: string | null
  what_to_release: string | null
  carried: Record<string, boolean>
  blueprint_action: 'generated' | 'rebuilt' | 'kept'
  completed_at: string
}

/**
 * Whether the signed-in member's planner access covers the given planner
 * year. `null` means the entitlement lookup failed, which must not be read as
 * "no access". App admins read every year (as on the Blueprint page), so they
 * can cross too. Always called for the signed-in member's own profile.
 */
export async function hasPlannerAccessToYear(admin: Admin, profileId: string, planYear: number, asOf = new Date()): Promise<boolean | null> {
  const clerkUser = await currentUser()
  if (clerkUser?.publicMetadata?.isAdmin === true) return true

  const { data: entitlements, error } = await admin
    .from('product_entitlements')
    .select('id, user_id, source, source_order_id, product_tier, planner_year, oracle_enabled, starts_at, ends_at, status, created_at, access_plan')
    .eq('user_id', profileId)
    .neq('status', 'revoked')
  if (error) {
    console.error('[threshold] product_entitlements lookup failed', { profileId, code: error.code })
    return null
  }
  const orderIds = extractStripeOrderIds(entitlements ?? [])
  const subscriptionMap = await loadOrderSubscriptionMap(admin, orderIds, { userId: profileId })
  const access = resolveUserAccess((entitlements ?? []) as ProductEntitlementRecord[], asOf, undefined, subscriptionMap)
  if (!access.hasPlannerAccess) return false
  return [
    ...access.capabilities.blueprintFullAccessYears,
    ...access.capabilities.blueprintWindowedAccessYears,
  ].includes(planYear)
}

/**
 * The member's threshold row for a year. `available` is false when the
 * lookup failed (including before migration 0057 is applied).
 */
export async function loadThresholdRow(admin: Admin, profileId: string, planYear: number): Promise<{ available: boolean; row: YearThresholdRow | null }> {
  const { data, error } = await admin
    .from('year_thresholds')
    .select('id, plan_year, prior_word, prior_vision, prior_release, word_of_year, year_vision, what_to_release, carried, blueprint_action, completed_at')
    .eq('user_id', profileId)
    .eq('plan_year', planYear)
    .maybeSingle()
  if (error) {
    console.error('[threshold] year_thresholds lookup failed', { profileId, code: error.code })
    return { available: false, row: null }
  }
  return { available: true, row: (data as YearThresholdRow | null) ?? null }
}

/**
 * The invitation to cross into the current planner year, or null. Any failed
 * lookup that would change the answer returns null: an invitation that is not
 * shown costs nothing, a wrong one (or a wrong redirect) does.
 */
export const loadThresholdInvitation = cache(async (profileId: string): Promise<ThresholdInvitation | null> => {
  const admin = createAdminSupabase()
  const now = new Date()
  const planYear = getPlannerYearWithOverride(now)

  const [access, threshold, blueprintsResult] = await Promise.all([
    hasPlannerAccessToYear(admin, profileId, planYear, now),
    loadThresholdRow(admin, profileId, planYear),
    admin
      .from('blueprints')
      .select('plan_year, status')
      .eq('user_id', profileId)
      .in('plan_year', [planYear - 1, planYear]),
  ])

  if (access === null || blueprintsResult.error) return null
  const rows = (blueprintsResult.data ?? []) as Array<{ plan_year: number; status: string }>

  return thresholdInvitation({
    currentPlannerYear: planYear,
    hasAccessToCurrentYear: access,
    thresholdCompleted: Boolean(threshold.row),
    hadPriorYearBlueprint: rows.some((r) => r.plan_year === planYear - 1 && r.status === 'ready'),
    hasCurrentYearBlueprint: rows.some((r) => r.plan_year === planYear),
    todayET: todayInNewYork(now),
  })
})
