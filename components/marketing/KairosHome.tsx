import Link from "next/link";
import { StarField } from "@/components/almanac/StarField";
import { EphemerisWheel } from "@/components/almanac/EphemerisWheel";
import { Divider } from "@/components/almanac/Divider";
import { FunnelAttributionCapture } from "@/components/analytics/FunnelAttributionCapture";
import { COMMERCE_TIERS, formatUsd } from "@/lib/commerce/config";
import { getSalesYearCopy } from "@/lib/commerce/planner-year";
import { buildLiveSkyTicker } from "@/lib/marketing/live-sky-ticker";
import { FieldNotesFooterSignup } from "@/components/marketing/FieldNotesFooterSignup";
import { FieldNotesHeroSignup } from "@/components/marketing/FieldNotesHeroSignup";
import { BrandMark } from "@/components/shared/BrandMark";
import { BRAND } from "@/lib/brand";
import { isForecastsEnabled } from "@/lib/feature-flags";
import { isIaSettingsEnabled } from "@/lib/ia-settings-flag";
import { settingsPlanHref } from "@/lib/settings/ia-settings-routes";

interface Props {
  isSignedIn: boolean;
}

// ── Demo data — purely illustrative, no real user data on the marketing page ──

const HERO_NATAL = {
  sun: 108,
  moon: 340,
  mercury: 95,
  venus: 128,
  mars: 250,
  jupiter: 12,
  saturn: 305,
  uranus: 32,
  neptune: 356,
  pluto: 278,
} as const;

const HERO_TRANSIT = {
  sun: 100,
  moon: 210,
  saturn: 300,
  jupiter: 40,
} as const;

const HERO_ASPECTS = [
  { a: 108, b: 305, kind: "square" as const },
  { a: 108, b: 12, kind: "trine" as const },
  { a: 340, b: 128, kind: "sextile" as const },
];

type Instrument = { glyph: string; name: string; body: string; badge?: string };

function instruments(forecasts: boolean): Instrument[] {
  return [
    { glyph: "☉", name: "Blueprint", body: "Your year, written from your chart and your goals across 52 weeks, 12 months and 4 quarters." },
    { glyph: "☽", name: "Cosmic Calendar", body: "Year, month, and week views carrying real transits, moon phases, and retrogrades." },
    { glyph: "✎", name: "Journal", body: "Every entry keeps the sky it was written under. On Planner + Oracle, patterns grow from the entries you choose to include." },
    forecasts
      ? { glyph: "✧", name: "Forecasts", body: "Bring in videos from astrologers you follow and see their topics across your year, always credited to them.", badge: "New" }
      : { glyph: "☾", name: "Month Briefs", body: "A short letter for the month ahead, shaped by your chart and the timing of that month." },
    { glyph: "◇", name: "Self-discovery", body: "Follow one question about yourself and compare your days under different skies. Private unless you share it.", badge: "New" },
    { glyph: "◈", name: "Reviews", body: "Look back on a month, a quarter or a year. Quiet stretches are read from the sky you moved through." },
    { glyph: "✦", name: "Stelloquy", body: "An AI guide that knows your chart, your goals, and what you chose to carry forward. Included with Planner + Oracle." },
    { glyph: "⬡", name: "Human Design", body: "Your natal design read alongside the live gates moving through the sky, including resonance and temporary channel connections." },
    { glyph: "▤", name: "Curriculum", body: "Tell it what you're studying. It writes the weeks, then the sessions, one at a time." },
  ];
}

const MEMORY_STEPS: Array<{ label: string; title: string; body: string }> = [
  { label: "Write", title: "Keep a moment with its sky", body: "A line in your journal or a quick check-in is enough. Each one is saved with the moon and transits of that day." },
  { label: "Remember", title: "Meet it again when that sky returns", body: "When the moon comes back to the same sign, Today can bring back what you wrote there before." },
  { label: "Wonder", title: "Follow your own questions", body: "Self-discovery lets you compare days under one sky with ordinary days. What you find is something to wonder about, and never proof of a cause." },
];

