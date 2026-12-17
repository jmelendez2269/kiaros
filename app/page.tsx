import { auth } from "@clerk/nextjs/server";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { JsonLd } from "@/components/marketing/JsonLd";
import { KairosHome } from "@/components/marketing/KairosHome";
import { buildSiteStructuredData } from "@/lib/marketing/structured-data";
import { homeMarketingMetadata } from "@/lib/marketing/public-page-metadata";

export const metadata: Metadata = homeMarketingMetadata;

export default async function HomePage() {
  const { userId } = await auth();
  if (userId) redirect("/insights");

  return (
    <>
      <JsonLd data={buildSiteStructuredData()} />
      <KairosHome isSignedIn={false} />
    </>
  );
}
