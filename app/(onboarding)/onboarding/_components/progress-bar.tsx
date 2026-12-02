"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { ONBOARDING_STEPS } from "@/lib/constants";
import {
  ONBOARDING_STEPS_IA5,
  readIa5GeneratingMode,
  readIa5OnboardingPath,
  type Ia5OnboardingPath,
} from "@/lib/onboarding/ia-onboarding-routes";
import { iaOnboarding5FlagEnabled } from "@/lib/onboarding/ia-onboarding-flag";
import { ia5PathFromAccessWindow } from "@/lib/onboarding/ia5-ui";
import { writeIa5OnboardingPath } from "@/lib/onboarding/ia-onboarding-routes";

function WeekReadingProgressBar() {
  return (
    <div className="mt-6 space-y-2">
      <div className="flex justify-between text-[0.8125rem] text-bone-muted/70 font-semibold">
        <span>Week reading</span>
        <span>Ready</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-stone-800">
        <div className="h-full w-full rounded-full bg-leather-400" />
      </div>
    </div>
  );
}

function NumericProgressBar({
  title,
  stepNumber,
  total,
}: {
  title: string;
  stepNumber: number;
  total: number;
}) {
  const progressPercent = total > 1 ? ((stepNumber - 1) / (total - 1)) * 100 : 100;
  return (
    <div className="mx-auto mt-7 max-w-md space-y-3">
      <div className="flex justify-between text-[0.8125rem] text-bone-muted/70 font-semibold">
        <span>{title}</span>
        <span>
          {stepNumber} of {total}
        </span>
      </div>
      {/* The steps as a small constellation: passed stars lit, this one glowing. */}
      <div className="relative h-5" role="progressbar" aria-valuemin={1} aria-valuemax={total} aria-valuenow={stepNumber} aria-label={`Step ${stepNumber} of ${total}`}>
        <div className="absolute inset-x-2 top-1/2 h-px -translate-y-1/2 bg-stone-700" />
        <div className="absolute left-2 top-1/2 h-px -translate-y-1/2 bg-gradient-to-r from-leather-500 to-leather-300 transition-all duration-700" style={{ width: `calc((100% - 1rem) * ${progressPercent / 100})` }} />
        <div className="absolute inset-0 flex items-center justify-between">
          {Array.from({ length: total }, (_, i) => {
            const n = i + 1;
            const state = n < stepNumber ? "done" : n === stepNumber ? "now" : "ahead";
            return (
              <span
                key={n}
                aria-hidden
                className={`relative block rounded-full transition-all duration-500 ${ state === "now" ? "ob-star-now h-3.5 w-3.5 bg-leather-200" : state === "done" ? "h-2.5 w-2.5 bg-leather-300" : "h-2 w-2 border border-stone-500 bg-stone-900" }`}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}

function NeutralProgressBar({ title }: { title: string }) {
  return (
    <div className="mt-6 space-y-2">
      <div className="text-[0.8125rem] text-bone-muted/70 font-semibold">
        <span>{title}</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-stone-800">
        <div className="h-full w-[20%] rounded-full bg-leather-400 transition-all duration-500" />
      </div>
    </div>
  );
}

export function OnboardingProgressBar() {
  const pathname = usePathname();
  const ia5 = iaOnboarding5FlagEnabled(process.env.NEXT_PUBLIC_IA_ONBOARDING5);
  const [ia5Path, setIa5Path] = useState<Ia5OnboardingPath | null>(null);
  const [ia5GeneratingMode, setIa5GeneratingMode] = useState<ReturnType<typeof readIa5GeneratingMode>>(null);

  useEffect(() => {
    if (!ia5) return;
    const stored = readIa5OnboardingPath();
    setIa5Path(stored);
    setIa5GeneratingMode(readIa5GeneratingMode());

    if (stored || pathname !== "/onboarding") return;

    void (async () => {
      try {
        const res = await fetch("/api/profile", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as { access_window?: { state: string } | null };
        const inferred = ia5PathFromAccessWindow(
          data.access_window as { state: "active" | "read_only" | "expired" | "revoked" } | null,
        );
        writeIa5OnboardingPath(inferred);
        setIa5Path(inferred);
      } catch {
        // Keep neutral label until complete POST persists path.
      }
    })();
  }, [ia5, pathname]);

  if (pathname === "/onboarding/generating-week") {
    return <WeekReadingProgressBar />;
  }

  if (pathname === "/onboarding/generating" && ia5) {
    if (ia5GeneratingMode === "week") {
      return <WeekReadingProgressBar />;
    }
    const total = ONBOARDING_STEPS_IA5.length;
    return <NumericProgressBar title="Building" stepNumber={total} total={total} />;
  }

  if (pathname === "/onboarding" && ia5) {
    const title = ONBOARDING_STEPS_IA5[0].title;
    if (ia5Path === "free") {
      return <NumericProgressBar title={title} stepNumber={1} total={2} />;
    }
    if (ia5Path === "paid") {
      return <NumericProgressBar title={title} stepNumber={1} total={ONBOARDING_STEPS_IA5.length} />;
    }
    return <NeutralProgressBar title={title} />;
  }

  const steps = ia5 ? ONBOARDING_STEPS_IA5 : ONBOARDING_STEPS;
  if (pathname === "/onboarding/generating") {
    return <NumericProgressBar title="Building" stepNumber={steps.length} total={steps.length} />;
  }
  const currentStep = steps.find((s) => s.path === pathname);
  const stepNumber = currentStep?.step ?? 1;
  const stepTitle = currentStep?.title ?? "";
  const total = steps.length;

  return <NumericProgressBar title={stepTitle} stepNumber={stepNumber} total={total} />;
}
