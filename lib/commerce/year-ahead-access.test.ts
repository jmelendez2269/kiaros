/**
 * The 2027 Blueprint before the year turns: access rules with an injected clock.
 * Run with: npx tsx --test lib/commerce/year-ahead-access.test.ts
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  canRewriteBlueprint,
  computeEarlyRenewalTerm,
  getBlueprintYearCapability,
  getLookAheadYear,
  getYearAheadOffer,
  resolveAccessCapabilities,
  resolveCapabilityEntitlementState,
  shouldRollOver,
  type CapabilityEntitlement,
  type ResolveAccessCapabilitiesInput,
} from "./capabilities.ts";

const NOV_15 = "2026-11-15";
const NOV_20 = "2026-11-20";
const DEC_1 = "2026-12-01";

function input(
  asOf: string,
  entitlements: CapabilityEntitlement[],
  extra: Partial<ResolveAccessCapabilitiesInput> = {},
): ResolveAccessCapabilitiesInput {
  return { asOf, authenticated: true, entitlements, ...extra };
}

/** Yearly subscriber whose term runs into 2027. */
const yearlyIntoNextYear: CapabilityEntitlement = {
  id: "ent-yearly",
  productTier: "planner_oracle",
  accessPlan: "yearly",
  isSubscription: true,
  oracleEnabled: true,
  plannerYear: 2026,
  source: "stripe",
  startsAt: "2026-06-01",
  endsAt: "2027-05-31",
  status: "active",
};

/** Yearly subscriber bought before the Oct 1 cutoff, term ends Dec 14, 2026. */
const yearlyEndingDec14: CapabilityEntitlement = {
  id: "ent-dec14",
  productTier: "planner",
  accessPlan: "yearly",
  isSubscription: true,
  oracleEnabled: false,
  plannerYear: 2026,
  source: "stripe",
  startsAt: "2025-12-15",
  endsAt: "2026-12-14",
  status: "active",
};

/** Monthly subscriber in a Nov 5 – Dec 5 billing period. */
const monthly: CapabilityEntitlement = {
  id: "ent-monthly",
  productTier: "planner_oracle",
  accessPlan: "monthly",
  isSubscription: true,
  oracleEnabled: true,
  plannerYear: 2026,
  source: "stripe",
  startsAt: "2026-11-05",
  endsAt: "2026-12-05",
  status: "active",
};

function earlyRenewalOf(entitlement: CapabilityEntitlement): CapabilityEntitlement {
  const term = computeEarlyRenewalTerm(entitlement.endsAt);
  return {
    ...entitlement,
    id: "ent-renewal",
    plannerYear: 2027,
    startsAt: term.startsAt,
    endsAt: term.endsAt,
  };
}

/** The monthly member after switching to yearly on Nov 20. */
const switchedToYearly: CapabilityEntitlement = {
  ...monthly,
  accessPlan: "yearly",
  startsAt: NOV_20,
  endsAt: "2027-11-19",
};

describe("look-ahead year", () => {
  it("opens the next year from Nov 1 until the Dec 1 roll", () => {
    assert.equal(getLookAheadYear("2026-10-31"), null);
    assert.equal(getLookAheadYear("2026-11-01"), 2027);
    assert.equal(getLookAheadYear("2026-11-30"), 2027);
    assert.equal(getLookAheadYear(DEC_1), null);
    assert.equal(getLookAheadYear("2027-01-01"), null);
  });
});