const FORECAST_STEP = {
  label: "Follow",
  title: "Keep your astrologers close",
  body: "Save forecasts from the astrologers you trust, with their names on every topic. Later, note what happened for you. Those notes stay private.",
};

function TickerRow({ items }: { items: string[] }) {
  const doubled = [...items, ...items];
  return (
    <div className="relative overflow-hidden border-y border-almanac-line bg-almanac-bg2/60 py-3">
      <div className="flex w-max gap-10 whitespace-nowrap font-almanac-mono text-[0.72rem] tracking-normal text-almanac-ink-dim kairos-ticker-track tabular-nums">
        {doubled.map((item, i) => (
          <span key={i} className="flex items-center gap-10">
            {item}
            <span className="text-[rgba(169,138,239,0.5)]">&middot;</span>
          </span>
        ))}
      </div>
    </div>
  );
}

function NavBar() {
  return (
    <header className="sticky top-0 z-30 border-b border-almanac-line-hi bg-[rgba(10,12,20,0.85)] backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-3 md:px-8">
        <div className="flex items-center gap-2">
          <BrandMark size="header" />
          <span className="flex items-baseline gap-1.5">
            <span className="font-almanac-display text-lg tracking-[0.08em] text-almanac-ink">
              {BRAND.product.toUpperCase()}
            </span>
            <span className="hidden font-almanac-mono text-[0.8rem] font-bold tracking-normal text-almanac-ink sm:inline">
              Planner
            </span>
          </span>
        </div>
        <nav className="hidden items-center gap-7 font-almanac-mono text-[0.84rem] tracking-normal text-almanac-ink-dim md:flex font-semibold">
          <Link href="#memory" className="transition-colors hover:text-almanac-ink">Memory</Link>
          <Link href="#instruments" className="transition-colors hover:text-almanac-ink">Instruments</Link>
          <Link href="/stelloquy" className="transition-colors hover:text-almanac-ink">Stelloquy</Link>
          <Link href="#pricing" className="transition-colors hover:text-almanac-ink">Pricing</Link>
          <Link href="/gift" className="transition-colors hover:text-almanac-ink">Gift</Link>
        </nav>
        <div className="flex items-center gap-2 sm:gap-3">
          <Link
            href="/sign-in"
            className="inline-flex min-h-11 items-center whitespace-nowrap font-almanac-mono text-[0.84rem] tracking-normal text-almanac-ink-dim transition-colors hover:text-almanac-ink font-semibold"
          >
            Sign in
          </Link>
          <Link
            href="#pricing"
            className="inline-flex min-h-11 items-center whitespace-nowrap rounded-full border border-[rgba(169,138,239,0.5)] bg-[rgba(112,75,210,0.2)] px-3 font-almanac-mono text-[0.82rem] tracking-normal text-almanac-starlight transition-colors hover:bg-[rgba(112,75,210,0.35)] sm:px-4 font-semibold"
          >
            Get your year
          </Link>
        </div>
      </div>
    </header>
  );
}

