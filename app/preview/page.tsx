import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import Link from "next/link";
import { StarField } from "@/components/almanac/StarField";

import { createAdminSupabase } from "@/lib/supabase/admin";
import { DataUnavailable } from "@/components/shared/DataUnavailable";
import { PersonalizedWeekAttribution } from "@/components/analytics/PersonalizedWeekAttribution";
import { CheckoutButton } from "@/components/commerce/CheckoutButton";
import { COMMERCE_TIERS, formatUsd } from "@/lib/commerce/config";
import type { WeekPreviewContent } from "@/types/preview";

export const dynamic = "force-dynamic";

const ENERGY_LABELS = {
  push: "An opening",
  rest: "Room to soften",
  reflect: "A reflective current",
  initiate: "A beginning",
} as const;

export default async function PreviewPage() {
  const { userId } = await auth();
  if (!userId) redirect("/sign-in");

  const admin = createAdminSupabase();
  const { data: profile, error: profileError } = await admin
    .from("user_profiles")
    .select("id, display_name")
    .eq("clerk_user_id", userId)
    .maybeSingle();

  // A failed lookup is not the same as a missing profile — don't send a
  // signed-up user back through onboarding because the data API blinked.
  if (profileError) {
    console.error("[preview] user_profiles lookup failed", {
      clerkUserId: userId,
      code: profileError.code,
      message: profileError.message,
    });
    return <DataUnavailable />;
  }

  if (!profile?.id) redirect("/onboarding");

  const { data: preview } = await admin
    .from("week_previews")
    .select("status, content, start_date, end_date")
    .eq("user_id", profile.id)
    .maybeSingle();

  if (!preview || preview.status === "generating") redirect("/onboarding/generating-week");
  if (preview.status !== "ready" || !preview.content) redirect("/onboarding/generating-week");

  const content = preview.content as unknown as WeekPreviewContent;

  return (
    <main className="relative min-h-screen overflow-hidden bg-almanac-bg text-almanac-ink">
      <PersonalizedWeekAttribution />
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <StarField count={80} seed={41} opacity={0.35} />
        <div className="absolute inset-0" style={{ background: "radial-gradient(ellipse 55% 40% at 25% 12%, rgba(112,75,210,0.2), transparent 65%), radial-gradient(ellipse 40% 35% at 85% 70%, rgba(112,75,210,0.1), transparent 70%)" }} />
      </div>
      <header className="relative border-b border-almanac-line">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-5 md:px-8">
          <Link href="/" className="font-almanac-display tracking-[0.08em] text-almanac-ink">
            KAIROS
          </Link>
          <div className="text-right">
            <p className="font-almanac-mono text-[0.75rem] tracking-normal text-almanac-ink-dim font-semibold">
              Personalized Birth-Chart Week Reading
            </p>
            <p className="mt-1 text-sm text-almanac-ink-dim">
              Saved to your account to revisit
            </p>
          </div>
        </div>
      </header>

      <div className="relative mx-auto max-w-6xl px-5 py-12 md:px-8 md:py-16">
        <section className="pv-hero max-w-3xl">
          <p className="font-almanac-mono text-[0.82rem] tracking-normal text-almanac-copper-hi font-semibold">
            {preview.start_date} — {preview.end_date}
          </p>
          <h1 className="mt-5 font-almanac-serif text-4xl leading-tight text-almanac-ink md:text-6xl">
            {content.weekTheme}
          </h1>
          <p className="mt-6 max-w-2xl text-lg leading-8 text-almanac-ink-dim">
            {content.weekSummary}
          </p>
        </section>

        <section className="mt-12 grid gap-3 md:grid-cols-7">
          {content.days.map((day, i) => (
            <article
              key={day.date}
              className="pv-day relative min-h-[230px] overflow-hidden rounded-2xl border border-almanac-line-hi bg-almanac-bg2/70 p-4"
              style={{ animationDelay: `${(0.15 + i * 0.07).toFixed(2)}s` }}
            >
              <span aria-hidden className="pv-day-glow pointer-events-none absolute inset-x-0 top-0 h-px" />
              <p className="font-almanac-mono text-[0.75rem] tracking-normal text-almanac-copper-hi font-semibold">
                {day.dayName}
              </p>
              <p className="mt-4 font-almanac-serif text-xl text-almanac-ink">{day.title}</p>
              <p className="mt-3 text-sm leading-6 text-almanac-ink-dim">{day.invitation}</p>
              <div className="mt-5 border-t border-almanac-line pt-4">
                <p className="font-almanac-mono text-[0.75rem] tracking-normal text-almanac-ink-dim font-semibold">
                  {ENERGY_LABELS[day.energyType]}
                </p>
                <p className="mt-2 text-xs leading-5 text-almanac-ink-dim">{day.skyNote}</p>
              </div>
            </article>
          ))}
        </section>

        <section className="mt-8 grid gap-5 md:grid-cols-2">
          <article className="pv-card rounded-2xl border border-almanac-line-hi bg-almanac-bg2/50 p-6">
            <p className="font-almanac-mono text-[0.77rem] tracking-normal text-almanac-copper-hi font-semibold">
              Invitations for the week
            </p>
            <ul className="mt-5 space-y-3">
              {content.intentions.map((intention) => (
                <li key={intention} className="flex gap-3 text-sm leading-6 text-almanac-ink-dim">
                  <span aria-hidden className="text-almanac-copper">✦</span>
                  {intention}
                </li>
              ))}
            </ul>
          </article>
          <article className="pv-card pv-question relative overflow-hidden rounded-2xl border border-almanac-line-hi bg-[rgba(112,75,210,0.1)] p-6">
            <p className="font-almanac-mono text-[0.77rem] tracking-normal text-almanac-copper-hi font-semibold">
              A question to carry
            </p>
            <p className="mt-5 font-almanac-serif text-2xl leading-9 text-almanac-ink">
              {content.reflectionPrompt}
            </p>
          </article>
        </section>

        <section className="mt-16 border-t border-almanac-line pt-12">
          <div className="max-w-3xl">
            <p className="font-almanac-mono text-[0.82rem] tracking-normal text-almanac-copper-hi font-semibold">
              This reading is a beginning
            </p>
            <h2 className="mt-4 font-almanac-serif text-4xl text-almanac-ink md:text-5xl">
              The full year reveals the larger pattern.
            </h2>
            <p className="mt-5 text-base leading-7 text-almanac-ink-dim">
              This dated reading uses your birth chart and the sky for the week shown above. It
              does not include your Blueprint, Life Areas, Goals, journal, Stelloquy, or the Kairos
              planning workflow. Upgrading unlocks all 52 weeks,
              twelve monthly arcs, four quarterly chapters, timing windows, and the complete
              planner—where your Life Areas and Goals let you further customize the year. If you
              choose Planner + Oracle, Stelloquy can work in conversation with the whole system.
            </p>
          </div>

          <div className="mt-9 grid gap-5 lg:grid-cols-2">
            {COMMERCE_TIERS.map((tier) => (
              <article
                key={tier.key}
                className={`pv-tier rounded-2xl border p-6 ${ tier.oracleEnabled ? "border-almanac-copper/50 bg-[rgba(112,75,210,0.12)]" : "border-almanac-line-hi bg-almanac-bg2/60" }`}
              >
                <p className="font-almanac-mono text-[0.77rem] tracking-normal text-almanac-copper-hi font-semibold">
                  {tier.oracleEnabled ? "Complete Kairos experience" : "The complete planner"}
                </p>
                <h3 className="mt-3 font-almanac-serif text-2xl text-almanac-ink">{tier.name}</h3>
                <p className="mt-3 text-sm leading-6 text-almanac-ink-dim">{tier.tagline}</p>
                <p className="mt-5 text-sm text-almanac-ink-dim">
                  <strong className="font-almanac-display text-3xl text-almanac-ink">
                    {formatUsd(tier.monthlyPriceCents)}
                  </strong>{" "}
                  /month · {formatUsd(tier.annualPriceCents)}/year
                </p>
                <div className="mt-6 flex flex-wrap gap-3">
                  <CheckoutButton
                    tierKey={tier.key}
                    accessPlan="yearly"
                    label={tier.oracleEnabled ? "Unlock my year + Stelloquy" : "Unlock my full year"}
                    className="min-h-11 rounded-full bg-almanac-kairos-hi px-5 text-sm font-semibold text-almanac-midnight disabled:opacity-60"
                  />
                  <CheckoutButton
                    tierKey={tier.key}
                    accessPlan="monthly"
                    label="Choose monthly"
                    className="min-h-11 rounded-full border border-almanac-line-hi px-5 text-sm font-semibold text-almanac-ink disabled:opacity-60"
                  />
                </div>
              </article>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
