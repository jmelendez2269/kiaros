import { getPlannerYearWithOverride } from './planner-year.ts';

/**
 * Entitlements purchased on or after this date (in America/New_York) are eligible
 * for the full-year access extension when their paid period ends in Oct-Dec.
 */
const ANNUAL_FULL_YEAR_ACCESS_CUTOFF = '2026-10-01';

export type CapabilityAccessPlan = "monthly" | "yearly";
/**
 * `scheduled`: a paid entitlement whose term starts in the future (an early
 * renewal). It opens its own planner year's Blueprint at once, but doesn't
 * count as current planner access on its own.
 */
export type CapabilityEntitlementState = "active" | "scheduled" | "read_only" | "expired" | "revoked";

export type CapabilityAccessState =
  | "anonymous"
  | "signed_in"
  | "sampler_only"
  | "active_monthly"
  | "active_annual"
  | "read_only_annual"
  | "expired"
  | "admin";

export interface CapabilityEntitlement {
  /** Row id, when the caller has one. Used to name the entitlement an offer acts on. */
  id?: string | null;
  productTier?: string | null;
  accessPlan: CapabilityAccessPlan;
  endsAt: string;
  oracleEnabled: boolean;
  plannerYear: number;
  source?: string | null;
  startsAt: string;
  status: string;
  isSubscription?: boolean;
  fullAccessThrough?: string;
}

export interface ResolveAccessCapabilitiesInput {
  asOf: Date | string;
  authenticated: boolean;
  entitlements?: readonly CapabilityEntitlement[];
  isAdmin?: boolean;
  samplerCredits?: number;
  oneTimeAnnualRollsForward?: boolean;
}

export interface AccessCapabilities {
  accessState: CapabilityAccessState;
  /** Years backed by an active or read-only annual entitlement. */
  blueprintFullAccessYears: number[];
  /** Years backed only by an active monthly entitlement. */
  blueprintWindowedAccessYears: number[];
  blueprintWindowEnd: string | null;
  blueprintWindowStart: string | null;
  canExportJournal: boolean;
  canGenerateMonthBrief: boolean;
  canReadBlueprint: boolean;
  /** True only when every readable Blueprint year is full; use getBlueprintYearCapability for mixed roles. */
  canReadFullBlueprint: boolean;
  canReadJournal: boolean;
  canUsePlanner: boolean;
  canUseStelloquySampler: boolean;
  canUseStelloquySubscription: boolean;
  canWriteJournal: boolean;
  isAdmin: boolean;
  isAuthenticated: boolean;
  samplerCredits: number;
}

