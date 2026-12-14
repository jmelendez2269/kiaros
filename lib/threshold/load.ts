import 'server-only'

import { cache } from 'react'
import { currentUser } from '@clerk/nextjs/server'
import { createAdminSupabase } from '@/lib/supabase/admin'
import { getOneTimeAnnualRollsForward } from '@/lib/commerce/config'
import { resolveUserAccess } from '@/lib/commerce/entitlements'
import { loadSeasonRecords, pricesFor, subscriptionMapOf, toSeasonEntitlements } from '@/lib/season/load'
import { renewalOffer, type RenewalOffer } from '@/lib/season/turn-of-year'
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

export interface PlannerYearAccess {
  /** Planner access covers the year. */
  covered: boolean
  /** Not covered, but the member has had planner access (it ended). */
  lapsed: boolean
  /** The early renewal on offer when access ends before the year begins, else null. */
  renewal: RenewalOffer | null
}

/**
 * What the signed-in member's planner access means for a planner year.
 * `null` means the lookup failed, which must not be read as "no access".
 * App admins read every year (as on the Blueprint page), so they can cross
 * too. Reads entitlements and orders only: never Stripe.
 */
export async function plannerAccessForYear(profileId: string, planYear: number, asOf = new Date()): Promise<PlannerYearAccess | null> {
  const clerkUser = await currentUser()
  if (clerkUser?.publicMetadata?.isAdmin === true) return { covered: true, lapsed: false, renewal: null }

  let records
  try {
    records = await loadSeasonRecords(profileId)
  } catch {
    console.error('[threshold] entitlement lookup failed', { profileId })
    return null
  }
  const access = resolveUserAccess(records.entitlements, asOf, undefined, subscriptionMapOf(records))
  const covered =
    access.hasPlannerAccess &&
    [...access.capabilities.blueprintFullAccessYears, ...access.capabilities.blueprintWindowedAccessYears].includes(planYear)
  const renewal = covered
    ? renewalOffer({
        today: todayInNewYork(asOf),
        entitlements: toSeasonEntitlements(records),
        oneTimeAnnualRollsForward: getOneTimeAnnualRollsForward(),
        pricesFor,
      })
    : null
  return {
    covered,
    lapsed: !covered && records.entitlements.length > 0,
    renewal: renewal && renewal.year === planYear ? renewal : null,
  }
}

/**
 * Whether the member can talk with Stelloquy right now. A failed lookup reads
 * as no: they are pointed to Stelloquy's page instead of a drawer that can't answer.
 */
export async function hasOracleAccessNow(profileId: string, asOf = new Date()): Promise<boolean> {
  const clerkUser = await currentUser()
  if (clerkUser?.publicMetadata?.isAdmin === true) return true
  try {
    const records = await loadSeasonRecords(profileId)
    return resolveUserAccess(records.entitlements, asOf, undefined, subscriptionMapOf(records)).hasOracleAccess
  } catch {
    console.error('[threshold] oracle access lookup failed', { profileId })
    return false
  }
}

/** Whether planner access covers the year; `null` when the lookup failed. */
export async function hasPlannerAccessToYear(profileId: string, planYear: number, asOf = new Date()): Promise<boolean | null> {
  const access = await plannerAccessForYear(profileId, planYear, asOf)
  return access ? access.covered : null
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
    plannerAccessForYear(profileId, planYear, now),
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
    hasAccessToCurrentYear: access.covered,
    lapsed: access.lapsed,
    renewalOffered: Boolean(access.renewal),
    thresholdCompleted: Boolean(threshold.row),
    hadPriorYearBlueprint: rows.some((r) => r.plan_year === planYear - 1 && r.status === 'ready'),
    hasCurrentYearBlueprint: rows.some((r) => r.plan_year === planYear),
    todayET: todayInNewYork(now),
  })
})
