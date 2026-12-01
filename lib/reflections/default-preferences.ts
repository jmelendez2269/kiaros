export interface ExistingReflectionPreferences {
  timezone: string | null
  automatic: boolean
  include_goals: boolean
}

export interface SeededReflectionPreferences {
  timezone: string
  automatic: boolean
  include_goals: boolean
}

/**
 * The reflection preferences a Blueprint write saves. A member whose row
 * already has a timezone has confirmed their preferences (in Reflections, or
 * through an earlier Blueprint), so their timezone and both switches are kept
 * as they are: a yearly rollover, write-ahead or regeneration never turns
 * automatic reflections or goals back on, and never invalidates prepared
 * reflections. Only a first-time seed turns both on, in `fallbackTimezone`.
 */
export function seedReflectionPreferences(
  existing: ExistingReflectionPreferences | null,
  fallbackTimezone: string
): SeededReflectionPreferences {
  if (existing && typeof existing.timezone === 'string' && existing.timezone.length > 0) {
    return { timezone: existing.timezone, automatic: existing.automatic, include_goals: existing.include_goals }
  }
  return { timezone: fallbackTimezone, automatic: true, include_goals: true }
}
