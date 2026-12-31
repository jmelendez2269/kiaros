import 'server-only'
import { auth } from '@clerk/nextjs/server'
import { createServerSupabase } from '@/lib/supabase/server'
import { createAdminSupabase } from '@/lib/supabase/admin'
import {
  resolveUserAccess,
  loadOrderSubscriptionMap,
  extractStripeOrderIds,
  type ProductEntitlementRecord,
} from '@/lib/commerce/entitlements'
import { getUserProfileId } from '@/lib/ai/usage'
import { stelloquyActionsEnabled } from './flag'
import { ACTION_COPY } from './copy'

export async function requireStelloquyActionAccess(): Promise<
  | { ok: true; clerkUserId: string; profileId: string }
  | { ok: false; status: number; error: string }
> {
  if (!stelloquyActionsEnabled()) {
    return { ok: false, status: 404, error: ACTION_COPY.flagOff }
  }
  const { userId } = await auth()
  if (!userId) return { ok: false, status: 401, error: 'Unauthorized' }
  const profileId = await getUserProfileId(userId)
  if (!profileId) return { ok: false, status: 404, error: 'Profile not found' }

  const supabase = await createServerSupabase()
  const { data: entitlements } = await supabase
    .from('product_entitlements')
    .select('id, user_id, source, source_order_id, product_tier, planner_year, oracle_enabled, starts_at, ends_at, status, created_at, access_plan')
    .eq('user_id', profileId)
    .neq('status', 'revoked')

  const admin = createAdminSupabase()
  const orderIds = extractStripeOrderIds(entitlements ?? [])
  const subscriptionMap = await loadOrderSubscriptionMap(admin, orderIds, { userId: profileId })
  const access = resolveUserAccess(
    (entitlements ?? []) as ProductEntitlementRecord[],
    undefined,
    undefined,
    subscriptionMap,
  )
  if (!access.hasOracleAccess) {
    return { ok: false, status: 403, error: ACTION_COPY.noAccess }
  }
  return { ok: true, clerkUserId: userId, profileId }
}
