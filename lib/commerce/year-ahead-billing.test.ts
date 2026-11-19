/**
 * Stripe parameters for renewing early and switching to yearly (test mode only;
 * nothing here calls Stripe).
 * Run with: npx tsx --test lib/commerce/year-ahead-billing.test.ts
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { computeEarlyRenewalTerm } from "./capabilities.ts";
import {
  accessPlanFromRecurringInterval,
  buildEarlyRenewalCheckoutParams,
  buildRenewalDeferralParams,
  buildRenewalSubscriptionParams,
  buildSwitchToYearlyParams,
  buildSwitchToYearlyPreviewParams,
  buildYearlyPriceParams,
  computeSwitchedYearlyWindow,
  isoDateToStripeTimestamp,
  parseEarlyRenewalMetadata,
  stripeTimestampToISODate,
  summarizeSwitchPreview,
  yearlyPriceLookupKey,
} from "./year-ahead-billing.ts";

const plannerOracle = {
  key: "planner_oracle",
  name: "Kairos Planner + Oracle",
  annualPriceCents: 22000,
  oracleEnabled: true,
};

const renewal = computeEarlyRenewalTerm("2026-12-14");

describe("early renewal checkout", () => {
  const base = {
    tier: plannerOracle,
    planYear: 2027,
    renewsEntitlementId: "ent-dec14",
    renewal,
    clerkUserId: "user_123",
    customerEmail: "member@example.test",
    appUrl: "https://preview.example.test",
  };

  it("charges one year at today's price, saves the card and carries the term", () => {
    const params = buildEarlyRenewalCheckoutParams({ ...base, stripeCustomerId: "cus_1" });
    assert.equal(params.mode, "payment");
    assert.equal(params.customer, "cus_1");
    assert.equal(params.customer_email, undefined);
    assert.equal(params.line_items?.[0]?.price_data?.unit_amount, 22000);
    assert.equal(params.line_items?.[0]?.price_data?.recurring, undefined);
    assert.equal(params.payment_intent_data?.setup_future_usage, "off_session");
    assert.equal(params.client_reference_id, "user_123");
    assert.equal(params.cancel_url, "https://preview.example.test/blueprint?year=2027");

    const parsed = parseEarlyRenewalMetadata(params.metadata as Record<string, string>);
    assert.deepEqual(parsed, {
      productTier: "planner_oracle",
      planYear: 2027,
      renewsEntitlementId: "ent-dec14",
      renewal: { startsAt: "2026-12-15", endsAt: "2027-12-14", nextChargeOn: "2027-12-15" },
    });
  });

  it("creates a Stripe customer when the member has none (comp or Etsy)", () => {
    const params = buildEarlyRenewalCheckoutParams({ ...base, stripeCustomerId: null });
    assert.equal(params.customer, undefined);
    assert.equal(params.customer_email, "member@example.test");
    assert.equal(params.customer_creation, "always");
  });

  it("ignores metadata from any other kind of checkout", () => {
    assert.equal(parseEarlyRenewalMetadata({ product_tier: "planner", access_plan: "yearly" }), null);
    assert.equal(parseEarlyRenewalMetadata(null), null);
  });
});

describe("next yearly charge after an early renewal", () => {
  it("moves a live subscription's next charge to the day after the new term", () => {
    const params = buildRenewalDeferralParams(renewal, { purchase_kind: "early_renewal" });
    assert.equal(params.trial_end, isoDateToStripeTimestamp("2027-12-15"));
    assert.equal(stripeTimestampToISODate(params.trial_end as number), "2027-12-15");
    assert.equal(params.proration_behavior, "none");
    assert.equal(params.cancel_at_period_end, false);
  });

  it("starts a yearly subscription on the saved card when there is none", () => {
    const params = buildRenewalSubscriptionParams({
      customerId: "cus_1",
      paymentMethodId: "pm_1",
      yearlyPriceId: "price_yearly",
      renewal,
      metadata: {},
      description: "renewal",
    });
    assert.equal(params.default_payment_method, "pm_1");
    assert.deepEqual(params.items, [{ price: "price_yearly", quantity: 1 }]);
    assert.equal(stripeTimestampToISODate(params.trial_end as number), "2027-12-15");
    assert.equal(params.proration_behavior, "none");
  });

  it("reuses one yearly price per tier and amount", () => {
    assert.equal(yearlyPriceLookupKey(plannerOracle), "kairos_planner_oracle_yearly_22000");
    const params = buildYearlyPriceParams(plannerOracle);
    assert.equal(params.unit_amount, 22000);
    assert.deepEqual(params.recurring, { interval: "year" });
    assert.equal(params.lookup_key, "kairos_planner_oracle_yearly_22000");
  });
});

describe("monthly member switching to yearly on Nov 20", () => {
  const prorationDate = isoDateToStripeTimestamp("2026-11-20");

  it("credits unused days and charges now, or leaves them monthly if the card fails", () => {
    const params = buildSwitchToYearlyParams({
      subscriptionItemId: "si_1",
      yearlyPriceId: "price_yearly",
      prorationDate,
      metadata: { access_plan: "yearly" },
    });
    assert.deepEqual(params.items, [{ id: "si_1", price: "price_yearly", quantity: 1 }]);
    assert.equal(params.proration_behavior, "always_invoice");
    assert.equal(params.payment_behavior, "error_if_incomplete");
    assert.equal(params.proration_date, prorationDate);
  });

  it("previews the same change the confirm will make", () => {
    const preview = buildSwitchToYearlyPreviewParams({
      customerId: "cus_1",
      subscriptionId: "sub_1",
      subscriptionItemId: "si_1",
      yearlyPriceId: "price_yearly",
      prorationDate,
    });
    assert.equal(preview.subscription, "sub_1");
    assert.equal(preview.subscription_details?.proration_behavior, "always_invoice");
    assert.equal(preview.subscription_details?.proration_date, prorationDate);
  });

  it("shows the credit for this month's unused days and what's due today", () => {
    // $22 month, Nov 5 – Dec 5, switching Nov 20: about half the month unused.
    const quote = summarizeSwitchPreview([{ amount: -1100 }, { amount: 22000 }], 20900, 22000);
    assert.deepEqual(quote, { yearlyPriceCents: 22000, creditCents: 1100, dueTodayCents: 20900 });
  });

  it("runs the yearly term from today for a full year", () => {
    assert.deepEqual(computeSwitchedYearlyWindow("2026-11-20", "2027-11-20"), {
      startsAt: "2026-11-20",
      endsAt: "2027-11-20",
    });
    assert.deepEqual(computeSwitchedYearlyWindow("2026-11-20", null), {
      startsAt: "2026-11-20",
      endsAt: "2027-11-19",
    });
  });

  it("reads the plan from the price's billing interval", () => {
    assert.equal(accessPlanFromRecurringInterval("year"), "yearly");
    assert.equal(accessPlanFromRecurringInterval("month"), "monthly");
    assert.equal(accessPlanFromRecurringInterval(undefined), null);
  });
});
