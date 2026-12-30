import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

import { createAdminSupabase } from "@/lib/supabase/admin";
import { starter, visitSchema } from "@/lib/onboarding/first-visit";
import { focusLabel } from "@/lib/onboarding/first-plan";
import { getPlannerYearWithOverride } from "@/lib/commerce/planner-year";
import { areaName, journeyChoices } from "@/lib/onboarding/journey";
import { onboardingContext } from "@/lib/onboarding/load-journey";
import { todayInNewYork } from "@/lib/threshold/state";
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
  /** Asks for the journey's sky and context alongside chart_foundation. */
  journey?: unknown;
  /** Reopening a saved draft: never completes setup. */
  resume?: boolean;
};

export async function POST(req: Request) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = (await req.json().catch(() => ({}))) as CompleteOnboardingBody;
  const admin = createAdminSupabase();
  const { data: profile, error } = await admin
    .from("user_profiles")
    .select("id, display_name, birth_date, natal_chart, onboarding_completed_at, year_vision")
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
    const choices = body.journey === undefined ? null : journeyChoices.safeParse(body.journey);
    if (choices && !choices.success) return NextResponse.json({error:"Check your goals"}, {status:400});
    const chosen = choices?.data;
    if (chosen?.areas.length) {
      // Only before onboarding is complete, so a retry replaces its own partial save.
      const cleared = await admin.from("goal_categories").delete().eq("user_id", profile.id);
      if (cleared.error) return NextResponse.json({error:"Could not save goals"}, {status:500});
      const {data: categories, error: categoryError} = await admin.from("goal_categories")
        .insert(chosen.areas.map((a, i) => ({user_id: profile.id, name: areaName(a.slug), success: a.goal || null, sort_order: i})))
        .select("id, success");
      if (categoryError || !categories) return NextResponse.json({error:"Could not save goals"}, {status:500});
      const goals = categories.filter(c => c.success).map(c => ({user_id: profile.id, category_id: c.id, title: c.success, status: "active", sort_order: 0}));
      if (goals.length) {
        const {error: goalError} = await admin.from("area_goals").insert(goals);
        if (goalError) return NextResponse.json({error:"Could not save goals"}, {status:500});
      }
    }
    const {data: saved,error: saveError} = await admin.from("user_profiles").update({
      first_visit:visit.data, plan_year:year, // A vision in the member's own words is kept as written; the Blueprint reads the chart notes from first_visit.
      year_vision:chosen ? chosen.vision || profile.year_vision || chosen.areas.find(a => a.goal)?.goal || plan.year : profile.year_vision || vision,
      ...(chosen?.word ? {word_of_year: chosen.word} : {}),
      profile_setup_completed_at:now, onboarding_completed_at:now,
    }).eq("id",profile.id).is("onboarding_completed_at",null).select("id").maybeSingle();
    if (saveError || !saved) return NextResponse.json({error:"Could not save plan"}, {status:409});
    return NextResponse.json({year});
  }
  // Paid customers continue into the intent/customization layers. Limited-reading
  // accounts stop after birth data so their artifact is genuinely chart-only.
  const context = async (full: boolean) => {
    if (body.stage !== "chart_foundation" || body.journey !== true) return undefined;
    const now = todayInNewYork();
    // The member's own date, when it is plausibly today somewhere.
    const date = typeof body.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.date) && Math.abs(Date.parse(body.date) - Date.parse(now)) <= 86400000 ? body.date : now;
    return onboardingContext({profileId: profile.id, clerkId: userId, chart: profile.natal_chart, birthDate: profile.birth_date, year, today: date, full}).catch((err) => {
      console.error("[onboarding] journey context unavailable", err instanceof Error ? err.message : err);
      return undefined;
    });
  };
  if (body.resume === true && (!access.hasPlannerAccess || !profile.natal_chart)) return NextResponse.json({ error: "Nothing to resume" }, { status: 409 });
  if (body.stage === "chart_foundation" && access.hasPlannerAccess) {
    return NextResponse.json({ destination: "/onboarding/tradition", year, context: await context(true) });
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
    context: await context(false),
  });
}
