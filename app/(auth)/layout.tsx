import { Stars } from "@/components/insights/HomeParts";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="page-wrapper relative flex min-h-screen items-center justify-center overflow-hidden px-4 py-10 sm:px-6">
      {/* A night sky behind the form: stars, a soft halo and a slow ring. */}
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <Stars seed={613} count={70} />
        <div className="ob-halo-sky absolute left-1/2 top-[-14rem] h-[34rem] w-[34rem] -translate-x-1/2 rounded-full" />
        <div className="absolute inset-x-0 bottom-0 h-px" style={{ background: "linear-gradient(90deg, transparent, hsl(var(--leather-400) / 0.5), transparent)" }} />
      </div>
      <div className="relative w-full max-w-lg">
        <svg aria-hidden viewBox="0 0 120 120" className="ob-ring mx-auto mb-6 h-14 w-14">
          <circle cx="60" cy="60" r="52" fill="none" stroke="hsl(var(--leather-300) / 0.35)" strokeDasharray="2 6" />
          <circle cx="60" cy="60" r="34" fill="none" stroke="hsl(var(--leather-300) / 0.5)" />
          <circle cx="60" cy="60" r="7" fill="hsl(var(--leather-200))" style={{ filter: "drop-shadow(0 0 8px hsl(var(--leather-300)))" }} />
          <circle cx="112" cy="60" r="3.5" fill="hsl(var(--leather-200))" />
        </svg>
        <div className="ob-panel ob-head shell-panel-hero px-6 py-8 sm:px-8 sm:py-10">
          {children}
        </div>
        <p className="ob-head mt-6 text-center text-sm text-bone-muted/80">
          Your chart, your goals, and the real sky of your year.
        </p>
      </div>
    </div>
  );
}
