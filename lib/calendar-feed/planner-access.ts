import 'server-only'

import { createAdminSupabase } from '@/lib/supabase/admin'
import {
  extractStripeOrderIds,
  loadOrderSubscriptionMap,
  resolveUserAccess,
  type ProductEntitlementRecord,
} from '@/lib/commerce/entitlements'

const ENTITLEMENT_SELECT =
  'id, user_id, source, source_order_id, product_tier, planner_year, oracle_enabled, starts_at, ends_at, status, created_at, access_plan'

/**
 * Calendar feeds follow the planner entitlement only. An admin flag does not
 * open a feed, so creating a link and serving it use the same rule.
 */
export async function profileHasCalendarFeedPlan(profileId: string): Promise<boolean> {
  const admin = createAdminSupabase()
  const { data: entitlements, error } = await admin
    .from('product_entitlements')
    .select(ENTITLEMENT_SELECT)
    .eq('user_id', profileId)
    .neq('status', 'revoked')
  if (error) {
    console.error('[calendar-feed] entitlements', error.message)
    return false
  }
  const orderIds = extractStripeOrderIds(entitlements ?? [])
  const subscriptionMap = await loadOrderSubscriptionMap(admin, orderIds, { userId: profileId })
  return resolveUserAccess(
    (entitlements ?? []) as ProductEntitlementRecord[],
    undefined,
    undefined,
    subscriptionMap,
  ).hasPlannerAccess
}

export async function clerkHasCalendarFeedPlan(clerkUserId: string): Promise<boolean> {
  const admin = createAdminSupabase()
  const { data: profile, error } = await admin
    .from('user_profiles')
    .select('id')
    .eq('clerk_user_id', clerkUserId)
    .maybeSingle()
  if (error || !profile) return false
  return profileHasCalendarFeedPlan(profile.id as string)
}
