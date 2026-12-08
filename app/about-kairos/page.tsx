import { existsSync } from "node:fs";
import path from "node:path";

import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

import { JsonLd } from "@/components/marketing/JsonLd";
import { ShellSiteFooter } from "@/components/marketing/ShellSiteFooter";
import { BRAND } from "@/lib/brand";
import { COMMERCE_TIERS, formatUsd } from "@/lib/commerce/config";
import { getSellingPlannerYear } from "@/lib/commerce/planner-year";
import { marketingCanonicalUrl } from "@/lib/marketing/public-site";
import {
  PLAIN_PRODUCT_DESCRIPTION,
  buildSiteStructuredData,
} from "@/lib/marketing/structured-data";

/**
 * A plain-language page about Kairos, written to be read by machines as well
 * as people: ad tools (Meta Advantage+, AI ad generators), link previews and
 * search engines. The homepage keeps its voice; this page says what the
 * product is, who it is for and what it costs, in ordinary words. Point ad
 * tools at this URL instead of the homepage.
 */

const TITLE = "About Kairos: a personalized yearly planner built from your natal chart";
const DESCRIPTION =
  "Kairos is a web app that turns your birth chart, the real planetary transits of your year and your own goals into a 52-week plan, a calendar, a journal and an AI guide. Plans from $14 a month.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: marketingCanonicalUrl("/about-kairos") },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: marketingCanonicalUrl("/about-kairos"),
    siteName: BRAND.product,
    type: "website",
    locale: "en_US",
  },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION },
};

/**
 * Real app screenshots for ad tools to pick up. Drop PNGs into
 * public/marketing/screens/ with these names; any that are missing are left
 * out of the page, so nothing shows as a broken image.
 */
const SCREENS = [
  {
    file: "today.png",
    alt: "Kairos Today screen: the current sky, this week's transits, a daily intention and an energy and mood check-in",
    caption: "Today: the sky right now, your week's transits and a daily check-in.",
  },
  {
    file: "blueprint.png",
    alt: "Kairos Blueprint: a 52-week plan with each week marked push, steady or rest, based on the user's natal chart",
    caption: "Blueprint: your 52-week plan, with weeks to push, hold steady or rest.",
  },
  {
    file: "calendar.png",
    alt: "Kairos Cosmic Calendar month view showing moon phases, retrogrades and planetary transits on each day",
    caption: "Calendar: moon phases, retrogrades and transits on every day of your year.",
  },
  {
    file: "stelloquy.png",
    alt: "Stelloquy, the Kairos AI guide, answering a question using the user's chart, current transits and goals",
    caption: "Stelloquy: ask about your week and get an answer grounded in your own chart.",
  },
  {
    file: "journal.png",
    alt: "Kairos Journal entry stamped with the moon phase and the planetary transits of the day it was written",
    caption: "Journal: every entry stamped with the moon phase and transits of that day.",
  },
  {
    file: "human-design.png",
    alt: "Kairos Human Design bodygraph with type, strategy, authority and profile",
    caption: "Human Design: your bodygraph, type, strategy and authority.",
  },
] as const;

function availableScreens() {
  const dir = path.join(process.cwd(), "public", "marketing", "screens");
  return SCREENS.filter((screen) => existsSync(path.join(dir, screen.file)));
}

const HOW_IT_WORKS = [
  {
    step: "1",
    title: "Enter your birth details and your goals",
    body: "Your birth date, time and place, plus what you want from the year in your own words: work, health, creative projects, relationships, rest.",
  },
  {
    step: "2",
    title: "Kairos calculates your real chart and your year's sky",
    body: "It computes your natal chart and Human Design from astronomical data, then maps every transit, moon phase and retrograde for the year ahead.",
  },
  {
    step: "3",
    title: "You get a plan for the whole year",
    body: "A 52-week Blueprint across quarters, months and weeks, showing which weeks suit a push, which suit steady work and which are for rest, tied to your goals.",
  },
] as const;

