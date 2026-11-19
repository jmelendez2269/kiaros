import "server-only";

import { getOneTimeAnnualRollsForward } from "@/lib/commerce/config";
import {
  getYearAheadOffer,
  resolveAccessCapabilities,
  type AccessCapabilities,
  type ResolveAccessCapabilitiesInput,
  type YearAheadOffer,
} from "@/lib/commerce/capabilities";
import {
  extractStripeOrderIds,
  loadOrderSubscriptionMap,
  toCapabilityEntitlements,
  type ProductEntitlementRecord,
} from "@/lib/commerce/entitlements";
import { createAdminSupabase } from "@/lib/supabase/admin";

export interface YearAheadState {
  capabilities: AccessCapabilities;
  entitlements: ProductEntitlementRecord[];
  offer: YearAheadOffer | null;
}

/**
 * What a member can do about the year ahead, as of `asOf`. Returns `null`
 * when the entitlement lookup fails, so callers show nothing rather than
 * telling a paying member they have no plan.
 */
export async function loadYearAhead(
  supabaseUserId: string,
  asOf: Date | string,
): Promise<YearAheadState | null> {
  const admin = createAdminSupabase();
  const { data, error } = await admin
    .from("product_entitlements")
    .select(
      "id, user_id, source, source_order_id, product_tier, planner_year, oracle_enabled, starts_at, ends_at, status, created_at, access_plan"
    )
    .eq("user_id", supabaseUserId)
    .neq("status", "revoked");

  if (error) {
    console.error("[year-ahead] Entitlement lookup failed:", { userId: supabaseUserId, message: error.message });
    return null;
  }

  const entitlements = (data ?? []) as ProductEntitlementRecord[];
  const subscriptionMap = await loadOrderSubscriptionMap(admin, extractStripeOrderIds(entitlements), {
    userId: supabaseUserId,
  });
  const input: ResolveAccessCapabilitiesInput = {
    asOf,
    authenticated: true,
    entitlements: toCapabilityEntitlements(entitlements, subscriptionMap),
    oneTimeAnnualRollsForward: getOneTimeAnnualRollsForward(),
  };

  return {
    capabilities: resolveAccessCapabilities(input),
    entitlements,
    offer: getYearAheadOffer(input),
  };
}
