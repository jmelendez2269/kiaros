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
  /**
   * What the member's access means for crossing:
   * - covered: access reaches planYear; they can set intentions and build.
   * - ending: access reaches planYear but ends before it begins and won't
   *   renew by itself; they can build, and are offered an early renewal.
   * - lapsed: access no longer reaches planYear; they can look back at the
   *   closing year and are pointed to a plan for the new one.
   */
  access: ThresholdAccess
}

export type ThresholdAccess = 'covered' | 'ending' | 'lapsed'

export interface ThresholdStateInput {
  currentPlannerYear: number
  /** Planner access covers currentPlannerYear. */
  hasAccessToCurrentYear: boolean
  /** No access to currentPlannerYear, but the member has had planner access (it ended). */
  lapsed?: boolean
  /** An early renewal is on offer: access ends before currentPlannerYear begins and won't renew by itself. */
  renewalOffered?: boolean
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
  if (input.thresholdCompleted) return null
  // A new member onboarded straight into this year: nothing to cross from.
  if (!input.hadPriorYearBlueprint) return null

  const pending = !input.hasCurrentYearBlueprint
  if (!input.hasAccessToCurrentYear) {
    // Access that ended still earns the look back at the year they lived,
    // through the crossing season only; after that the lapsed banner speaks.
    if (!input.lapsed || input.todayET > inviteWindowEnds(planYear)) return null
    return { planYear, priorYear: planYear - 1, pending, access: 'lapsed' }
  }
  if (!pending && input.todayET > inviteWindowEnds(planYear)) return null
  return { planYear, priorYear: planYear - 1, pending, access: input.renewalOffered ? 'ending' : 'covered' }
}

/**
 * Once the calendar year itself has turned, a member still waiting on this
 * year's Blueprint has nothing current to look at, so the app sends them to
 * the threshold rather than an empty Today. In December the closing year is
 * still in progress, so they stay where they are and are only invited.
 */
export function shouldSendToThreshold(invitation: ThresholdInvitation | null, todayET: string, deferred = false): boolean {
  if (!invitation?.pending || invitation.access === 'lapsed') return false
  // "Not now" opens the app; the invitation stays on Today and in the sidebar.
  if (deferred) return false
  return Number(todayET.slice(0, 4)) >= invitation.planYear
}

/** Remembers "Not now" for one member and year. The cookie lets the server see it even before 0084. */
export const THRESHOLD_LATER_COOKIE = 'kairos_threshold_later'
export const thresholdLaterValue = (profileId: string, planYear: number) => `${profileId}.${planYear}`
export const thresholdLaterNotice = (planYear: number) => `crossing-later:${planYear}`

/** How often the pop-up returns on its own, when the member closes it without choosing. */
export const SNOOZE_DAYS = 7

/** How long "Remind me in a day" quiets the pop-up and the Today card. */
export const REMIND_DAYS = 1

/**
 * Device storage keys for one member, year and phase. A new phase (Jan 1)
 * means new keys, so a December snooze never outlasts the year's close.
 * - pop: until when the pop-up stays quiet (set each time it opens)
 * - hide: until when the Today card stays hidden ("Remind me later")
 */
export function thresholdStorageKeys(profileId: string, planYear: number, phase: InvitationPhase) {
  const base = `${profileId}:${planYear}:${phase}`
  return { pop: `kairos:threshold-pop:${base}`, hide: `kairos:threshold-hide:${base}` }
}

/** Whether a stored "quiet until" timestamp (ms, as text) is still in the future. */
export function stillQuiet(stored: string | null, nowMs: number): boolean {
  const until = Number(stored)
  return Number.isFinite(until) && until > nowMs
}

export function quietUntil(nowMs: number, days = SNOOZE_DAYS): string {
  return String(nowMs + days * 86_400_000)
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
