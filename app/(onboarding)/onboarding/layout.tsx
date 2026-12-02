import { OnboardingProgressBar } from "./_components/progress-bar";
import { OnboardingStepFade } from "./_components/step-fade";
import { Stars } from "@/components/insights/HomeParts";
import { SkyRing } from "@/components/shared/Sky";
import { BRAND } from "@/lib/brand";

export default async function OnboardingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="page-wrapper relative flex items-center justify-center overflow-hidden px-4 py-12">
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <Stars seed={401} count={60} />
        <div className="ob-halo-sky absolute left-1/2 top-[-18rem] h-[36rem] w-[36rem] -translate-x-1/2 rounded-full" />
      </div>
      <div className="relative w-full max-w-3xl">
        <div className="ob-head mb-10 text-center">
          <SkyRing className="mb-5 h-16 w-16" />
          <p className="shell-kicker mb-3">Life OS Setup</p>
          <h1 className="font-serif text-4xl text-bone md:text-5xl">Build your timing system.</h1>
          <p className="mx-auto mt-3 max-w-2xl text-base leading-7 text-bone-muted">
            This planner is meant to be personal. Not generic. Not one-size-fits-all. These next
            steps help {BRAND.product} understand your timing, your focus, and what this season of life is
            actually asking of you.
          </p>
          <OnboardingProgressBar />
        </div>

        <div className="ob-panel shell-panel relative px-6 py-8 md:px-10 md:py-10">
          <OnboardingStepFade>{children}</OnboardingStepFade>
        </div>

        <div className="mt-6 text-center text-sm text-bone-muted">
          <p>You can refine these layers later as the system evolves with you.</p>
        </div>
      </div>
    </div>
  );
}
