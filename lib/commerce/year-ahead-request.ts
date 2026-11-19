import "server-only";

import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

import { loadYearAhead, type YearAheadState } from "@/lib/commerce/year-ahead";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { isMockTodayDateAllowed, parseMockTodayDateParam } from "@/lib/today/mock-today-date";
import { BRAND } from "@/lib/brand";

export interface YearAheadRequestContext {
  clerkUserId: string;
  profile: { id: string; email: string };
  yearAhead: YearAheadState;
}

/**
 * The as-of date for year-ahead requests. Preview deploys may pass
 * `mockToday` (YYYY-MM-DD) as Today and Insights do; production ignores it.
 * Stripe itself always runs on the real clock.
 */
export function resolveYearAheadAsOf(mockToday: unknown): Date {
  if (typeof mockToday === "string" && isMockTodayDateAllowed()) {
    const parsed = parseMockTodayDateParam(mockToday);
    if (parsed) return new Date(`${parsed}T12:00:00Z`);
  }
  return new Date();
}

/** Signed-in member, profile and year-ahead state, or the error response to return. */
export async function loadYearAheadRequest(
  mockToday: unknown,
): Promise<YearAheadRequestContext | NextResponse> {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  }

  const { data: profile, error } = await createAdminSupabase()
    .from("user_profiles")
    .select("id, email")
    .eq("clerk_user_id", userId)
    .single();
  if (error || !profile?.email) {
    return NextResponse.json(
      { error: `Your ${BRAND.product} profile isn't ready yet. Please try again in a moment.` },
      { status: 409 }
    );
  }

  const yearAhead = await loadYearAhead(profile.id, resolveYearAheadAsOf(mockToday));
  if (!yearAhead) {
    return NextResponse.json(
      { error: "We couldn't read your membership just now. Please try again in a moment." },
      { status: 503 }
    );
  }

  return { clerkUserId: userId, profile: { id: profile.id, email: profile.email }, yearAhead };
}
