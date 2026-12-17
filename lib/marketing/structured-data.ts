import { BRAND } from "@/lib/brand";
import { COMMERCE_TIERS } from "@/lib/commerce/config";
import { MARKETING_SITE_ORIGIN, marketingCanonicalUrl } from "@/lib/marketing/public-site";

/**
 * schema.org JSON-LD for the public site. Ad tools (Meta, AI ad generators)
 * and search engines read this block when they scrape a page, so it states
 * plainly what Kairos is and what it costs. Prices come from the commerce
 * config, so they can't drift from checkout.
 */

export const PLAIN_PRODUCT_DESCRIPTION =
  "Kairos is a personalized yearly planner built from your natal chart. You enter your birth date, time and place and the goals you have for the year. Kairos calculates your real chart and the actual planetary transits of your year, then writes a 52-week plan with quarters, months and weeks, a calendar with moon phases and retrogrades, a journal, and an AI guide called Stelloquy that knows your chart and goals.";

function dollars(cents: number): string {
  return (cents / 100).toFixed(2);
}

/** One public name per plan: "Stelloquy", never "Oracle". */
function publicPlanName(tier: (typeof COMMERCE_TIERS)[number]): string {
  return tier.oracleEnabled ? `${BRAND.product} Planner + ${BRAND.oracle}` : tier.name;
}

function buildOffers() {
  return COMMERCE_TIERS.flatMap((tier) => [
    {
      "@type": "Offer",
      name: `${publicPlanName(tier)}, monthly`,
      price: dollars(tier.monthlyPriceCents),
      priceCurrency: "USD",
      url: marketingCanonicalUrl("/pricing"),
      availability: "https://schema.org/InStock",
      priceSpecification: {
        "@type": "UnitPriceSpecification",
        price: dollars(tier.monthlyPriceCents),
        priceCurrency: "USD",
        billingDuration: "P1M",
        unitText: "month",
      },
    },
    {
      "@type": "Offer",
      name: `${publicPlanName(tier)}, yearly`,
      price: dollars(tier.annualPriceCents),
      priceCurrency: "USD",
      url: marketingCanonicalUrl("/pricing"),
      availability: "https://schema.org/InStock",
      priceSpecification: {
        "@type": "UnitPriceSpecification",
        price: dollars(tier.annualPriceCents),
        priceCurrency: "USD",
        billingDuration: "P1Y",
        unitText: "year",
      },
    },
  ]);
}

export function buildSiteStructuredData() {
  const organizationId = `${MARKETING_SITE_ORIGIN}/#organization`;

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": organizationId,
        name: BRAND.product,
        url: MARKETING_SITE_ORIGIN,
        logo: `${MARKETING_SITE_ORIGIN}/icon-512.png`,
        email: "support@kairosplanner.xyz",
      },
      {
        "@type": "WebSite",
        "@id": `${MARKETING_SITE_ORIGIN}/#website`,
        name: BRAND.product,
        url: MARKETING_SITE_ORIGIN,
        publisher: { "@id": organizationId },
      },
      {
        "@type": "SoftwareApplication",
        "@id": `${MARKETING_SITE_ORIGIN}/#app`,
        name: `${BRAND.product} Planner`,
        alternateName: "Kairos astrology planner",
        description: PLAIN_PRODUCT_DESCRIPTION,
        applicationCategory: "LifestyleApplication",
        applicationSubCategory: "Astrology planner",
        operatingSystem: "Web browser",
        url: MARKETING_SITE_ORIGIN,
        image: `${MARKETING_SITE_ORIGIN}/opengraph-image`,
        publisher: { "@id": organizationId },
        featureList: [
          "52-week plan generated from your natal chart and your goals",
          "Calendar with real planetary transits, moon phases and retrogrades",
          "Journal with each entry stamped with the moon phase and transits",
          "Human Design chart",
          "Quarterly reviews and monthly briefs",
          "Stelloquy, an AI guide that knows your chart, goals and chosen journal entries (Planner + Stelloquy plan)",
        ],
        offers: buildOffers(),
      },
    ],
  };
}

/** Serialise for a <script type="application/ld+json"> tag without allowing `</script>` breakouts. */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
