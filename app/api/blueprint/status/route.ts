import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { getPlannerYearWithOverride } from "@/lib/commerce/planner-year";

export async function GET(request: Request) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const admin = createAdminSupabase();

    const { data: profile, error: profileError } = await admin
      .from("user_profiles")
      .select("id, plan_year, onboarding_completed_at")
      .eq("clerk_user_id", userId)
      .single();

    if (profileError || !profile) {
      console.error("[status] Profile lookup failed:", profileError);
      return NextResponse.json({ status: "error" });
    }

    // `?year=2027` follows a Blueprint written for a year that isn't the
    // profile's current one yet (the 2027 Blueprint written in November).
    const yearParam = Number(new URL(request.url).searchParams.get("year"));
    const requestedYear =
      Number.isInteger(yearParam) && yearParam >= 2000 && yearParam <= 3000 ? yearParam : null;
    const plan_year = requestedYear ?? profile.plan_year ?? getPlannerYearWithOverride();

    const { data: blueprint, error: blueprintError } = await admin
      .from("blueprints")
      .select("status, id, error_message")
      .eq("user_id", profile.id)
      .eq("plan_year", plan_year)
      .order("version", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (blueprintError) {
      console.error("[status] Blueprint query failed:", blueprintError);
      return NextResponse.json({ status: "error" });
    }

    if (!blueprint) {
      console.warn("[status] No blueprint found for user:", profile.id, "year:", plan_year);
      return NextResponse.json({ status: "error", error: "Blueprint not found" });
    }

    // Recovery: if the generator set the blueprint to ready but failed to update
    // onboarding_completed_at, fix it here so the user isn't stuck in onboarding.
    if (blueprint.status === "ready" && !profile.onboarding_completed_at) {
      await admin
        .from("user_profiles")
        .update({ onboarding_completed_at: new Date().toISOString() })
        .eq("id", profile.id);
    }

    return NextResponse.json({ 
      status: blueprint.status, 
      error: blueprint.error_message ?? null,
      plannerYear: getPlannerYearWithOverride()
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("[status] Unexpected error:", message);
    return NextResponse.json({ status: "error" }, { status: 500 });
  }
}
