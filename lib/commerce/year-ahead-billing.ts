/**
 * Pure Stripe parameter builders for the year ahead: renewing early and
 * switching from monthly to yearly. No network calls here, so the tests can
 * check exactly what would be sent. `lib/commerce/stripe.ts` sends them.
 */
import type Stripe from "stripe";

import { addCapabilityDays, type EarlyRenewalTerm } from "./capabilities.ts";

export const EARLY_RENEWAL_PURCHASE_KIND = "early_renewal";

export interface YearlyTierPricing {
  key: string;
  name: string;
  annualPriceCents: number;
  oracleEnabled: boolean;
}

/** Midday UTC on an ISO date, as a Stripe timestamp. Keeps the date the same in every US timezone. */
export function isoDateToStripeTimestamp(date: string): number {
  return Math.floor(new Date(`${date}T12:00:00.000Z`).getTime() / 1000);
}

export function stripeTimestampToISODate(value: number): string {
  return new Date(value * 1000).toISOString().slice(0, 10);
}

/** The metadata an early renewal carries from checkout to fulfilment. */
export function buildEarlyRenewalMetadata(input: {
  tier: YearlyTierPricing;
  planYear: number;
  renewsEntitlementId: string;
  renewal: EarlyRenewalTerm;
}): Record<string, string> {
  return {
    purchase_kind: EARLY_RENEWAL_PURCHASE_KIND,
    product_tier: input.tier.key,
    planner_year: String(input.planYear),
    oracle_enabled: String(input.tier.oracleEnabled),
    access_plan: "yearly",
    renews_entitlement_id: input.renewsEntitlementId,
    renewal_starts_at: input.renewal.startsAt,
    renewal_ends_at: input.renewal.endsAt,
    renewal_next_charge_on: input.renewal.nextChargeOn,
  };
}

export interface EarlyRenewalMetadata {
  productTier: string;
  planYear: number;
  renewsEntitlementId: string;
  renewal: EarlyRenewalTerm;
}

/** Reads early-renewal metadata back, or `null` when it isn't an early renewal or is incomplete. */
export function parseEarlyRenewalMetadata(
  metadata: Record<string, string> | null | undefined,
): EarlyRenewalMetadata | null {
  if (!metadata || metadata.purchase_kind !== EARLY_RENEWAL_PURCHASE_KIND) return null;
  const planYear = Number(metadata.planner_year);
  const iso = /^\d{4}-\d{2}-\d{2}$/;
  if (
    !metadata.product_tier ||
    !metadata.renews_entitlement_id ||
    !Number.isInteger(planYear) ||
    !iso.test(metadata.renewal_starts_at ?? "") ||
    !iso.test(metadata.renewal_ends_at ?? "") ||
    !iso.test(metadata.renewal_next_charge_on ?? "")
  ) {
    return null;
  }
  return {
    productTier: metadata.product_tier,
    planYear,
    renewsEntitlementId: metadata.renews_entitlement_id,
    renewal: {
      startsAt: metadata.renewal_starts_at,
      endsAt: metadata.renewal_ends_at,
      nextChargeOn: metadata.renewal_next_charge_on,
    },
  };
}

