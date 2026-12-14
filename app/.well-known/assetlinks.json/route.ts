import { NextResponse } from "next/server";

import { buildAssetLinks } from "@/lib/android/asset-links";

// Read the environment at request time, so setting the fingerprint in Vercel
// takes effect without a rebuild.
export const dynamic = "force-dynamic";

export function GET() {
  const result = buildAssetLinks(
    process.env.ANDROID_TWA_PACKAGE_NAME,
    process.env.ANDROID_TWA_SHA256_CERT_FINGERPRINTS,
  );

  if (!result.success) {
    // Not configured (or misconfigured): publish nothing rather than a link
    // Android would reject. The reason goes to the server log only.
    console.warn(`[assetlinks] ${result.error}`);
    return new NextResponse("Not found", { status: 404 });
  }

  return NextResponse.json(result.data, {
    headers: { "Cache-Control": "public, max-age=3600" },
  });
}