export interface BlueprintYearCapability {
  access: "none" | "windowed" | "full";
  windowEnd: string | null;
  windowStart: string | null;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function toCapabilityISODate(value: Date | string): string {
  const date = typeof value === "string" ? value.slice(0, 10) : value.toISOString().slice(0, 10);
  const parsed = new Date(`${date}T00:00:00.000Z`);
  if (
    !ISO_DATE.test(date) ||
    !Number.isFinite(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== date
  ) {
    throw new RangeError(`Invalid capability date: ${String(value)}`);
  }
  return date;
}

export function addCapabilityDays(date: string, days: number): string {
  const next = new Date(`${toCapabilityISODate(date)}T00:00:00.000Z`);
  next.setUTCDate(next.getUTCDate() + days);
  return next.toISOString().slice(0, 10);
}

/** Monday of the ISO week containing `asOf`, through Sunday four weeks later. */
export function getMonthlyBlueprintWindow(asOf: Date | string): {
  start: string;
  end: string;
} {
  const today = toCapabilityISODate(asOf);
  const date = new Date(`${today}T00:00:00.000Z`);
  const utcDay = date.getUTCDay();
  const daysSinceMonday = utcDay === 0 ? 6 : utcDay - 1;
  const start = addCapabilityDays(today, -daysSinceMonday);

  return { start, end: addCapabilityDays(start, 34) };
}

/**
 * Compute the full access end date for eligible yearly subscriptions.
 * For yearly subscriptions purchased on/after 2026-10-01, if ends_at falls in Oct-Dec,
 * extend full access through Dec 31 23:59:59 ET of that same calendar year.
 */
export function computeFullAccessThrough(entitlement: Pick<CapabilityEntitlement, "accessPlan" | "endsAt" | "startsAt" | "isSubscription">): string {
  const endsAt = toCapabilityISODate(entitlement.endsAt);
  
  // Only apply to yearly subscriptions
  if (entitlement.accessPlan !== 'yearly' || !entitlement.isSubscription) {
    return endsAt;
  }
  
  // Only apply to entitlements purchased on/after the cutoff
  const startsAt = toCapabilityISODate(entitlement.startsAt);
  if (startsAt < ANNUAL_FULL_YEAR_ACCESS_CUTOFF) {
    return endsAt;
  }
  
  // Parse ends_at in America/New_York timezone to determine if it falls in Oct-Dec
  const endsAtDate = new Date(`${endsAt}T12:00:00Z`); // Use noon UTC to avoid timezone edge cases
  const etFormatter = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  
  const parts = etFormatter.formatToParts(endsAtDate);
  const year = parseInt(parts.find(p => p.type === 'year')!.value);
  const month = parseInt(parts.find(p => p.type === 'month')!.value);
  
  // If ends_at falls in Oct (10), Nov (11), or Dec (12), extend to Dec 31 of that year
  if (month >= 10 && month <= 12) {
    return `${year}-12-31`;
  }
  
  return endsAt;
}

export function resolveCapabilityEntitlementState(
  entitlement: Pick<CapabilityEntitlement, "accessPlan" | "endsAt" | "startsAt" | "status" | "isSubscription" | "fullAccessThrough">,
  asOf: Date | string,
): CapabilityEntitlementState {
  if (entitlement.status === "revoked") return "revoked";

  const today = toCapabilityISODate(asOf);
  const startsAt = toCapabilityISODate(entitlement.startsAt);
  const endsAt = toCapabilityISODate(entitlement.endsAt);
  const fullAccessThrough = entitlement.fullAccessThrough 
    ? toCapabilityISODate(entitlement.fullAccessThrough)
    : computeFullAccessThrough(entitlement);

  if (startsAt > endsAt) return "expired";
  if (entitlement.status === "active" && today < startsAt) return "scheduled";
  if (entitlement.status === "active" && today >= startsAt && today <= fullAccessThrough) return "active";
  if (today > fullAccessThrough && entitlement.accessPlan === "yearly") return "read_only";
  return "expired";
}

function normalizedCredits(value: number | undefined): number {
  if (value === undefined || !Number.isFinite(value)) return 0;
  return Math.max(0, Math.floor(value));
}

function sortedYears(values: Iterable<number>): number[] {
  return [...new Set(values)].filter(Number.isInteger).sort((left, right) => left - right);
}

/**
 * The year that opens early: from Nov 1 until the Dec 1 roll, the next
 * calendar year (2027 during November 2026). `null` the rest of the year.
 * Date-only, like the rest of this module; the Dec 1 roll itself is ET.
 */
export function getLookAheadYear(asOf: Date | string): number | null {
  const today = toCapabilityISODate(asOf);
  const year = Number(today.slice(0, 4));
  return today >= `${year}-11-01` && today < getPlannerYearRollDate(year + 1) ? year + 1 : null;
}

/**
 * The year a member is looking ahead to: the early year in November, and the
 * upcoming planner year in December (rolled, but not begun). `null` otherwise.
 */
export function getYearAheadTarget(asOf: Date | string): number | null {
  const today = toCapabilityISODate(asOf);
  const year = Number(today.slice(0, 4));
  if (today >= `${year}-11-01`) return year + 1;
  return null;
}

/**
 * Get the roll date for a given planner year (December 1 of the previous calendar year).
 * Example: planner year 2027 rolls on 2026-12-01
 */
function getPlannerYearRollDate(plannerYear: number): string {
  return `${plannerYear - 1}-12-01`;
}

/**
 * Compute which planner years are covered by an entitlement's active window.
 * 
 * Per Kai's decision: A planner year unlocks when it BECOMES the current planner year
 * while the entitlement is active. The roll date must be <= asOf (has actually happened).
 * 
 * Covered years = entitlement's own plannerYear + every planner year whose roll date
 * falls inside the paid window AND has already occurred (rollDate <= asOf).
 * 
 * @param entitlement - The entitlement to check
 * @param useWindowRule - Whether to apply the roll-forward rule (false for one-time/Etsy when switch is off)
 * @param asOf - The date to check against (only grant years whose roll date has passed)
 * @returns Array of planner years covered by this entitlement
 */
function getCoveredYears(
  entitlement: Pick<CapabilityEntitlement, "plannerYear" | "startsAt" | "endsAt" | "source" | "accessPlan" | "fullAccessThrough">,
  useWindowRule: boolean,
  asOf: string,
  isActive = false,
): number[] {
  // One-time purchases that don't roll forward: return only the purchased year
  if (!useWindowRule) {
    return [entitlement.plannerYear];
  }

  const years = new Set<number>();
  
  // Always include the entitlement's own planner year
  years.add(entitlement.plannerYear);
  
  // Check which planner year roll dates fall within the window AND have occurred
  const startsAt = entitlement.startsAt;
  const endsAt = entitlement.endsAt;
  
  // Check a range of potential years (current year - 1 to current year + 5)
  // This is more than enough for any reasonable subscription duration
  const startYear = entitlement.plannerYear;
  const endYear = entitlement.plannerYear + 5;
  
  for (let year = startYear; year <= endYear; year++) {
    const rollDate = getPlannerYearRollDate(year);
    
    // Grant access only if:
    // 1. Roll date falls within the entitlement window
    // 2. Roll date has actually occurred (rollDate <= asOf)
    if (rollDate >= startsAt && rollDate <= endsAt && rollDate <= asOf) {
      years.add(year);
    }
  }

  // Early year (from Nov 1): an active yearly entitlement whose full access
  // runs into the next calendar year opens that year now, a month before it
  // becomes the current planner year. The Dec 1 rule above is unchanged.
  const lookAheadYear = getLookAheadYear(asOf);
  const fullAccessThrough = entitlement.fullAccessThrough ?? endsAt;
  if (
    isActive &&
    lookAheadYear !== null &&
    entitlement.accessPlan === "yearly" &&
    fullAccessThrough >= `${lookAheadYear}-01-01`
  ) {
    years.add(lookAheadYear);
  }
  
  return Array.from(years).sort((a, b) => a - b);
}

/**
 * Determines whether a user should be sent to the rollover flow.
 * Returns true when:
 * 1. User's profile plan_year is behind the current planner year
 * 2. User has access to the current planner year (via their covered years)
 * 
 * This ensures:
 * - Subscribers are sent to renew on Dec 1 (when current planner year advances)
 * - One-time/Etsy without roll-forward are NOT sent (they don't have access to new year)
 * - After renewing, profile.plan_year is updated so they're not sent again until next roll
 */
export function shouldRollOver(input: {
  profilePlanYear: number | null;
  coveredYears: number[];
  asOf: Date | string;
}): boolean {
  const { profilePlanYear, coveredYears, asOf } = input;
  
  if (!profilePlanYear) {
    return false;
  }
  
  const currentPlannerYear = getPlannerYearWithOverride(typeof asOf === 'string' ? new Date(asOf) : asOf);
  
  // Profile is behind current planner year AND user has access to current planner year
  return profilePlanYear < currentPlannerYear && coveredYears.includes(currentPlannerYear);
}

export function resolveAccessCapabilities(input: ResolveAccessCapabilitiesInput): AccessCapabilities {
  const asOf = toCapabilityISODate(input.asOf);
  const isAuthenticated = input.authenticated;
  const isAdmin = isAuthenticated && input.isAdmin === true;
  const samplerCredits = isAuthenticated ? normalizedCredits(input.samplerCredits) : 0;

  if (isAdmin) {
    return {
      accessState: "admin",
      blueprintFullAccessYears: [],
      blueprintWindowedAccessYears: [],
      blueprintWindowEnd: null,
      blueprintWindowStart: null,
      canExportJournal: true,
      canGenerateMonthBrief: true,
      canReadBlueprint: true,
      canReadFullBlueprint: true,
      canReadJournal: true,
      canUsePlanner: true,
      canUseStelloquySampler: true,
      canUseStelloquySubscription: true,
      canWriteJournal: true,
      isAdmin: true,
      isAuthenticated: true,
      samplerCredits,
    };
  }

  const resolved = isAuthenticated
    ? (input.entitlements ?? []).map((entitlement) => {
        const fullAccessThrough = computeFullAccessThrough(entitlement);
        return {
          entitlement: { ...entitlement, fullAccessThrough },
          state: resolveCapabilityEntitlementState({ ...entitlement, fullAccessThrough }, asOf),
        };
      })
    : [];
  const active = resolved.filter(({ state }) => state === "active");
  const activeAnnual = active.filter(({ entitlement }) => entitlement.accessPlan === "yearly");
  const activeMonthly = active.filter(({ entitlement }) => entitlement.accessPlan === "monthly");
  const readOnlyAnnual = resolved.filter(
    ({ entitlement, state }) => entitlement.accessPlan === "yearly" && state === "read_only",
  );

  // Determine which entitlements should use the window rule
  const shouldUseWindowRule = (entitlement: CapabilityEntitlement): boolean => {
    // Monthly subscriptions always use the window rule
    if (entitlement.accessPlan === 'monthly') {
      return true;
    }
    // Annual subscriptions (yearly with isSubscription flag) always use the window rule
    if (entitlement.accessPlan === 'yearly' && entitlement.isSubscription === true) {
      return true;
    }
    // One-time purchases and Etsy follow the input parameter
    return input.oneTimeAnnualRollsForward ?? false;
  };

  const scheduledAnnual = resolved.filter(
    ({ entitlement, state }) => entitlement.accessPlan === "yearly" && state === "scheduled",
  );

  const fullYears = sortedYears([
    ...[...activeAnnual, ...readOnlyAnnual].flatMap(({ entitlement, state }) =>
      getCoveredYears(entitlement, shouldUseWindowRule(entitlement), asOf, state === "active")
    ),
    // An early renewal is paid for: its own planner year opens now.
    ...scheduledAnnual.map(({ entitlement }) => entitlement.plannerYear),
  ]);
  const fullYearSet = new Set(fullYears);
  const windowedYears = sortedYears(
    activeMonthly
      .flatMap(({ entitlement }) => getCoveredYears(entitlement, true, asOf, true))
      .filter((plannerYear) => !fullYearSet.has(plannerYear)),
  );
  const monthlyWindow = windowedYears.length > 0 ? getMonthlyBlueprintWindow(asOf) : null;
  const hasActivePlanner = active.length > 0;
  const hasExpiredEntitlement = resolved.some(({ state }) => state === "expired");
  const hasReadOnlyAnnual = readOnlyAnnual.length > 0;

  let accessState: CapabilityAccessState;
  if (!isAuthenticated) accessState = "anonymous";
  else if (activeAnnual.length > 0) accessState = "active_annual";
  else if (activeMonthly.length > 0) accessState = "active_monthly";
  else if (hasReadOnlyAnnual) accessState = "read_only_annual";
  else if (samplerCredits > 0) accessState = "sampler_only";
  else if (hasExpiredEntitlement) accessState = "expired";
  else accessState = "signed_in";

  return {
    accessState,
    blueprintFullAccessYears: fullYears,
    blueprintWindowedAccessYears: windowedYears,
    blueprintWindowEnd: monthlyWindow?.end ?? null,
    blueprintWindowStart: monthlyWindow?.start ?? null,
    canExportJournal: isAuthenticated,
    canGenerateMonthBrief: hasActivePlanner,
    canReadBlueprint: fullYears.length > 0 || windowedYears.length > 0,
    canReadFullBlueprint: fullYears.length > 0 && windowedYears.length === 0,
    canReadJournal: isAuthenticated,
    canUsePlanner: hasActivePlanner,
    canUseStelloquySampler: samplerCredits > 0,
    canUseStelloquySubscription: active.some(({ entitlement }) => entitlement.oracleEnabled),
    canWriteJournal: hasActivePlanner,
    isAdmin: false,
    isAuthenticated,
    samplerCredits,
  };
}

export function getBlueprintYearCapability(
  capabilities: AccessCapabilities,
  plannerYear: number,
): BlueprintYearCapability {
  if (capabilities.isAdmin || capabilities.blueprintFullAccessYears.includes(plannerYear)) {
    return { access: "full", windowEnd: null, windowStart: null };
  }

  if (capabilities.blueprintWindowedAccessYears.includes(plannerYear)) {
    return {
      access: "windowed",
      windowEnd: capabilities.blueprintWindowEnd,
      windowStart: capabilities.blueprintWindowStart,
    };
  }

  return { access: "none", windowEnd: null, windowStart: null };
}

/**
 * True while a Blueprint for `planYear` can still be written again: the year
 * hasn't begun, and the member reads that year in full (not a rolling window).
 */
export function canRewriteBlueprint(
  capabilities: AccessCapabilities,
  planYear: number,
  asOf: Date | string,
): boolean {
  return (
    toCapabilityISODate(asOf) < `${planYear}-01-01` &&
    getBlueprintYearCapability(capabilities, planYear).access === "full"
  );
}

export interface EarlyRenewalTerm {
  /** First day of the new term: the day after the current one ends. */
  startsAt: string;
  /** Last day of the new term (364 days after it starts, like every annual term). */
  endsAt: string;
  /** The day the next yearly charge falls on: the day after the new term ends. */
  nextChargeOn: string;
}

/** The term an early renewal buys, so renewing early costs no days. */
export function computeEarlyRenewalTerm(currentEndsAt: string): EarlyRenewalTerm {
  const startsAt = addCapabilityDays(currentEndsAt, 1);
  const endsAt = addCapabilityDays(startsAt, 364);
  return { startsAt, endsAt, nextChargeOn: addCapabilityDays(endsAt, 1) };
}

export type YearAheadOffer =
  | {
      kind: "write";
      planYear: number;
      /** False once the year has begun; then the Blueprint is only read. */
      canRewrite: boolean;
    }
  | {
      kind: "renew";
      planYear: number;
      /** The entitlement being renewed. */
      entitlementId: string | null;
      productTier: string | null;
      currentEndsAt: string;
      renewal: EarlyRenewalTerm;
    }
  | {
      kind: "switch";
      planYear: number;
      entitlementId: string | null;
      productTier: string | null;
    };

/**
 * What the Blueprint page offers for the year ahead, from Nov 1 to Dec 31.
 *
 * - `write`: the year ahead is already full access (yearly running into it,
 *   an early renewal, or, from Dec 1, the roll-date rule).
 * - `renew`: before Dec 1, a yearly member whose term ends before the year
 *   ahead begins can renew early; the new term starts the day after.
 * - `switch`: a monthly member can move to yearly.
 *
 * `null` outside Nov–Dec, for admins (who can do everything already), and for
 * anyone without a current plan.
 */
export function getYearAheadOffer(input: ResolveAccessCapabilitiesInput): YearAheadOffer | null {
  const asOf = toCapabilityISODate(input.asOf);
  const planYear = getYearAheadTarget(asOf);
  if (planYear === null || !input.authenticated || input.isAdmin) return null;

  const capabilities = resolveAccessCapabilities(input);
  if (capabilities.blueprintFullAccessYears.includes(planYear)) {
    return { kind: "write", planYear, canRewrite: canRewriteBlueprint(capabilities, planYear, asOf) };
  }

  const resolved = (input.entitlements ?? []).map((entitlement) => {
    const fullAccessThrough = computeFullAccessThrough(entitlement);
    return {
      entitlement,
      fullAccessThrough,
      state: resolveCapabilityEntitlementState({ ...entitlement, fullAccessThrough }, asOf),
    };
  });

  const activeYearly = resolved
    .filter(({ entitlement, state }) => state === "active" && entitlement.accessPlan === "yearly")
    .sort((left, right) => right.entitlement.endsAt.localeCompare(left.entitlement.endsAt));
  const lookAheadYear = getLookAheadYear(asOf);

  if (activeYearly.length > 0) {
    const latest = activeYearly[0];
    if (lookAheadYear === planYear && latest.fullAccessThrough < `${planYear}-01-01`) {
      const currentEndsAt = toCapabilityISODate(latest.entitlement.endsAt);
      return {
        kind: "renew",
        planYear,
        entitlementId: latest.entitlement.id ?? null,
        productTier: latest.entitlement.productTier ?? null,
        currentEndsAt,
        renewal: computeEarlyRenewalTerm(currentEndsAt),
      };
    }
    return null;
  }

  const activeMonthly = resolved
    .filter(({ entitlement, state }) => state === "active" && entitlement.accessPlan === "monthly")
    .sort((left, right) => right.entitlement.endsAt.localeCompare(left.entitlement.endsAt));
  if (activeMonthly.length > 0) {
    const latest = activeMonthly[0].entitlement;
    return {
      kind: "switch",
      planYear,
      entitlementId: latest.id ?? null,
      productTier: latest.productTier ?? null,
    };
  }

  return null;
}
