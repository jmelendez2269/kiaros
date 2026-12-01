import { NextResponse, type NextRequest } from "next/server";

import {
  ArtifactAdminAccessError,
  requireArtifactAdmin,
} from "@/lib/artifacts/fulfillment/admin-access";
import { searchBirthplaces } from "@/lib/artifacts/fulfillment/place-search";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    await requireArtifactAdmin();
  } catch (error) {
    if (error instanceof ArtifactAdminAccessError) {
      return NextResponse.json({ success: false, error: error.message }, { status: error.status });
    }
    return NextResponse.json({ success: false, error: "Place search failed." }, { status: 500 });
  }

  const query = request.nextUrl.searchParams.get("q") ?? "";
  const result = await searchBirthplaces(query.slice(0, 200));
  if (!result.success) {
    return NextResponse.json({ success: false, error: result.error }, { status: 502 });
  }
  return NextResponse.json({ success: true, places: result.data });
}
