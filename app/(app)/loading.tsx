import { BuildingOrrery } from '@/components/onboarding/BuildingOrrery'

/** While a page in the app loads: a small orrery turning, and nothing else asked of you. */
export default function AppLoading() {
  return (
    <div role="status" aria-live="polite" className="sky-state flex min-h-[60vh] flex-col items-center justify-center gap-5">
      <BuildingOrrery size={120} />
      <p className="font-serif text-[1.05rem] text-bone-muted">Reading the sky…</p>
    </div>
  )
}
