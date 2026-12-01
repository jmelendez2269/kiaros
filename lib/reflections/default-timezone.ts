import { validTimezone } from './periods.ts'

export interface ReflectionTimezoneSources {
  /** The member's current reflections timezone, if they already have one. */
  existing?: string | null
  /** The planner location override's timezone, from Settings. */
  plannerTz?: string | null
  /** The browser's timezone, sent when onboarding starts the first Blueprint. */
  localTz?: string | null
  /** The birthplace's timezone: the last resort, since it is where they were born, not where they live. */
  birthTz?: string | null
}

/**
 * Picks the timezone reflections are prepared in when a Blueprint is written.
 * A timezone the member already has is kept, so a yearly rollover or a
 * regeneration never moves it. Returns null when none of the sources is a
 * real zone name; the caller supplies the app-wide fallback.
 */
export function chooseReflectionTimezone(sources: ReflectionTimezoneSources): string | null {
  const candidates = [sources.existing, sources.plannerTz, sources.localTz, sources.birthTz]
  return candidates.find((tz): tz is string => typeof tz === 'string' && tz.length > 0 && validTimezone(tz)) ?? null
}