function formatLongDate(date: string): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${date}T12:00:00.000Z`));
}

/**
 * Checkout for an early renewal: one year paid today, in payment mode. The
 * card is saved so fulfilment can set the yearly subscription's next charge
 * for the day after the new term ends.
 */
export function buildEarlyRenewalCheckoutParams(input: {
  tier: YearlyTierPricing;
  planYear: number;
  renewsEntitlementId: string;
  renewal: EarlyRenewalTerm;
  clerkUserId: string;
  customerEmail: string;
  stripeCustomerId: string | null;
  appUrl: string;
}): Stripe.Checkout.SessionCreateParams {
  const metadata = buildEarlyRenewalMetadata(input);
  const termText = `${formatLongDate(input.renewal.startsAt)} to ${formatLongDate(input.renewal.endsAt)}`;

  return {
    mode: "payment",
    client_reference_id: input.clerkUserId,
    ...(input.stripeCustomerId
      ? { customer: input.stripeCustomerId }
      : { customer_email: input.customerEmail, customer_creation: "always" as const }),
    billing_address_collection: "auto",
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: "usd",
          unit_amount: input.tier.annualPriceCents,
          product_data: {
            name: `${input.tier.name}, ${input.planYear}`,
            description: `One year, ${termText}`,
            metadata,
          },
        },
      },
    ],
    payment_intent_data: {
      setup_future_usage: "off_session",
      description: `${input.tier.name} early renewal, ${termText}`,
      metadata,
    },
    metadata,
    custom_text: {
      submit: {
        message: `Your new year runs ${termText}, starting the day your current one ends, so no days are lost. It renews each year after that at the same price. You can cancel anytime.`,
      },
    },
    success_url: `${input.appUrl}/purchase/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${input.appUrl}/blueprint?year=${input.planYear}`,
  };
}

/**
 * For a member who already has a live yearly subscription: push its next
 * charge to the day after the new term ends. No proration, since today's
 * checkout paid for the year; any pending cancellation is lifted.
 */
export function buildRenewalDeferralParams(
  renewal: EarlyRenewalTerm,
  metadata: Record<string, string>,
): Stripe.SubscriptionUpdateParams {
  return {
    trial_end: isoDateToStripeTimestamp(renewal.nextChargeOn),
    proration_behavior: "none",
    cancel_at_period_end: false,
    metadata,
  };
}

/**
 * For a member with no live subscription (comp, Etsy, an old one-time
 * purchase, or one they cancelled): a yearly subscription on the card saved
 * at checkout, whose first charge is the day after the new term ends.
 */
export function buildRenewalSubscriptionParams(input: {
  customerId: string;
  paymentMethodId: string;
  yearlyPriceId: string;
  renewal: EarlyRenewalTerm;
  metadata: Record<string, string>;
  description: string;
}): Stripe.SubscriptionCreateParams {
  return {
    customer: input.customerId,
    default_payment_method: input.paymentMethodId,
    items: [{ price: input.yearlyPriceId, quantity: 1 }],
    trial_end: isoDateToStripeTimestamp(input.renewal.nextChargeOn),
    proration_behavior: "none",
    trial_settings: { end_behavior: { missing_payment_method: "cancel" } },
    description: input.description,
    metadata: input.metadata,
  };
}

/** The lookup key for a tier's yearly recurring price, so one Price is reused per tier and amount. */
export function yearlyPriceLookupKey(tier: YearlyTierPricing): string {
  return `kairos_${tier.key}_yearly_${tier.annualPriceCents}`;
}

export function buildYearlyPriceParams(tier: YearlyTierPricing): Stripe.PriceCreateParams {
  return {
    currency: "usd",
    unit_amount: tier.annualPriceCents,
    recurring: { interval: "year" },
    lookup_key: yearlyPriceLookupKey(tier),
    product_data: {
      name: `${tier.name} Annual`,
      metadata: { product_tier: tier.key, access_plan: "yearly" },
    },
    metadata: { product_tier: tier.key, access_plan: "yearly" },
  };
}

/**
 * Monthly to yearly. Stripe credits the unused days of this month against
 * the first yearly charge and bills it now; if the card fails, the change
 * isn't made and the member stays monthly.
 */
export function buildSwitchToYearlyParams(input: {
  subscriptionItemId: string;
  yearlyPriceId: string;
  prorationDate: number;
  metadata: Record<string, string>;
}): Stripe.SubscriptionUpdateParams {
  return {
    items: [{ id: input.subscriptionItemId, price: input.yearlyPriceId, quantity: 1 }],
    proration_behavior: "always_invoice",
    proration_date: input.prorationDate,
    payment_behavior: "error_if_incomplete",
    cancel_at_period_end: false,
    metadata: input.metadata,
  };
}

export function buildSwitchToYearlyPreviewParams(input: {
  customerId: string;
  subscriptionId: string;
  subscriptionItemId: string;
  yearlyPriceId: string;
  prorationDate: number;
}): Stripe.InvoiceCreatePreviewParams {
  return {
    customer: input.customerId,
    subscription: input.subscriptionId,
    subscription_details: {
      items: [{ id: input.subscriptionItemId, price: input.yearlyPriceId, quantity: 1 }],
      proration_behavior: "always_invoice",
      proration_date: input.prorationDate,
    },
  };
}

export interface SwitchToYearlyQuote {
  yearlyPriceCents: number;
  /** What this month's unused days are worth, as a positive number. */
  creditCents: number;
  /** What would be charged today. */
  dueTodayCents: number;
}

/** Reads a preview invoice into what the member sees before confirming. */
export function summarizeSwitchPreview(
  lines: readonly { amount: number }[],
  amountDue: number,
  yearlyPriceCents: number,
): SwitchToYearlyQuote {
  const creditCents = lines.reduce((sum, line) => (line.amount < 0 ? sum - line.amount : sum), 0);
  return { yearlyPriceCents, creditCents, dueTodayCents: Math.max(0, amountDue) };
}

/** The yearly entitlement window after switching: from today, for a full year or to Stripe's period end, whichever is later. */
export function computeSwitchedYearlyWindow(
  today: string,
  stripePeriodEnd: string | null,
): { startsAt: string; endsAt: string } {
  const window365 = addCapabilityDays(today, 364);
  const endsAt = stripePeriodEnd && stripePeriodEnd > window365 ? stripePeriodEnd : window365;
  return { startsAt: today, endsAt };
}

/** The access plan a subscription is billed on, read from its price, or `null` when unknown. */
export function accessPlanFromRecurringInterval(
  interval: string | null | undefined,
): "monthly" | "yearly" | null {
  if (interval === "year") return "yearly";
  if (interval === "month") return "monthly";
  return null;
}
