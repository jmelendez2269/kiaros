import { NextResponse } from "next/server";

import { previewSwitchToYearly, switchToYearly } from "@/lib/commerce/stripe";
import { loadYearAheadRequest } from "@/lib/commerce/year-ahead-request";

export const runtime = "nodejs";

function errorMessage(error: unknown, fallback: string): string {
  // Stripe card errors carry a message written for the cardholder.
  if (error && typeof error === "object" && "type" in error && (error as { type?: string }).type === "StripeCardError") {
    return (error as { message?: string }).message ?? fallback;
  }
  return error instanceof Error && !("type" in error) ? error.message : fallback;
}

/** What switching to yearly would charge today, after the credit for this month's unused days. */
export async function GET(request: Request) {
  const mockToday = new URL(request.url).searchParams.get("mockToday");
  const context = await loadYearAheadRequest(mockToday);
  if (context instanceof NextResponse) return context;

  const offer = context.yearAhead.offer;
  if (offer?.kind !== "switch" || !offer.entitlementId) {
    return NextResponse.json({ error: "Switching to yearly isn't open for your plan." }, { status: 409 });
  }

  try {
    const preview = await previewSwitchToYearly({
      userProfileId: context.profile.id,
      entitlementId: offer.entitlementId,
    });
    return NextResponse.json({ ...preview.quote, prorationDate: preview.prorationDate });
  } catch (error) {
    console.error("[switch-to-yearly] Preview failed:", error);
    return NextResponse.json(
      { error: errorMessage(error, "We couldn't work out the price just now. Please try again.") },
      { status: 502 }
    );
  }
}

/** Confirms the switch. A failed card leaves the member on monthly. */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { mockToday?: unknown; prorationDate?: unknown };
  const context = await loadYearAheadRequest(body.mockToday);
  if (context instanceof NextResponse) return context;

  const offer = context.yearAhead.offer;
  if (offer?.kind !== "switch" || !offer.entitlementId) {
    return NextResponse.json({ error: "Switching to yearly isn't open for your plan." }, { status: 409 });
  }

  // Keep the credit the member saw: use the preview's proration time when it is recent.
  const now = Math.floor(Date.now() / 1000);
  const prorationDate =
    typeof body.prorationDate === "number" && body.prorationDate <= now && now - body.prorationDate < 60 * 60
      ? Math.floor(body.prorationDate)
      : now;

  try {
    await switchToYearly({
      userProfileId: context.profile.id,
      entitlementId: offer.entitlementId,
      prorationDate,
    });
    return NextResponse.json({ switched: true, planYear: offer.planYear });
  } catch (error) {
    console.error("[switch-to-yearly] Switch failed:", error);
    return NextResponse.json(
      { error: errorMessage(error, "The switch didn't go through, and you're still on monthly. Please try again.") },
      { status: 402 }
    );
  }
}
