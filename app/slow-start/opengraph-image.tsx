import { MARKETING_OG_IMAGE_SIZE, renderMarketingOgImage } from "@/lib/marketing/marketing-og-image";
import { SLOW_START_MARKETING_DESCRIPTION, SLOW_START_MARKETING_TITLE } from "@/lib/marketing/public-page-metadata";
import { SLOW_START_HEADLINE } from "@/lib/marketing/slow-start";

export const alt = SLOW_START_MARKETING_TITLE;
export const size = MARKETING_OG_IMAGE_SIZE;
export const contentType = "image/png";

export default async function Image() {
  return renderMarketingOgImage({
    kicker: "The Slow Start",
    title: SLOW_START_HEADLINE,
    subtitle: SLOW_START_MARKETING_DESCRIPTION,
  });
}
