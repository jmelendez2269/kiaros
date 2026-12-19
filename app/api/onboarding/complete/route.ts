import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

import { createAdminSupabase } from "@/lib/supabase/admin";
import { starter, visitSchema } from "@/lib/onboarding/first-visit";
import { focusLabel } from "@/lib/onboarding/first-plan";
import { getPlannerYearWithOverride } from "@/lib/commerce/planner-year";
import {
  resolveUserAccess,
  loadOrderSubscriptionMap,
  extractStripeOrderIds,
  type ProductEntitlementRecord,
} from "@/lib/commerce/entitlements";

type CompleteOnboardingBody = {
  stage?: "chart_foundation" | "first_plan";
  visit?: unknown;
  date?: string;
};

export async function POST(req: Request) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = (await req.json().catch(() => ({}))) as CompleteOnboardingBody;
  const admin = createAdminSupabase();
  const { data: profile, error } = await admin
    .from("user_profiles")
    .select("id, display_name, natal_chart, onboarding_completed_at, year_vision")
    .eq("clerk_user_id", userId)
    .single();

  if (error || !profile) {
    return NextResponse.json({ error: "Profile setup could not be completed." }, { status: 500 });
  }

  const { data: entitlements, error: accessError } = await admin
    .from("product_entitlements")
    .select(
      "id, user_id, source, source_order_id, product_tier, planner_year, oracle_enabled, starts_at, ends_at, status, created_at, access_plan"
    )
    .eq("user_id", profile.id)
    .neq("status", "revoked");

  if (accessError) return NextResponse.json({error:"Could not check access."}, {status:503});
  // Load subscription info for Stripe entitlements
  const orderIds = extractStripeOrderIds(entitlements ?? []);
  const subscriptionMap = await loadOrderSubscriptionMap(admin, orderIds, { userId: profile.id });

  const access = resolveUserAccess(
    (entitlements ?? []) as ProductEntitlementRecord[],
    undefined,
    undefined,
    subscriptionMap
  );

  const years = [...access.capabilities.blueprintFullAccessYears, ...access.capabilities.blueprintWindowedAccessYears];
  const current = getPlannerYearWithOverride();
  const prior = years.filter(y => y <= current);
  const year = prior.length ? Math.max(...prior) : years.length ? Math.max(...years) : current;
  if (body.stage === "first_plan") {
    if (!access.hasPlannerAccess || !years.length) return NextResponse.json({error:"Planner required"}, {status:403});
    if (!profile.natal_chart || profile.onboarding_completed_at) return NextResponse.json({error:"Check setup"}, {status:409});
    const parsed = starter.safeParse(body.visit);
    if (!parsed.success) return NextResponse.json({error:"Invalid plan"}, {status:400});
    const now = new Date().toISOString();
    const visit = visitSchema.safeParse({...parsed.data, date:body.date, year, name:profile.display_name,
      startedAt:now, completed:false, revision:0});
    if (!visit.success) return NextResponse.json({error:"Check your details"}, {status:400});
    const {plan,insight,approximate} = visit.data;
    const vision = [focusLabel(plan.focus), plan.focus.key !== 'custom' && plan.focus.detail,
      insight && 'A reading that felt right to me: ' + insight, approximate && 'Birth time is approximate. Treat time-sensitive placements as tentative.',
      visit.data.added && 'My first step: ' + plan.action].filter(Boolean).join(' ');
    const {data: saved,error: saveError} = await admin.from("user_profiles").update({
      first_visit:visit.data, plan_year:year, year_vision:profile.year_vision || vision,
      profile_setup_completed_at:now, onboarding_completed_at:now,
    }).eq("id",profile.id).is("onboarding_completed_at",null).select("id").maybeSingle();
    if (saveError || !saved) return NextResponse.json({error:"Could not save plan"}, {status:409});
    return NextResponse.json({year});
  }
  // Paid customers continue into the intent/customization layers. Limited-reading
  // accounts stop after birth data so their artifact is genuinely chart-only.
  if (body.stage === "chart_foundation" && access.hasPlannerAccess) {
    return NextResponse.json({ destination: "/onboarding/tradition", year });
  }

  const { error: completionError } = await admin
    .from("user_profiles")
    .update({ profile_setup_completed_at: new Date().toISOString() })
    .eq("id", profile.id);

  if (completionError) {
    return NextResponse.json({ error: "Profile setup could not be completed." }, { status: 500 });
  }

  return NextResponse.json({
    destination: access.hasPlannerAccess
      ? "/onboarding/generating"
      : "/onboarding/generating-week",
  });
}