function Hero() {
  const salesCopy = getSalesYearCopy();
  return (
    <section className="relative overflow-hidden border-b border-almanac-line">
      <div className="pointer-events-none absolute inset-0">
        <StarField count={90} seed={11} opacity={0.5} />
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse 60% 50% at 78% 20%, rgba(112,75,210,0.22), transparent 62%), radial-gradient(ellipse 40% 40% at 10% 85%, rgba(78,231,253,0.08), transparent 60%)",
          }}
        />
      </div>

      <div className="relative mx-auto grid max-w-6xl gap-10 px-5 py-16 md:grid-cols-[1.05fr_0.95fr] md:items-center md:px-8 md:py-24">
        <div className="min-w-0 kairos-rise" style={{ animationDelay: "0.05s" }}>
          <Link href="#memory" className="mb-5 inline-flex items-center gap-2 rounded-full border border-[rgba(169,138,239,0.5)] bg-[rgba(112,75,210,0.18)] px-3 py-1.5 font-almanac-mono text-[0.78rem] tracking-normal text-almanac-starlight font-semibold">
            <span className="h-1.5 w-1.5 rounded-full bg-almanac-kairos-hi shadow-[0_0_10px_rgba(169,138,239,0.9)]" />
            {BRAND.product} remembers the last time
          </Link>
          <p className="font-almanac-mono text-[0.84rem] tracking-normal text-almanac-copper-hi font-semibold">
            Your life has its own timing
          </p>
          <h1 className="mt-5 flex flex-wrap items-baseline gap-3 font-almanac-display leading-[0.98] tracking-[0.02em] text-almanac-ink">
            <span className="text-[clamp(2.6rem,7vw,5rem)]">{BRAND.product}</span>
            <span className="font-almanac-mono text-[1.12rem] font-bold tracking-normal text-almanac-ink">
              Planner
            </span>
          </h1>
          <p className="mt-4 max-w-md font-almanac-serif text-2xl leading-snug text-almanac-starlight md:text-[1.7rem]">
            {BRAND.productTagline}
          </p>
          <p className="mt-6 max-w-md text-[0.98rem] leading-7 text-almanac-ink-dim">
            You were born under one sky. The sky keeps moving. Kairos brings your astrology,
            Human Design, the transits ahead, and the life you're building into one living plan
            for your quarters, months, and weeks. When a sky returns, what you wrote under it
            can come back with it.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-4">
            <Link
              href="#pricing"
              className="rounded-full bg-almanac-kairos-hi px-6 py-3 text-sm font-semibold text-almanac-midnight transition-transform hover:scale-[1.02]"
            >
              Plan the next 12 months
            </Link>
            <Link
              href="/stelloquy"
              className="rounded-full border border-almanac-line-hi px-6 py-3 text-sm font-medium text-almanac-ink transition-colors hover:border-[rgba(169,138,239,0.6)] hover:text-almanac-copper-hi"
            >
              Meet Stelloquy &rarr;
            </Link>
          </div>
          {salesCopy.hook ? (
            <p className="mt-5 max-w-md text-[0.92rem] leading-6 text-almanac-copper-hi">
              {salesCopy.hook}{" "}
              <Link
                href="/gift"
                className="whitespace-nowrap underline decoration-almanac-line-hi underline-offset-4 transition-colors hover:text-almanac-ink"
              >
                Or give someone their {salesCopy.sellingYear} &rarr;
              </Link>
            </p>
          ) : null}
          <FieldNotesHeroSignup source="home_hero" />
        </div>

        <div
          className="relative min-w-0 flex items-center justify-center kairos-rise md:justify-end"
          style={{ animationDelay: "0.22s" }}
        >
          <div className="relative w-full max-w-[420px] [&_svg]:h-auto [&_svg]:w-full">
            <div
              className="absolute inset-0 -z-10 rounded-full blur-3xl"
              style={{ background: "radial-gradient(circle, rgba(112,75,210,0.35), transparent 65%)" }}
            />
            <div className="kairos-wheel-spin">
              <EphemerisWheel size={420} natal={HERO_NATAL} transit={HERO_TRANSIT} aspects={HERO_ASPECTS} />
            </div>
          </div>
        </div>
      </div>

      <TickerRow items={buildLiveSkyTicker()} />
    </section>
  );
}

