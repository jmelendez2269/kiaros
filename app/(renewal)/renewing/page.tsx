"use client";

import { BuildingOrrery } from "@/components/onboarding/BuildingOrrery";
import { Stars } from "@/components/insights/HomeParts";
import { SkyRing } from "@/components/shared/Sky";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

const POLL_TIMEOUT_MS = 10 * 60 * 1000;
const POLL_INTERVAL_MS = 8000;

const SLIDES = [
  {
    kicker: "Your new planner",
    title: "Built fresh from your chart and this year's sky",
    body: "The same natal chart, the same goals you've been working with — now mapped to a brand new year of transits. Your arc continues; the timing is new.",
  },
  {
    kicker: "Continuity",
    title: "Your history carries forward",
    body: "Your journal, saved captures, areas, and goals persist into the new year. The Blueprint updates; your customer-authored record doesn't start over. Stelloquy remains a Planner + Oracle feature.",
  },
  {
    kicker: "A new blueprint",
    title: "A canonical year of real timing",
    body: "This year's activation windows, rest periods, and quarter themes are calculated from actual ephemeris data. Annual access unlocks the full canonical Blueprint; monthly access shows the current week plus the next four.",
  },
  {
    kicker: "Cosmic Calendar",
    title: "Your year as a living map",
    body: "The updated calendar will reflect this year's transits, moon phases, and timing windows — so you can see what's coming and plan with intention from the start.",
  },
];

/**
 * ?year=2027&ahead=1 writes next year's Blueprint ahead of December 1 (or again
 * before the year begins) and returns to it; without it, this is the Dec 1 roll.
 */
function readAheadParams(): { year: number; mockToday: string | null } | null {
  if (typeof window === "undefined") return null;
  const params = new URLSearchParams(window.location.search);
  const year = Number(params.get("year"));
  if (params.get("ahead") !== "1" || !Number.isInteger(year)) return null;
  return { year, mockToday: params.get("mockToday") };
}

