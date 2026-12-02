"use client";

import { Stars } from "@/components/insights/HomeParts";
import { SkyRing } from "@/components/shared/Sky";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { BRAND } from "@/lib/brand";

type ClaimResponse = {
  success: true;
  claimToken: string;
  signUpUrl: string;
  signInUrl: string;
  entitlementPreview: {
    plannerYear: number;
    productTier: string;
    oracleEnabled: boolean;
  };
} | {
  success: false;
  error: string;
};

type CompleteResponse = {
  success: true;
  entitlement: {
    plannerYear: number;
    productTier: string;
    oracleEnabled: boolean;
  };
} | {
  success: false;
  error: string;
};

type EntitlementPreview = {
  plannerYear: number;
  productTier: string;
  oracleEnabled: boolean;
};

const SUPPORT_EMAIL = "support@kairosplanner.xyz";

interface Props {
  initialClaimToken?: string;
  isSignedIn: boolean;
}

function formatTierLabel(productTier: string) {
  return productTier === "planner_oracle" ? "Planner + Oracle" : "Planner";
}

export function ActivationClaimForm({ initialClaimToken, isSignedIn }: Props) {
  const router = useRouter();
  const [orderNumber, setOrderNumber] = useState("");
  const [email, setEmail] = useState("");
  const [claimToken, setClaimToken] = useState(initialClaimToken ?? "");
  const [preview, setPreview] = useState<EntitlementPreview | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isCompleting, setIsCompleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [completionMessage, setCompletionMessage] = useState<string | null>(null);

  const claimReady = useMemo(() => claimToken.length > 0, [claimToken])

  useEffect(() => {
    if (claimReady && isSignedIn && !completionMessage) {
      handleFinishActivation()
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleVerifyPurchase(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setCompletionMessage(null);
    setIsSubmitting(true);

    try {
      const response = await fetch("/api/activate/claim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderNumber, email }),
      });

      const payload = (await response.json()) as ClaimResponse;
      if (!response.ok || !payload.success) {
        setError(payload.success ? "Unable to verify this purchase yet." : payload.error);
        return;
      }

      setClaimToken(payload.claimToken);
      setPreview(payload.entitlementPreview);
      router.replace(`/activate?claim=${payload.claimToken}`);
    } catch {
      setError("Something went wrong while verifying your purchase. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleFinishActivation() {
    if (!claimToken) return;

    setError(null);
    setCompletionMessage(null);
    setIsCompleting(true);

    try {
      const response = await fetch("/api/activate/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ claimToken }),
      });

      const payload = (await response.json()) as CompleteResponse;
      if (!response.ok || !payload.success) {
        setError(payload.success ? "Unable to finish activation yet." : payload.error);
        return;
      }

      setPreview(payload.entitlement);
      setCompletionMessage(`Your ${BRAND.product} access is now live. You can move into onboarding whenever you're ready.`);
      router.replace("/onboarding");
    } catch {
      setError("Something went wrong while finishing activation. Please try again.");
    } finally {
      setIsCompleting(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
      <section className="ob-panel ob-head shell-panel-hero relative overflow-hidden p-8 md:p-10">
        <Stars seed={311} count={26} />
        <div className="relative">
        <SkyRing className="!mx-0 mb-6 h-12 w-12" />
        <p className="shell-kicker mb-4">Legacy Etsy order support</p>
        <h1 className="shell-hero-title max-w-2xl">Activate a prior {BRAND.product} purchase</h1>
        <p className="shell-prose-lead mt-4">
          This support path is only for customers who previously bought Kairos software access on
          Etsy. Verify that earlier order below, then create or sign in to the account that should
          receive the purchased access.
        </p>

        {!claimReady ? (
          <form className="mt-8 grid gap-4 max-w-xl" onSubmit={handleVerifyPurchase}>
            <label className="grid gap-2 text-sm text-bone-muted">
              <span className="font-medium text-bone">Etsy order number</span>
              <input
                className="rounded-2xl border border-border/80 bg-stone-950/70 px-4 py-3 text-bone outline-none ring-0 transition-shadow placeholder:text-bone-muted/45 focus:border-leather-400/60 focus:shadow-[0_0_0_3px_hsl(var(--leather-400)/0.16)]"
                placeholder="Example: 1234567890"
                value={orderNumber}
                onChange={(event) => setOrderNumber(event.target.value)}
              />
            </label>
            <label className="grid gap-2 text-sm text-bone-muted">
              <span className="font-medium text-bone">Email used for purchase</span>
              <input
                className="rounded-2xl border border-border/80 bg-stone-950/70 px-4 py-3 text-bone outline-none ring-0 transition-shadow placeholder:text-bone-muted/45 focus:border-leather-400/60 focus:shadow-[0_0_0_3px_hsl(var(--leather-400)/0.16)]"
                placeholder="you@example.com"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </label>
            <button
              className="inline-flex w-fit items-center rounded-full bg-leather-300 px-5 py-3 text-sm font-semibold text-stone-950 shadow-[0_10px_30px_-12px_hsl(var(--leather-400))] transition-shadow hover:shadow-[0_14px_40px_-12px_hsl(var(--leather-300))] disabled:cursor-not-allowed disabled:opacity-50"
              disabled={isSubmitting}
              type="submit"
            >
              {isSubmitting ? "Verifying..." : "Verify purchase"}
            </button>
          </form>
        ) : (
          <div className="mt-8 space-y-5">
            <div className="ar-lookback shell-panel-soft relative overflow-hidden border-leather-400/35 p-5" style={{ background: "radial-gradient(80% 120% at 0% 0%, hsl(var(--leather-400) / 0.16), transparent 60%)" }}>
              <span aria-hidden className="ob-quiet mb-3 grid h-10 w-10 place-items-center rounded-full text-leather-100">✓</span>
              <p className="shell-eyebrow">Purchase verified</p>
              <h2 className="shell-subsection-title mt-2">Your Etsy purchase has been confirmed.</h2>
              <p className="mt-3 text-sm leading-7 text-bone-muted">
                Next, create your {BRAND.product} account to activate your planner and begin onboarding.
              </p>
            </div>

            {!isSignedIn ? (
              <div className="flex flex-wrap gap-3">
                <Link
                  href={`/sign-up?redirect_url=${encodeURIComponent(`/activate?claim=${claimToken}`)}`}
                  className="inline-flex items-center rounded-full bg-leather-300 px-5 py-3 text-sm font-semibold text-stone-950"
                >
                  Create account
                </Link>
                <Link
                  href={`/sign-in?redirect_url=${encodeURIComponent(`/activate?claim=${claimToken}`)}`}
                  className="inline-flex items-center rounded-full border border-border/80 px-5 py-3 text-sm font-semibold text-bone"
                >
                  Sign in
                </Link>
              </div>
            ) : (
              <button
                className="inline-flex items-center rounded-full bg-leather-300 px-5 py-3 text-sm font-semibold text-stone-950 disabled:cursor-not-allowed disabled:opacity-50"
                disabled={isCompleting}
                onClick={handleFinishActivation}
                type="button"
              >
                {isCompleting ? "Finishing..." : "Finish activation"}
              </button>
            )}
          </div>
        )}

        {error ? (
          <p className="mt-5 rounded-2xl border border-red-500/30 bg-red-950/20 px-4 py-3 text-sm text-red-200">
            {error}
          </p>
        ) : null}

        {completionMessage ? (
          <p className="mt-5 rounded-2xl border border-leather-400/35 bg-leather-500/10 px-4 py-3 text-sm text-leather-100">
            {completionMessage}
          </p>
        ) : null}

        <p className="mt-5 text-sm leading-6 text-bone-muted">
          Need help activating? Email{" "}
          <a className="text-bone transition-colors hover:text-leather-300" href={`mailto:${SUPPORT_EMAIL}`}>
            {SUPPORT_EMAIL}
          </a>{" "}
          with your Etsy order number.
        </p>
        </div>
      </section>

      <aside className="grid gap-5">
        <section className="shell-panel p-6">
          <p className="shell-eyebrow">What is included</p>
          <ul className="mt-4 space-y-3 text-sm leading-7 text-bone-muted">
            <li>Your Etsy order unlocks its matching {BRAND.product} tier after activation.</li>
            <li>Your planner begins from your current season in the year.</li>
            <li>Your wider annual context remains available as you move through the rest of the year.</li>
            <li>
              Planner + Oracle purchases include Oracle conversations, journal memory, and sky-pattern
              intelligence.
            </li>
          </ul>
        </section>

        <section className="shell-panel p-6">
          <p className="shell-eyebrow">Loyalty reward</p>
          <p className="mt-4 text-sm leading-7 text-bone-muted">
            After activation, we&apos;ll link a loyalty reward to your {BRAND.product} account email. It takes
            $18 off your first annual subscription charge once the next planner year opens — not if you subscribe
            before then.
          </p>
        </section>

        {preview ? (
          <section className="shell-panel p-6">
            <p className="shell-eyebrow">Access preview</p>
            <div className="mt-4 space-y-2 text-sm leading-7 text-bone-muted">
              <p>
                Planner year: <span className="text-bone">{preview.plannerYear}</span>
              </p>
              <p>
                Tier: <span className="text-bone">{formatTierLabel(preview.productTier)}</span>
              </p>
              <p>
                Oracle included: <span className="text-bone">{preview.oracleEnabled ? "Yes" : "No"}</span>
              </p>
              <p>
                Intelligence layer:{" "}
                <span className="text-bone">
                  {preview.oracleEnabled
                    ? "Oracle memory and pattern recognition included"
                    : "Core planner only for this Etsy order"}
                </span>
              </p>
            </div>
          </section>
        ) : null}
      </aside>
    </div>
  );
}