describe("yearly member whose access runs into 2027", () => {
  it("reads and writes 2027 in full on Nov 15, while 2026 stays current", () => {
    const capabilities = resolveAccessCapabilities(input(NOV_15, [yearlyIntoNextYear]));
    assert.deepEqual(capabilities.blueprintFullAccessYears, [2026, 2027]);
    assert.equal(getBlueprintYearCapability(capabilities, 2027).access, "full");
    assert.equal(capabilities.accessState, "active_annual");
    assert.deepEqual(getYearAheadOffer(input(NOV_15, [yearlyIntoNextYear])), {
      kind: "write",
      planYear: 2027,
      canRewrite: true,
    });
    // Writing early doesn't send anyone to the rollover flow before Dec 1.
    assert.equal(
      shouldRollOver({ profilePlanYear: 2026, coveredYears: capabilities.blueprintFullAccessYears, asOf: `${NOV_15}T12:00:00Z` }),
      false,
    );
  });

  it("before Nov 1 sees no 2027", () => {
    const capabilities = resolveAccessCapabilities(input("2026-10-31", [yearlyIntoNextYear]));
    assert.deepEqual(capabilities.blueprintFullAccessYears, [2026]);
    assert.equal(getYearAheadOffer(input("2026-10-31", [yearlyIntoNextYear])), null);
  });

  it("on Dec 1 keeps 2027 and rolls over as before", () => {
    const capabilities = resolveAccessCapabilities(input(DEC_1, [yearlyIntoNextYear]));
    assert.deepEqual(capabilities.blueprintFullAccessYears, [2026, 2027]);
    assert.deepEqual(getYearAheadOffer(input(DEC_1, [yearlyIntoNextYear])), {
      kind: "write",
      planYear: 2027,
      canRewrite: true,
    });
    assert.equal(
      shouldRollOver({ profilePlanYear: 2026, coveredYears: capabilities.blueprintFullAccessYears, asOf: `${DEC_1}T12:00:00Z` }),
      true,
    );
  });

  it("can rewrite 2027 until the year begins, then only read it", () => {
    const dec31 = resolveAccessCapabilities(input("2026-12-31", [yearlyIntoNextYear]));
    assert.equal(canRewriteBlueprint(dec31, 2027, "2026-12-31"), true);
    const jan1 = resolveAccessCapabilities(input("2027-01-01", [yearlyIntoNextYear]));
    assert.equal(canRewriteBlueprint(jan1, 2027, "2027-01-01"), false);
    assert.equal(getYearAheadOffer(input("2027-01-01", [yearlyIntoNextYear])), null);
  });

  it("keeps 2027 readable after the membership ends", () => {
    const capabilities = resolveAccessCapabilities(input("2027-06-15", [yearlyIntoNextYear]));
    assert.equal(capabilities.accessState, "read_only_annual");
    assert.equal(getBlueprintYearCapability(capabilities, 2027).access, "full");
  });
});

describe("yearly member whose access ends Dec 14", () => {
  it("on Nov 15 has 2026 only and is offered an early renewal that costs no days", () => {
    const capabilities = resolveAccessCapabilities(input(NOV_15, [yearlyEndingDec14]));
    assert.deepEqual(capabilities.blueprintFullAccessYears, [2026]);
    assert.deepEqual(getYearAheadOffer(input(NOV_15, [yearlyEndingDec14])), {
      kind: "renew",
      planYear: 2027,
      entitlementId: "ent-dec14",
      productTier: "planner",
      currentEndsAt: "2026-12-14",
      renewal: { startsAt: "2026-12-15", endsAt: "2027-12-14", nextChargeOn: "2027-12-15" },
    });
  });

  it("after renewing early reads 2027 in full at once", () => {
    const renewal = earlyRenewalOf(yearlyEndingDec14);
    assert.equal(resolveCapabilityEntitlementState(renewal, NOV_15), "scheduled");

    const capabilities = resolveAccessCapabilities(input(NOV_15, [yearlyEndingDec14, renewal]));
    assert.deepEqual(capabilities.blueprintFullAccessYears, [2026, 2027]);
    assert.equal(capabilities.accessState, "active_annual");
    assert.deepEqual(getYearAheadOffer(input(NOV_15, [yearlyEndingDec14, renewal])), {
      kind: "write",
      planYear: 2027,
      canRewrite: true,
    });
  });

  it("a scheduled renewal alone doesn't count as current planner access", () => {
    const renewal = earlyRenewalOf(yearlyEndingDec14);
    const capabilities = resolveAccessCapabilities(input(NOV_15, [renewal]));
    assert.equal(capabilities.canUsePlanner, false);
    assert.deepEqual(capabilities.blueprintFullAccessYears, [2027]);
  });

  it("the renewal takes over the day after the old term ends", () => {
    const renewal = earlyRenewalOf(yearlyEndingDec14);
    const capabilities = resolveAccessCapabilities(input("2026-12-15", [yearlyEndingDec14, renewal]));
    assert.equal(resolveCapabilityEntitlementState(renewal, "2026-12-15"), "active");
    assert.equal(capabilities.canUsePlanner, true);
    assert.deepEqual(capabilities.blueprintFullAccessYears, [2026, 2027]);
  });

  it("on Dec 1 without renewing keeps 2027 by the Dec 1 rule, and no renew offer", () => {
    const capabilities = resolveAccessCapabilities(input(DEC_1, [yearlyEndingDec14]));
    assert.deepEqual(capabilities.blueprintFullAccessYears, [2026, 2027]);
    assert.deepEqual(getYearAheadOffer(input(DEC_1, [yearlyEndingDec14])), {
      kind: "write",
      planYear: 2027,
      canRewrite: true,
    });
  });
});