const FEATURES = [
  ["Blueprint", "A written plan for your 52 weeks, 12 months and 4 quarters, built from your chart, your year's transits and your goals."],
  ["Cosmic Calendar", "Year, month and week views with moon phases, retrogrades and the transits that touch your chart."],
  ["Today", "A daily page with the current sky, your active transits, an intention for the day and a quick energy and mood check-in."],
  ["Journal", "Entries stamped with the moon phase and transits of the day. Over time, patterns show up in what you write."],
  ["Stelloquy, the AI guide", "A chat that already knows your chart, this week's transits, your goals and the journal entries you choose to share with it. Included in Planner + Stelloquy."],
  ["Human Design", "Your bodygraph with type, strategy, authority and profile, read alongside the gates moving through the sky."],
  ["Reviews and month briefs", "A short letter at the start of each month and a quarterly review where you write about the last 90 days and see them against the timing."],
  ["Curriculum", "Tell it what you are studying and it plans the weeks and sessions for you."],
] as const;

/** Plain plan copy, using one name per plan ("Stelloquy", not "Oracle"). Prices come from commerce config. */
const PLAN_COPY: Record<(typeof COMMERCE_TIERS)[number]["key"], { summary: string; includes: string[] }> = {
  planner: {
    summary: "The full planner without the AI guide.",
    includes: [
      "52-week Blueprint from your chart, transits and goals",
      "Cosmic Calendar, Today page and daily check-in",
      "Journal stamped with the moon phase and transits",
      "Human Design, month briefs, quarterly reviews and curriculum",
    ],
  },
  planner_oracle: {
    summary: "Everything in the Planner, plus Stelloquy, the AI guide.",
    includes: [
      "Everything in Kairos Planner",
      "Stelloquy chat that knows your chart, goals and transits",
      "Stelloquy remembers the journal entries you choose to share",
      "Patterns found across your journal and the moon's phases",
    ],
  },
};

const FAQ = [
  {
    q: "Is this a horoscope app?",
    a: "No. Horoscopes are written for a whole sun sign. Kairos uses your exact birth time and place to calculate your own chart, then plans around the transits that touch it.",
  },
  {
    q: "Do I need to know astrology?",
    a: "No. Everything is explained in plain language. If you do know astrology, the placements, aspects and houses are all there to read.",
  },
  {
    q: "What if I don't know my birth time?",
    a: "You can still use Kairos. Without a birth time, house placements are left out and the plan works from the planets alone.",
  },
  {
    q: "Is it a productivity app?",
    a: "It is a planner, but not a hustle tool. Rest weeks are part of the plan, and the point is to work with your timing rather than push through it.",
  },
  {
    q: "Where does it run?",
    a: "In any web browser, on phone or computer. No download needed.",
  },
] as const;

