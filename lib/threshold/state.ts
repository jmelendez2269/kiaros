/**
 * Year threshold: when a member is invited to cross from one planner year
 * into the next. Pure, so it is unit-testable; the loader lives in ./load.
 *
 * The planner year rolls on Dec 1 (America/New_York). From then on a member
 * who had a Blueprint for the year that is closing is invited to cross:
 * look back at it, choose what to carry, set new intentions, and only then
 * build (or rebuild) the new year's Blueprint. Nothing generates on its own.
 */

export interface ThresholdInvitation {
  /** The planner year being entered. */
  planYear: number
  /** The year that is closing. */
  priorYear: number
  /** True when no Blueprint row exists yet for planYear. */
  pending: boolean
}

export interface ThresholdStateInput {
  currentPlannerYear: number
  /** Planner access covers currentPlannerYear. */
  hasAccessToCurrentYear: boolean
  /** The member finished the threshold for currentPlannerYear. */
  thresholdCompleted: boolean
  /** A ready Blueprint exists for currentPlannerYear - 1. */
  hadPriorYearBlueprint: boolean
  /** Any Blueprint row (any status) exists for currentPlannerYear. */
  hasCurrentYearBlueprint: boolean
  /** Today's date in America/New_York, YYYY-MM-DD. */
  todayET: string
}

/**
 * How long a member whose new-year Blueprint already exists keeps being
 * invited. A member still waiting on one is invited for as long as it takes.
 */
export function inviteWindowEnds(planYear: number): string {
  return `${planYear}-01-31`
}

export function thresholdInvitation(input: ThresholdStateInput): ThresholdInvitation | null {
  const planYear = input.currentPlannerYear
  if (!input.hasAccessToCurrentYear) return null
  if (input.thresholdCompleted) return null
  // A new member onboarded straight into this year: nothing to cross from.
  if (!input.hadPriorYearBlueprint) return null

  const pending = !input.hasCurrentYearBlueprint
  if (!pending && input.todayET > inviteWindowEnds(planYear)) return null
  return { planYear, priorYear: planYear - 1, pending }
}

/**
 * Once the calendar year itself has turned, a member still waiting on this
 * year's Blueprint has nothing current to look at, so the app sends them to
 * the threshold rather than an empty Today. In December the closing year is
 * still in progress, so they stay where they are and are only invited.
 */
export function shouldSendToThreshold(invitation: ThresholdInvitation | null, todayET: string): boolean {
  return Boolean(invitation?.pending) && Number(todayET.slice(0, 4)) >= (invitation?.planYear ?? Infinity)
}

/**
 * Which part of the crossing the member is in. In December the closing year
 * is still being lived ("closing"); from Jan 1 it is whole and its full
 * Unwrapped can open ("open"). The invitation pops up once in each part.
 */
export type InvitationPhase = 'closing' | 'open'

export function invitationPhase(planYear: number, todayET: string): InvitationPhase {
  return Number(todayET.slice(0, 4)) >= planYear ? 'open' : 'closing'
}

/**
 * Dec 1 through Jan 31 of the planner year: the only stretch in which a member
 * who already has a Blueprint can still be invited. Outside it an invitation
 * is only possible for a member whose plan_year is behind.
 */
export function inCrossingSeason(plannerYear: number, todayET: string): boolean {
  return todayET <= inviteWindowEnds(plannerYear)
}

export function todayInNewYork(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/New_York',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
}

/** Intentions as the member writes them; blank strings become null. */
export interface ThresholdIntentions {
  word_of_year: string | null
  year_vision: string | null
  what_to_release: string | null
}

export function cleanIntention(value: string | null | undefined): string | null {
  const trimmed = (value ?? '').trim()
  return trimmed ? trimmed : null
}