describe("monthly member", () => {
  it("on Nov 20 keeps the rolling view and is offered yearly", () => {
    const capabilities = resolveAccessCapabilities(input(NOV_20, [monthly]));
    assert.deepEqual(capabilities.blueprintFullAccessYears, []);
    assert.deepEqual(capabilities.blueprintWindowedAccessYears, [2026]);
    assert.equal(capabilities.blueprintWindowStart, "2026-11-16");
    assert.equal(capabilities.blueprintWindowEnd, "2026-12-20");
    assert.deepEqual(getYearAheadOffer(input(NOV_20, [monthly])), {
      kind: "switch",
      planYear: 2027,
      entitlementId: "ent-monthly",
      productTier: "planner_oracle",
    });
  });

  it("after switching on Nov 20 reads 2026 and 2027 in full", () => {
    const capabilities = resolveAccessCapabilities(input(NOV_20, [switchedToYearly]));
    assert.deepEqual(capabilities.blueprintFullAccessYears, [2026, 2027]);
    assert.deepEqual(capabilities.blueprintWindowedAccessYears, []);
    assert.equal(getYearAheadOffer(input(NOV_20, [switchedToYearly]))?.kind, "write");
  });

  it("on Dec 1 without switching sees 2027 weeks arrive in the rolling window", () => {
    const capabilities = resolveAccessCapabilities(input(DEC_1, [monthly]));
    assert.deepEqual(capabilities.blueprintWindowedAccessYears, [2026, 2027]);
    assert.equal(capabilities.blueprintWindowStart, "2026-11-30");
    assert.equal(capabilities.blueprintWindowEnd, "2027-01-03");
    assert.equal(getBlueprintYearCapability(capabilities, 2027).access, "windowed");
    assert.equal(canRewriteBlueprint(capabilities, 2027, DEC_1), false);
    assert.equal(getYearAheadOffer(input(DEC_1, [monthly]))?.kind, "switch");
  });

  it("never gets the early year on Nov 20, even when the period crosses Dec 1", () => {
    const capabilities = resolveAccessCapabilities(input(NOV_20, [monthly]));
    assert.equal(getBlueprintYearCapability(capabilities, 2027).access, "none");
  });
});

describe("comp and Etsy yearly follow the roll-forward switch", () => {
  const comp: CapabilityEntitlement = {
    id: "ent-comp",
    productTier: "planner_oracle",
    accessPlan: "yearly",
    oracleEnabled: true,
    plannerYear: 2026,
    source: "comp",
    startsAt: "2026-05-06",
    endsAt: "2027-05-05",
    status: "active",
  };

  it("switch off: stays on 2026, no offer", () => {
    const capabilities = resolveAccessCapabilities(input(NOV_15, [comp]));
    assert.deepEqual(capabilities.blueprintFullAccessYears, [2026]);
    assert.equal(getYearAheadOffer(input(NOV_15, [comp])), null);
  });

  it("switch on: opens 2027 early, like a subscriber", () => {
    const withSwitch = input(NOV_15, [comp], { oneTimeAnnualRollsForward: true });
    assert.deepEqual(resolveAccessCapabilities(withSwitch).blueprintFullAccessYears, [2026, 2027]);
    assert.equal(getYearAheadOffer(withSwitch)?.kind, "write");
  });
});

describe("early renewal term", () => {
  it("starts the day after the current term and runs a full year", () => {
    assert.deepEqual(computeEarlyRenewalTerm("2026-12-14"), {
      startsAt: "2026-12-15",
      endsAt: "2027-12-14",
      nextChargeOn: "2027-12-15",
    });
  });

  it("handles a term that ends on Dec 31", () => {
    assert.deepEqual(computeEarlyRenewalTerm("2026-12-31"), {
      startsAt: "2027-01-01",
      endsAt: "2027-12-31",
      nextChargeOn: "2028-01-01",
    });
  });
});

describe("offers stay out of the way", () => {
  it("nothing for admins, signed-out visitors or members without a plan", () => {
    assert.equal(getYearAheadOffer(input(NOV_15, [], { isAdmin: true })), null);
    assert.equal(getYearAheadOffer({ asOf: NOV_15, authenticated: false }), null);
    assert.equal(getYearAheadOffer(input(NOV_15, [])), null);
  });
});
