import type { LunarPhase } from '@/types/blueprint'

const LUNAR_PHASES: readonly LunarPhase[] = ['new', 'waxing-crescent', 'first-quarter', 'waxing-gibbous', 'full', 'waning-gibbous', 'last-quarter', 'waning-crescent']

/** A stored phase ("Waxing Crescent", "Full Moon", "waxing-crescent") as the moon drawing reads it, or null. */
export function phaseKey(phase: string | null | undefined): LunarPhase | null {
  if (!phase) return null
  const key = phase.trim().toLowerCase().replace(/\s+moon$/, '').replace(/[\s_]+/g, '-')
  return LUNAR_PHASES.includes(key as LunarPhase) ? (key as LunarPhase) : null
}