export default function AboutKairosPage() {
  const year = getSellingPlannerYear();
  const screens = availableScreens();

  return (
    <>
      <JsonLd data={buildSiteStructuredData()} />
      <div className="page-wrapper">
        <main className="container max-w-5xl space-y-10 py-12 md:py-16">
          <section className="shell-panel-hero p-8 md:p-10">
            <p className="shell-kicker mb-4">About {BRAND.product}</p>
            <h1 className="shell-hero-title max-w-3xl">
              A personalized {year} planner built from your natal chart
            </h1>
            <p className="shell-prose-lead mt-4 max-w-3xl">{PLAIN_PRODUCT_DESCRIPTION}</p>
            <p className="shell-prose mt-4 max-w-3xl">
              <strong>Who it is for:</strong> people who use astrology or Human Design to
              understand themselves and want to plan their year, goals and rest around their
              own timing, not a generic sun-sign horoscope.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                href="/pricing"
                className="inline-flex min-h-11 items-center rounded-full bg-leather-300 px-5 text-sm font-semibold text-almanac-midnight"
              >
                See plans and prices
              </Link>
              <Link
                href="/"
                className="inline-flex min-h-11 items-center rounded-full border border-leather-300/45 px-5 text-sm font-semibold text-bone"
              >
                Go to the homepage
              </Link>
            </div>
          </section>

          {screens.length > 0 ? (
            <section className="shell-panel p-6 md:p-8">
              <h2 className="shell-section-title">What it looks like</h2>
              <div className="mt-6 grid gap-6 md:grid-cols-2">
                {screens.map((screen) => (
                  <figure key={screen.file} className="shell-panel-soft overflow-hidden">
                    <Image
                      src={`/marketing/screens/${screen.file}`}
                      alt={screen.alt}
                      width={1280}
                      height={800}
                      className="h-auto w-full"
                    />
                    <figcaption className="p-4 text-sm leading-6 text-bone-muted">
                      {screen.caption}
                    </figcaption>
                  </figure>
                ))}
              </div>
            </section>
          ) : null}

          <section className="shell-panel p-6 md:p-8">
            <h2 className="shell-section-title">How it works</h2>
            <ol className="mt-6 grid gap-4 md:grid-cols-3">
              {HOW_IT_WORKS.map((item) => (
                <li key={item.step} className="shell-panel-soft p-5">
                  <p className="text-sm font-semibold text-leather-300">Step {item.step}</p>
                  <h3 className="mt-2 font-semibold text-bone">{item.title}</h3>
                  <p className="mt-2 text-sm leading-6 text-bone-muted">{item.body}</p>
                </li>
              ))}
            </ol>
          </section>

          <section className="shell-panel p-6 md:p-8">
            <h2 className="shell-section-title">What&apos;s inside</h2>
            <dl className="mt-6 grid gap-4 md:grid-cols-2">
              {FEATURES.map(([name, body]) => (
                <div key={name} className="shell-panel-soft p-5">
                  <dt className="font-semibold text-bone">{name}</dt>
                  <dd className="mt-2 text-sm leading-6 text-bone-muted">{body}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section className="shell-panel p-6 md:p-8">
            <h2 className="shell-section-title">Plans and prices</h2>
            <p className="shell-prose mt-2">
              Two plans, each billed monthly or yearly. Prices in US dollars.
            </p>
            <div className="mt-6 grid gap-4 md:grid-cols-2">
              {COMMERCE_TIERS.map((tier) => (
                <div key={tier.key} className="shell-panel-soft p-5">
                  <h3 className="font-semibold text-bone">
                    {tier.oracleEnabled ? `${BRAND.product} Planner + ${BRAND.oracle}` : tier.name}
                  </h3>
                  <p className="mt-2 text-2xl font-semibold text-bone">
                    {formatUsd(tier.monthlyPriceCents)} a month
                    <span className="text-base font-normal text-bone-muted">
                      {" "}or {formatUsd(tier.annualPriceCents)} a year
                    </span>
                  </p>
                  <p className="mt-3 text-sm leading-6 text-bone-muted">
                    {PLAN_COPY[tier.key].summary}
                  </p>
                  <ul className="mt-3 list-disc space-y-1 pl-5 text-sm leading-6 text-bone-muted">
                    {PLAN_COPY[tier.key].includes.map((feature) => (
                      <li key={feature}>{feature}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            <p className="shell-prose mt-4 text-sm">
              Not ready to subscribe? There is also a free one-off Birth-Chart Week Reading: a
              seven-day reading from your chart and the current sky. It is a reading to keep, not
              a trial of the app.
            </p>
          </section>

          <section className="shell-panel p-6 md:p-8">
            <h2 className="shell-section-title">Common questions</h2>
            <div className="mt-6 space-y-5">
              {FAQ.map((item) => (
                <div key={item.q}>
                  <h3 className="font-semibold text-bone">{item.q}</h3>
                  <p className="mt-1 text-sm leading-6 text-bone-muted">{item.a}</p>
                </div>
              ))}
            </div>
          </section>
        </main>
      </div>
      <ShellSiteFooter />
    </>
  );
}
