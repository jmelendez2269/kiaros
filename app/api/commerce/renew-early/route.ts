import { NextResponse } from "next/server";

import { createEarlyRenewalCheckoutSession } from "@/lib/commerce/stripe";
import { loadYearAheadRequest } from "@/lib/commerce/year-ahead-request";

export const runtime = "nodejs";

/** Starts Stripe Checkout for an early renewal; the new term begins the day after the current one ends. */
export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const context = await loadYearAheadRequest((body as { mockToday?: unknown }).mockToday);
  if (context instanceof NextResponse) return context;

  const offer = context.yearAhead.offer;
  if (offer?.kind !== "renew") {
    return NextResponse.json(
      { error: "Early renewal isn't open for your membership right now." },
      { status: 409 }
    );
  }

  try {
    const session = await createEarlyRenewalCheckoutSession({
      clerkUserId: context.clerkUserId,
      customerEmail: context.profile.email,
      userProfileId: context.profile.id,
      offer,
    });
    if (!session.url) {
      return NextResponse.json({ error: "Checkout couldn't start. Please try again." }, { status: 502 });
    }
    return NextResponse.json({ url: session.url });
  } catch (error) {
    console.error("[renew-early] Checkout failed:", error);
    return NextResponse.json({ error: "Checkout couldn't start. Please try again." }, { status: 502 });
  }
}