export default function RenewingPage() {
  const router = useRouter();
  const hasFired = useRef(false);

  const [failed, setFailed] = useState(false);
  const [errorDetail, setErrorDetail] = useState("");
  const [slideIndex, setSlideIndex] = useState(0);
  const [plannerYear, setPlannerYear] = useState<number | null>(null);
  const [started, setStarted] = useState(false);

  useEffect(() => {
    const id = setInterval(() => {
      setSlideIndex((i) => (i + 1) % SLIDES.length);
    }, 7000);
    return () => clearInterval(id);
  }, []);

  async function startRollover() {
    const ahead = readAheadParams();
    if (ahead) setPlannerYear(ahead.year);
    try {
      const res = ahead
        ? await fetch("/api/blueprint/write-ahead", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ year: ahead.year, mockToday: ahead.mockToday }),
          })
        : await fetch("/api/blueprint/rollover", { method: "POST" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setErrorDetail((data as { error?: string }).error ?? "Rollover request failed. Please try again.");
        setFailed(true);
        return;
      }
      const data = await res.json();
      if (data.plannerYear) {
        setPlannerYear(data.plannerYear);
      }
    } catch {
      setErrorDetail("Couldn't reach the server. Check your connection and try again.");
      setFailed(true);
      return;
    }

    setStarted(true);
    const startedAt = Date.now();
    let pollCount = 0;
    const poll = setInterval(async () => {
      pollCount++;
      if (Date.now() - startedAt > POLL_TIMEOUT_MS) {
        clearInterval(poll);
        setErrorDetail("Generation is taking longer than expected. Please try again.");
        setFailed(true);
        return;
      }
      try {
        const res = await fetch(ahead ? `/api/blueprint/status?year=${ahead.year}` : "/api/blueprint/status");
        if (!res.ok) {
          clearInterval(poll);
          setErrorDetail(`Status check failed (HTTP ${res.status}). Please try again.`);
          setFailed(true);
          return;
        }
        const data = await res.json();
        console.log(`[renewing] Poll #${pollCount}: status = ${data.status}`);
        
        // Capture planner year from status response
        if (data.plannerYear && !plannerYear) {
          setPlannerYear(data.plannerYear);
        }

        if (data.status === "ready" || data.status === "error") {
          clearInterval(poll);
          if (data.status === "error") {
            setErrorDetail(data.error || "Something went wrong during generation.");
            setFailed(true);
            return;
          }
          router.replace(ahead ? `/blueprint?year=${ahead.year}` : "/today");
        }
      } catch {
        clearInterval(poll);
        setErrorDetail("Lost connection while waiting. Please try again.");
        setFailed(true);
      }
    }, POLL_INTERVAL_MS);
  }

  useEffect(() => {
    if (hasFired.current) return;
    hasFired.current = true;
    startRollover();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleRetry() {
    setFailed(false);
    setStarted(false);
    setErrorDetail("");
    hasFired.current = false;
    await startRollover();
  }

  if (failed) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="shell-panel max-w-sm space-y-6 px-6 py-10 text-center">
          <div aria-hidden className="ob-quiet mx-auto grid h-16 w-16 place-items-center rounded-full font-serif text-3xl text-leather-200">☾</div>
          <h2 className="font-serif text-3xl text-bone">Something went wrong</h2>
          <p className="text-bone-muted">
            Your new year planner couldn&apos;t be generated right now. It&apos;s worth trying again — your existing data is safe.
          </p>
          {errorDetail && (
            <p className="rounded-xl bg-stone-950/60 p-3 text-sm text-bone-muted/80">{errorDetail}</p>
          )}
          <button
            onClick={handleRetry}
            className="mt-4 rounded-2xl border border-leather-400/50 bg-leather-500/35 px-6 py-3 font-medium text-bone shadow-glow hover:bg-leather-500/45"
          >
            Try again
          </button>
          <a href="/today" className="block text-sm text-bone-muted underline underline-offset-4">Go to Today</a>
        </div>
      </div>
    );
  }

  const slide = SLIDES[slideIndex];

  return (
    <div className="flex min-h-[80vh] flex-col items-center justify-center gap-10 px-4 py-12">
      <div className="ob-head space-y-2 text-center">
        <SkyRing className="mb-4 h-14 w-14" />
        <p className="shell-kicker">New year, new blueprint</p>
        <h2 className="font-serif text-3xl text-bone">
          Building your {plannerYear ?? new Date().getFullYear()} planner
        </h2>
        <p className="mx-auto max-w-sm text-sm text-bone-muted">
          This takes <strong className="text-bone/80">5–15 minutes</strong> and carries on in the background. Your existing journal,
          goals, and saved captures are all still here.
        </p>
      </div>

      {started && (
        <a href="/today" className="inline-flex min-h-12 items-center rounded-full bg-leather-300 px-7 py-3 font-semibold text-stone-950 hover:bg-leather-200">
          Keep using Kairos while it builds
        </a>
      )}

      <div className="w-full max-w-xs space-y-4">
        <div className="flex justify-center">
          <BuildingOrrery size={200} />
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-stone-900/90 ring-1 ring-white/10">
          <div className="h-full w-1/3 rounded-full bg-gradient-to-r from-leather-500 via-leather-300 to-leather-500 animate-[loading-bar_2s_ease-in-out_infinite]" />
        </div>
        <div className="flex items-center justify-between text-xs text-bone-muted/60 font-semibold">
          <span>Reading this year&apos;s transits</span>
          <span>Shaping your year</span>
        </div>
      </div>

      <div className="w-full max-w-md">
        <div className="shell-panel relative overflow-hidden px-8 py-10 text-center">
          <Stars seed={slideIndex * 17 + 9} count={14} />
          <div key={slideIndex} className="ob-slide relative">
            <p className="shell-kicker mb-2">{slide.kicker}</p>
            <h3 className="mb-3 font-serif text-[1.4rem] leading-snug text-bone">{slide.title}</h3>
            <p className="text-sm leading-relaxed text-bone-muted">{slide.body}</p>
          </div>

          <div className="relative mt-8 flex items-center justify-center gap-1.5">
            {SLIDES.map((_, i) => (
              <button
                key={i}
                onClick={() => setSlideIndex(i)}
                className={`h-1.5 rounded-full transition-all duration-300 ${ i === slideIndex ? "w-5 bg-leather-400" : "w-1.5 bg-stone-600 hover:bg-stone-500" }`}
                aria-label={`Slide ${i + 1}`}
              />
            ))}
          </div>
        </div>
      </div>

      <style jsx>{`
        @keyframes loading-bar {
          0% { transform: translateX(-110%); }
          100% { transform: translateX(210%); }
        }
      `}</style>
    </div>
  );
}
