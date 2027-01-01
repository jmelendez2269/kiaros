import Link from "next/link";

import { StarField } from "@/components/almanac/StarField";
import { FunnelAttributionCapture } from "@/components/analytics/FunnelAttributionCapture";
import { FieldNotesKitSubscribeForm } from "@/components/marketing/FieldNotesKitSubscribeForm";
import { MarketingAlmanacShell } from "@/components/marketing/MarketingAlmanacChrome";
import { SlowStartTool } from "@/components/marketing/SlowStartTool";
import { profectionYearWord } from "@/lib/astrology/year-word";
import { BRAND } from "@/lib/brand";
import { FIELD_NOTES_NEWSLETTER_BODY } from "@/lib/marketing/field-notes-copy";
import { fieldNotesUtmFromSearchParams } from "@/lib/marketing/field-notes-utm";
import { slowStartMarketingMetadata } from "@/lib/marketing/public-page-metadata";
import { SLOW_START_HEADLINE, isSlowStartSeason } from "@/lib/marketing/slow-start";

export const metadata = slowStartMarketingMetadata;

interface Props {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}

const offerClass =
  "mt-5 inline-flex min-h-11 items-center justify-center rounded-full border border-almanac-line-hi px-5 text-sm font-semibold text-almanac-ink transition-colors hover:border-almanac-copper";

export default async function SlowStartPage({ searchParams }: Props) {
  const initialUtm = fieldNotesUtmFromSearchParams((await searchParams) ?? {});
  // The words are looked up here so the ephemeris stays out of the browser bundle.
  const yearWords = Array.from({ length: 12 }, (_, i) => profectionYearWord(i + 1));
  const inSeason = isSlowStartSeason();

  return (
    <MarketingAlmanacShell>
      <FunnelAttributionCapture />
      <main className="relative overflow-hidden">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[900px]">
          <StarField count={80} seed={27} opacity={0.4} />
          <div
            className="absolute inset-0"
            style={{ background: "radial-gradient(ellipse 55% 45% at 80% 15%, rgba(232,135,95,0.16), transparent 70%)" }}
          />
        </div>
        <div className="relative mx-auto max-w-5xl px-5 py-12 md:px-8 md:py-16">
          <header className="mb-10 max-w-2xl">
            <p className="text-sm font-semibold text-[#f0b37e]">The Slow Start</p>
            <h1 className="mt-3 font-almanac-serif text-4xl leading-tight md:text-6xl">{SLOW_START_HEADLINE}</h1>
            <p className="mt-5 text-base leading-7 text-almanac-ink-dim md:text-lg md:leading-8">
              Mars is retrograde from January 10 to April 1, 2027, moving back from Virgo into Leo.
              Astrologers often read this as a season for returning to unfinished things. Choose your
              rising sign to see where it falls in your chart.
            </p>
          </header>

          <SlowStartTool yearWords={yearWords}>
            <section aria-labelledby="slow-start-letter" className="mt-14 rounded-3xl border border-almanac-line-hi bg-almanac-bg2 p-6 sm:p-9">
              <h2 id="slow-start-letter" className="font-almanac-serif text-3xl">
                {inSeason ? "A letter when Mars turns direct" : "Field Notes"}
              </h2>
              <p className="mt-3 max-w-2xl leading-7 text-almanac-ink-dim">
                {inSeason ? "Join Field Notes and we will write to you on April 1, as this season closes. " : ""}
                {inSeason ? "Field Notes is " : ""}
                {FIELD_NOTES_NEWSLETTER_BODY}
              </p>
              <FieldNotesKitSubscribeForm className="mt-6 max-w-lg" variant="almanac" source="slow_start" initialUtm={initialUtm} />
            </section>

            <section aria-labelledby="slow-start-more" className="mt-14">
              <h2 id="slow-start-more" className="font-almanac-serif text-3xl">If you would like to go further</h2>
              <div className="mt-6 grid gap-5 md:grid-cols-2">
                <div className="flex flex-col items-start rounded-2xl border border-almanac-line-hi p-6">
                  <h3 className="font-almanac-serif text-2xl">Personalized Birth-Chart Week Reading</h3>
                  <p className="mt-2 flex-1 text-[0.95rem] leading-6 text-almanac-ink-dim">
                    A free, one-time reading of seven days, built from your natal chart and the current sky.
                    It stays in your account to keep. It is a reading on its own and does not include the planner.
                  </p>
                  <Link href="/sign-up?redirect_url=/onboarding" className={offerClass}>Get my week reading</Link>
                </div>
                <div className="flex flex-col items-start rounded-2xl border border-almanac-line-hi p-6">
                  <h3 className="font-almanac-serif text-2xl">A $1 sampler of {BRAND.oracle}</h3>
                  <p className="mt-2 flex-1 text-[0.95rem] leading-6 text-almanac-ink-dim">
                    Three messages with {BRAND.oracle}, the {BRAND.product} AI guide, grounded in your natal chart
                    and the current sky. One payment, one sampler per account.
                  </p>
                  <Link href="/sign-up?redirect_url=/sampler" className={offerClass}>Try the $1 sampler</Link>
                </div>
              </div>
            </section>
          </SlowStartTool>

          <p className="mt-10 max-w-2xl text-sm leading-6 text-almanac-ink-dim">
            Dates come from the same astronomical calculations {BRAND.product} uses. Houses are whole sign,
            so each sign is one house. The prompts are traditional themes to reflect on.
          </p>
        </div>
      </main>
    </MarketingAlmanacShell>
  );
}