function MemorySection() {
  const steps = isForecastsEnabled() ? [...MEMORY_STEPS, FORECAST_STEP] : MEMORY_STEPS;
  return (
    <section id="memory" className="scroll-mt-16 border-b border-almanac-line py-20 md:py-28">
      <div className="mx-auto max-w-6xl px-5 md:px-8">
        <div className="grid gap-10 md:grid-cols-[1.05fr_0.95fr] md:items-center">
          <div>
            <p className="font-almanac-mono text-[0.84rem] tracking-normal text-almanac-copper-hi font-semibold">
              Astrology with a memory
            </p>
            <h2 className="mt-4 font-almanac-serif text-4xl text-almanac-ink md:text-5xl">
              What was happening the last time?
            </h2>
            <p className="mt-5 max-w-xl text-[0.98rem] leading-7 text-almanac-ink-dim">
              Skies come around again. {BRAND.product} holds what you hoped for and what you
              lived through beside the sky of each day, so you can look back with your own
              words in front of you.
            </p>
          </div>
          <figure className="rounded-2xl border border-almanac-line-hi bg-almanac-bg2/70 p-6 md:p-8">
            <figcaption className="font-almanac-mono text-[0.8rem] font-semibold tracking-normal text-almanac-ink-dim">
              Sample &middot; the moon is back in Pisces
            </figcaption>
            <blockquote className="mt-4 font-almanac-serif text-xl leading-relaxed text-almanac-starlight">
              &ldquo;Canceled Saturday and slept until noon. I felt lighter on Monday than I have in weeks.&rdquo;
            </blockquote>
            <p className="mt-4 text-sm text-almanac-ink-dim">From an entry written four weeks earlier</p>
          </figure>
        </div>
        <ol className={`mt-14 grid gap-8 sm:grid-cols-2 ${steps.length === 4 ? "lg:grid-cols-4" : "lg:grid-cols-3"}`}>
          {steps.map((step) => (
            <li key={step.label} className="border-t border-almanac-line-hi pt-5">
              <p className="font-almanac-mono text-[0.8rem] font-semibold tracking-normal text-almanac-copper-hi">{step.label}</p>
              <h3 className="mt-2 font-almanac-serif text-xl text-almanac-ink">{step.title}</h3>
              <p className="mt-2 text-[0.9rem] leading-6 text-almanac-ink-dim">{step.body}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function InstrumentPanel() {
  return (
    <section id="instruments" className="relative scroll-mt-16 border-b border-almanac-line bg-almanac-bg2/40 py-20 md:py-28">
      <div className="mx-auto max-w-6xl px-5 md:px-8">
        <div className="max-w-2xl">
          <p className="font-almanac-mono text-[0.84rem] tracking-normal text-almanac-copper-hi font-semibold">
            Nine instruments. One living system.
          </p>
          <h2 className="mt-4 font-almanac-serif text-4xl text-almanac-ink md:text-5xl">
            Everything reads from the same sky.
          </h2>
          <p className="mt-4 text-[0.98rem] leading-7 text-almanac-ink-dim">
            Your goals, natal chart, and current timing belong in the same planning system. Every
            surface below shares one chart, one plan year, and one running memory of you.
          </p>
        </div>

        <div className="mt-12 grid grid-cols-1 border-b border-almanac-line md:grid-cols-3">
          {instruments(isForecastsEnabled()).map((item) => (
            <div
              key={item.name}
              className="group relative border-t border-almanac-line px-6 py-8 transition-colors hover:bg-almanac-bg3/60 md:border-l md:[&:nth-child(3n+1)]:border-l-0"
            >
              <span
                className="font-almanac-serif text-3xl text-almanac-copper transition-colors group-hover:text-almanac-copper-hi"
                aria-hidden
              >
                {item.glyph}
              </span>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <h3 className="font-almanac-mono text-[0.9rem] tracking-normal text-almanac-ink font-semibold">
                  {item.name}
                </h3>
                {item.badge ? (
                  <span className="rounded-full border border-almanac-kairos/45 bg-almanac-kairos/15 px-2 py-0.5 font-almanac-mono text-[0.75rem] tracking-normal text-almanac-starlight font-semibold">
                    {item.badge}
                  </span>
                ) : null}
              </div>
              <p className="mt-2 text-[0.85rem] leading-6 text-almanac-ink-dim">{item.body}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function BlueprintDeepDive() {
  const weeks = [
    { label: "W14", tone: "push" },
    { label: "W15", tone: "push" },
    { label: "W16", tone: "rest" },
    { label: "W17", tone: "steady" },
    { label: "W18", tone: "steady" },
    { label: "W19", tone: "push" },
    { label: "W20", tone: "rest" },
  ];
  const toneColor: Record<string, string> = {
    push: "bg-almanac-kairos-hi",
    rest: "bg-[rgba(223,155,63,0.7)]",
    steady: "bg-[rgba(103,152,203,0.6)]",
  };

  return (
    <section className="border-b border-almanac-line py-20 md:py-28">
      <div className="mx-auto grid max-w-6xl gap-12 px-5 md:grid-cols-[0.9fr_1.1fr] md:px-8">
        <div>
          <p className="font-almanac-mono text-[0.84rem] tracking-normal text-almanac-copper-hi font-semibold">
            The blueprint
          </p>
          <h2 className="mt-4 font-almanac-serif text-4xl text-almanac-ink md:text-5xl">
            52 weeks, shaped around you.
          </h2>
          <p className="mt-5 text-[0.98rem] leading-7 text-almanac-ink-dim">
            Your birth date, time, and place produce a real natal chart: ten planetary positions,
            house placements, a precise snapshot of the sky the moment you arrived. That chart, plus
            the actual astronomical weather for your year and the goals you name in your own words,
            becomes a single blueprint, written with AI. Each quarter, month and week has its own
            reason for being what it is.
          </p>
          <Divider glyph="&#9737;" />
          <p className="text-[0.95rem] leading-7 text-almanac-ink-dim">
            Regenerate whenever your year changes shape. Nothing is overwritten. Every version
            is kept, so your history stays intact.
          </p>
        </div>

        <div className="rounded-2xl border border-almanac-line-hi bg-almanac-bg2/70 p-6 md:p-8">
          <p className="font-almanac-mono text-[0.8rem] tracking-normal text-almanac-ink-dim font-semibold">
            Quarter 2 &middot; sample week arc
          </p>
          <div className="mt-5 flex items-end gap-2">
            {weeks.map((w) => (
              <div key={w.label} className="flex flex-1 flex-col items-center gap-2">
                <div
                  className={`w-full rounded-t-md ${toneColor[w.tone]}`}
                  style={{ height: w.tone === "push" ? 92 : w.tone === "rest" ? 40 : 64 }}
                />
                <span className="font-almanac-mono text-[0.62rem] text-almanac-ink-dim tabular-nums">{w.label}</span>
              </div>
            ))}
          </div>
          <div className="mt-5 flex flex-wrap gap-4 font-almanac-mono text-[0.77rem] tracking-normal text-almanac-ink-dim font-semibold">
            <span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-almanac-kairos-hi" /> Push</span>
            <span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-[rgba(103,152,203,0.6)]" /> Steady</span>
            <span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-[rgba(223,155,63,0.7)]" /> Rest</span>
          </div>
          <p className="mt-6 border-t border-almanac-line pt-5 text-[0.88rem] italic leading-6 text-[rgba(193,220,239,0.9)]">
            "Venus stations retrograde on your descendant in week 16, a good stretch to slow
            down. Week 19 could suit a first step on the Q2 goal you named."
          </p>
        </div>
      </div>
    </section>
  );
}

function OracleDeepDive() {
  return (
    <section id="oracle" className="scroll-mt-24 border-b border-almanac-line bg-almanac-bg2/40 py-20 md:py-28">
      <div className="mx-auto grid max-w-6xl gap-12 px-5 md:grid-cols-[1fr_1.1fr] md:px-8 md:items-center">
        <div>
          <p className="font-almanac-mono text-[0.84rem] tracking-normal text-almanac-copper-hi font-semibold">
            Stelloquy &middot; your AI guide
          </p>
          <h2 className="mt-4 font-almanac-serif text-4xl text-almanac-ink md:text-5xl">
            A conversation with your context.
          </h2>
          <p className="mt-5 text-[0.98rem] leading-7 text-almanac-ink-dim">
            Available with Planner + Oracle, Stelloquy opens already knowing your chart, this
            week's transits, the goals you named, and whatever you've chosen to let it remember
            from your journal. Your conversation begins with that context already in place.
          </p>
          <ul className="mt-6 space-y-3 text-[0.9rem] leading-6 text-almanac-ink-dim">
            <li className="flex gap-3"><span className="text-almanac-copper">&middot;</span> Grounded in your actual transits and chart placements.</li>
            <li className="flex gap-3"><span className="text-almanac-copper">&middot;</span> Five interpretive lenses: evolutionary, karmic, psychological, traditional, synthesis.</li>
            <li className="flex gap-3"><span className="text-almanac-copper">&middot;</span> Capture a line or full exchange; you choose whether it feeds Insights, planning, or both.</li>
          </ul>
          <Link
            href="/stelloquy"
            className="mt-7 inline-flex min-h-11 items-center rounded-full border border-[rgba(169,138,239,0.5)] px-5 text-sm font-medium text-almanac-ink transition-colors hover:bg-[rgba(112,75,210,0.16)] hover:text-almanac-copper-hi"
          >
            Explore Stelloquy &rarr;
          </Link>
        </div>

        <div className="rounded-2xl border border-almanac-line-hi bg-[rgba(10,12,20,0.8)] p-6 shadow-[0_20px_60px_rgba(0,0,0,0.35)] md:p-7">
          <p className="font-almanac-mono text-[0.77rem] tracking-normal text-almanac-ink-dim font-semibold">
            Sample exchange
          </p>
          <div className="mt-4 space-y-4">
            <div className="ml-auto max-w-[85%] rounded-2xl rounded-tr-sm border border-[rgba(112,75,210,0.4)] bg-[rgba(112,75,210,0.15)] px-4 py-3 text-sm leading-6 text-almanac-ink">
              I've been pulled in two directions about my creative work. Focus on one thing, or keep both going?
            </div>
            <div className="max-w-[92%] space-y-3 rounded-2xl rounded-tl-sm border border-almanac-line-hi bg-almanac-bg2/80 px-4 py-4">
              <p className="text-[0.78rem] font-semibold text-[rgba(199,179,245,0.8)]">
                Stelloquy &middot; grounded in your chart, your goals, your memory
              </p>
              <p className="text-sm leading-7 text-almanac-ink-dim">
                Saturn trine your Midheaven is exact right now, which is often read as a time to
                steady what you have. Jupiter meeting your Cancer Moon through June adds another
                note: how each project feels may matter as much as the strategy.
              </p>
              <p className="text-sm leading-7 text-almanac-ink-dim">
                You wrote in your Year Vision that you wanted to stop holding back on work you
                care about. I'd start there.
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                {["Saturn △ Midheaven", "Jupiter ☌ Moon", "Year Vision"].map((tag) => (
                  <span key={tag} className="rounded-full border border-almanac-line-hi bg-[rgba(10,12,20,0.7)] px-2.5 py-0.5 text-[0.62rem] text-almanac-ink-dim">
                    {tag}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function Manifesto() {
  return (
    <section className="relative overflow-hidden border-b border-almanac-line py-24 md:py-32">
      <div className="pointer-events-none absolute inset-0">
        <StarField count={50} seed={23} opacity={0.3} />
      </div>
      <div className="relative mx-auto max-w-3xl px-5 text-center md:px-8">
        <p className="font-almanac-mono text-[0.82rem] tracking-normal text-almanac-copper-hi font-semibold">
          Anti-hustle, on principle
        </p>
        <p className="mt-8 font-almanac-serif text-3xl leading-[1.35] text-almanac-ink md:text-4xl">
          Rest belongs in the plan. Timing is data you can work with. {BRAND.product} helps you
          understand the season you're in and plan your year from there.
        </p>
        <p className="mx-auto mt-10 max-w-xl text-[0.95rem] leading-7 text-almanac-ink-dim">
          How it works: software calculates the sky from astronomical data, and AI helps write
          your Blueprint, reviews and {BRAND.oracle} replies. It is a tool for reflection that you can use
          on its own or alongside readings from a human astrologer.
        </p>
      </div>
    </section>
  );
}

function PricingTeaser({ isSignedIn }: { isSignedIn: boolean }) {
  const managePlanHref = settingsPlanHref(isIaSettingsEnabled());
  return (
    <section id="pricing" className="scroll-mt-24 py-20 md:py-28">
      <div className="mx-auto max-w-6xl px-5 md:px-8">
        <div className="max-w-2xl">
          <p className="font-almanac-mono text-[0.84rem] tracking-normal text-almanac-copper-hi font-semibold">
            Begin where you are
          </p>
          <h2 className="mt-4 font-almanac-serif text-4xl text-almanac-ink md:text-5xl">
            Choose your planning window—or begin with a personalized reading.
          </h2>
          <p className="mt-5 text-[0.98rem] leading-7 text-almanac-ink-dim">
            The Personalized Birth-Chart Week Reading is a one-time, dated reading built from your
            natal chart and the current sky. It stays in your account to revisit—no card,
            countdown, or automatic charge. It does not include your Blueprint, Life Areas, Goals,
            journal, Stelloquy, or the Kairos planning workflow.
          </p>
        </div>

        <div className="mt-12 grid gap-6 lg:grid-cols-3">
          <div className="flex flex-col rounded-2xl border border-almanac-line-hi bg-almanac-bg2/45 p-7 md:p-8">
            <p className="font-almanac-mono text-[0.8rem] tracking-normal text-almanac-copper-hi font-semibold">
              Personalized Birth-Chart Week Reading
            </p>
            <h3 className="mt-2 font-almanac-serif text-2xl text-almanac-ink">A seven-day reading to keep</h3>
            <p className="mt-3 flex-1 text-[0.9rem] leading-6 text-almanac-ink-dim">
              Your natal chart, the current sky, seven daily invitations, and a reflection to
              carry. This is a reading—not temporary access to the Kairos app.
            </p>
            <div className="mt-6 flex items-baseline gap-2">
              <span className="font-almanac-display text-4xl text-almanac-ink">$0</span>
              <span className="text-sm text-almanac-ink-dim">one persistent reading</span>
            </div>
            <ul className="mt-6 space-y-2 text-[0.85rem] leading-6 text-almanac-ink-dim">
              {["One dated birth-chart reading", "Seven daily sky notes", "Keep it and return whenever you like"].map((feature) => (
                <li key={feature} className="flex gap-2">
                  <span className="mt-1 text-almanac-copper">&middot;</span>
                  <span>{feature}</span>
                </li>
              ))}
            </ul>
            <Link
              href="/sign-up?redirect_url=/onboarding"
              className="mt-7 inline-flex min-h-11 items-center justify-center rounded-full border border-almanac-line-hi px-5 text-sm font-semibold text-almanac-ink transition-colors hover:border-almanac-copper/60"
            >
              Get my week reading
            </Link>
          </div>

          {COMMERCE_TIERS.map((tier) => (
            <div
              key={tier.key}
              className={`relative flex flex-col rounded-2xl border p-7 md:p-8 ${ tier.oracleEnabled ? "border-almanac-copper/55 bg-[rgba(112,75,210,0.14)] shadow-[0_20px_60px_rgba(54,33,112,0.2)]" : "border-almanac-line-hi bg-almanac-bg2/60" }`}
            >
              {tier.oracleEnabled ? (
                <span className="absolute right-5 top-5 rounded-full bg-almanac-kairos-hi px-3 py-1 font-almanac-mono text-[0.75rem] font-bold tracking-normal text-almanac-midnight">
                  Complete experience
                </span>
              ) : null}
              <p className="font-almanac-mono text-[0.8rem] tracking-normal text-almanac-copper-hi font-semibold">
                {tier.oracleEnabled ? "Planner + Stelloquy" : "Personalized planner"}
              </p>
              <h3 className="mt-2 font-almanac-serif text-2xl text-almanac-ink">{tier.name}</h3>
              <p className="mt-3 flex-1 text-[0.9rem] leading-6 text-almanac-ink-dim">{tier.tagline}</p>

              <div className="mt-6 flex items-baseline gap-2">
                <span className="font-almanac-display text-4xl text-almanac-ink">
                  {formatUsd(tier.monthlyPriceCents)}
                </span>
                <span className="text-sm text-almanac-ink-dim">/mo, or {formatUsd(tier.annualPriceCents)}/yr</span>
              </div>

              <p className="mt-3 text-[0.78rem] leading-5 text-almanac-ink-dim">
                Monthly shows your current Blueprint week plus the next four Blueprint weeks.
                Annual unlocks the full canonical Blueprint.
                {tier.oracleEnabled ? " Planner + Oracle includes Stelloquy." : null}
              </p>

              <ul className="mt-6 space-y-2 text-[0.85rem] leading-6 text-almanac-ink-dim">
                {tier.features.slice(0, 4).map((f) => (
                  <li key={f} className="flex gap-2">
                    <span className="mt-1 text-almanac-copper">&middot;</span>
                    <span>{f}</span>
                  </li>
                ))}
              </ul>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                {isSignedIn ? (
                  <Link
                    href={managePlanHref}
                    className="rounded-full bg-almanac-kairos-hi px-5 py-2.5 text-sm font-semibold text-almanac-midnight"
                  >
                    Manage plan
                  </Link>
                ) : (
                  <Link
                    href="/sign-up?redirect_url=/pricing"
                    className="inline-flex min-h-11 items-center rounded-full bg-almanac-kairos-hi px-5 text-sm font-semibold text-almanac-midnight transition-transform hover:scale-[1.02]"
                  >
                    {tier.oracleEnabled ? "Choose Planner + Stelloquy" : "Choose my planner"}
                  </Link>
                )}
                <Link
                  href="/pricing"
                  className="text-sm text-almanac-ink-dim underline decoration-almanac-line-hi underline-offset-4 transition-colors hover:text-almanac-ink"
                >
                  Full plan comparison
                </Link>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function MarketingFooter() {
  const copyrightYear = new Date().getFullYear();
  return (
    <footer className="border-t border-almanac-line py-10">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-5 md:flex-row md:items-center md:justify-between md:px-8">
        <div className="flex items-center gap-2">
          <BrandMark size="footer" />
          <span className="font-almanac-display text-sm tracking-[0.08em] text-almanac-ink">
            {BRAND.product.toUpperCase()}
          </span>
        </div>
        <nav className="flex flex-wrap gap-x-6 gap-y-2 font-almanac-mono text-[0.82rem] tracking-normal text-almanac-ink-dim font-semibold">
          <Link href="/stelloquy" className="transition-colors hover:text-almanac-ink">Stelloquy</Link>
          <Link href="/gift" className="transition-colors hover:text-almanac-ink">Give a gift</Link>
          <Link href="/contact" className="transition-colors hover:text-almanac-ink">Contact</Link>
          <Link href="/privacy" className="transition-colors hover:text-almanac-ink">Privacy</Link>
          <Link href="/terms" className="transition-colors hover:text-almanac-ink">Terms</Link>
        </nav>
        <p className="font-almanac-mono text-[0.8rem] tracking-normal text-[rgba(110,109,124,0.7)] font-semibold">
          &copy; {copyrightYear} {BRAND.product}
        </p>
      </div>
    </footer>
  );
}

export function KairosHome({ isSignedIn }: Props) {
  return (
    <div className="bg-almanac-bg text-almanac-ink">
      <FunnelAttributionCapture />
      <NavBar />
      <Hero />
      <MemorySection />
      <InstrumentPanel />
      <BlueprintDeepDive />
      <OracleDeepDive />
      <Manifesto />
      <PricingTeaser isSignedIn={isSignedIn} />
      <FieldNotesFooterSignup variant="almanac" source="home_footer" />
      <MarketingFooter />
    </div>
  );
}
