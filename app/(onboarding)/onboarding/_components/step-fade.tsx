"use client";

import { usePathname } from "next/navigation";

/** Each step fades in as it opens. Opacity only, so a step's fixed overlays keep the viewport as their frame. */
export function OnboardingStepFade({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return (
    <div key={pathname} className="ob-step">
      {children}
    </div>
  );
}
