import { auth } from "@clerk/nextjs/server";
import Link from "next/link";
import { redirect } from "next/navigation";

import { FieldNotesSamplerSuccessSignup } from "@/components/marketing/FieldNotesSamplerSuccessSignup";
import { finalizeCheckoutSession } from "@/lib/commerce/stripe";
import { BRAND } from "@/lib/brand";

interface Props {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}

export const dynamic = "force-dynamic";

export default async function PurchaseSuccessPage({ searchParams }: Props) {
  const { userId } = await auth();
  if (!userId) {
    redirect("/sign-in");
  }

  const params = (await searchParams) ?? {};
  const sessionParam = params.session_id;
  const sessionId = Array.isArray(sessionParam) ? sessionParam[0] : sessionParam;

  if (!sessionId) {
    return (
      <div className="page-wrapper">
        <div className="container py-12">
          <div className="shell-panel p-8">
            <p className="shell-kicker mb-3">Checkout</p>
            <h1 className="shell-section-title">We're missing the checkout session.</h1>
            <p className="mt-4 text-sm leading-7 text-bone-muted">
              Head back to pricing and start again if the redirect lost its session details.
            </p>
            <Link
              href="/pricing"
              className="mt-6 inline-flex items-center rounded-full bg-leather-300 px-5 py-3 text-sm font-semibold text-stone-950"
            >
              Return to pricing
            </Link>
          </div>
        </div>
      </div>
    );
  }

  try {
    const result = await finalizeCheckoutSession({ sessionId, clerkUserId: userId });

    if (!result.tier || !result.accessPlan) {
      return (
        <div className="page-wrapper">
          <div className="container py-12 md:py-16">
            <div className="shell-panel-hero p-8 md:p-10">
              <p className="shell-kicker mb-4">Purchase Complete</p>
              <h1 className="shell-hero-title max-w-3xl">Your Stelloquy Sampler is ready.</h1>
              <p className="shell-prose-lead mt-4">
                Checkout is complete. You have three Stelloquy conversations available, grounded in your natal chart and current sky. Your sampler is linked to {result.email}.
              </p>
              <p className="mt-3 text-sm leading-7 text-bone-muted">
                Your sampler credits never expire. Upgrade to the full Planner + Oracle for unlimited conversations with journal memory.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link
                  href="/oracle"
                  className="inline-flex items-center rounded-full bg-leather-300 px-5 py-3 text-sm font-semibold text-stone-950"
                >
                  Start a conversation
                </Link>
                <Link
                  href="/pricing"
                  className="inline-flex items-center rounded-full border border-border/80 px-5 py-3 text-sm font-semibold text-bone"
                >
                  View upgrade options
                </Link>
              </div>
              <FieldNotesSamplerSuccessSignup />
            </div>
          </div>
        </div>
      );
    }

    if (result.earlyRenewal) {
      const renewal = result.earlyRenewal;
      const longDate = (date: string) =>
        new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }).format(
          new Date(`${date}T12:00:00.000Z`)
        );
      return (
        <div className="page-wrapper">
          <div className="container py-12 md:py-16">
            <div className="shell-panel-hero p-8 md:p-10">
              <p className="shell-kicker mb-4">Renewed</p>
              <h1 className="shell-hero-title max-w-3xl">Your {renewal.planYear} Blueprint is open.</h1>
              <p className="shell-prose-lead mt-4">
                Your new year runs {longDate(renewal.startsAt)} to {longDate(renewal.endsAt)}, beginning the day your
                current one ends, so no days are lost. It renews on {longDate(renewal.nextChargeOn)} at the same price,
                and you can cancel anytime.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link
                  href={`/blueprint?year=${renewal.planYear}`}
                  className="inline-flex items-center rounded-full bg-leather-300 px-5 py-3 text-sm font-semibold text-stone-950"
                >
                  Go to my {renewal.planYear} Blueprint →
                </Link>
              </div>
            </div>
          </div>
        </div>
      );
    }

    // COPY: voice-approved 2026-09-24
    const bodyText = result.accessPlan === "monthly"
      ? `Checkout is complete. Your monthly ${BRAND.product} access is active, with the current Blueprint week plus the next four weeks available, and is linked to ${result.email}.`
      : `Checkout is complete. Your full Blueprint is active and linked to ${result.email}. Your plan renews yearly on your purchase date, and you can cancel anytime. Your founding price stays locked for as long as you stay subscribed.`;
    const tierText = result.tier.oracleEnabled
      ? "Your plan includes Stelloquy alongside the Planner."
      : "Your plan includes the Planner. Stelloquy requires Planner + Oracle.";

    return (
      <div className="page-wrapper">
        <div className="container py-12 md:py-16">
          <div className="shell-panel-hero p-8 md:p-10">
            <p className="shell-kicker mb-4">Purchase Complete</p>
            <h1 className="shell-hero-title max-w-3xl">Your {result.tier.shortName} access is live.</h1>
            <p className="shell-prose-lead mt-4">{bodyText}</p>
            <p className="mt-3 text-sm leading-7 text-bone-muted">{tierText}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              {result.isRenewal ? (
                <Link
                  href="/today"
                  className="inline-flex items-center rounded-full bg-leather-300 px-5 py-3 text-sm font-semibold text-stone-950"
                >
                  Go to dashboard
                </Link>
              ) : result.profileSetupComplete ? (
                <Link
                  href="/onboarding/tradition"
                  className="inline-flex items-center rounded-full bg-leather-300 px-5 py-3 text-sm font-semibold text-stone-950"
                >
                  Add my Life Areas and Goals
                </Link>
              ) : (
                <>
                  <Link
                    href="/onboarding"
                    className="inline-flex items-center rounded-full bg-leather-300 px-5 py-3 text-sm font-semibold text-stone-950"
                  >
                    Begin onboarding
                  </Link>
                  <Link
                    href="/today"
                    className="inline-flex items-center rounded-full border border-border/80 px-5 py-3 text-sm font-semibold text-bone"
                  >
                    Go to dashboard
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Your payment went through, but activation needs a retry.";

    return (
      <div className="page-wrapper">
        <div className="container py-12">
          <div className="shell-panel p-8">
            <p className="shell-kicker mb-3">Checkout needs one more step</p>
            <h1 className="shell-section-title">We couldn't finish activation yet.</h1>
            <p className="mt-4 text-sm leading-7 text-bone-muted">{message}</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                href={`/purchase/success?session_id=${encodeURIComponent(sessionId)}`}
                className="inline-flex items-center rounded-full bg-leather-300 px-5 py-3 text-sm font-semibold text-stone-950"
              >
                Retry activation
              </Link>
              <Link
                href="/pricing"
                className="inline-flex items-center rounded-full border border-border/80 px-5 py-3 text-sm font-semibold text-bone"
              >
                Back to pricing
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }
}
