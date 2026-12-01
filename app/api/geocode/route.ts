import { NextRequest, NextResponse } from "next/server";

import { searchBirthplaces } from "@/lib/artifacts/fulfillment/place-search";

export const runtime = "nodejs";

/**
 * Birthplace search for onboarding. Each result carries the place's own IANA
 * timezone, so the birth chart never inherits the browser's timezone.
 */
export async function GET(req: NextRequest) {
  const query = (req.nextUrl.searchParams.get("q") ?? "").slice(0, 200);
  const result = await searchBirthplaces(query);
  if (!result.success) {
    return NextResponse.json({ success: false, error: result.error }, { status: 502 });
  }
  return NextResponse.json({ success: true, places: result.data });
}
