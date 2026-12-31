import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { getAppProfile } from "@/lib/app/get-app-profile";
import { DataUnavailable } from "@/components/shared/DataUnavailable";
import { isPracticeEnabled } from "@/lib/practice/flag";
import Link from "next/link";

export default async function OnboardingRootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { userId } = await auth();
  if (!userId) redirect("/sign-in");

  const profileResult = await getAppProfile(userId);

  // This bounce back to /today is the far half of the loop: (app) sends a user
  // here when its profile lookup comes back empty, and this sends them back.
  // While the data API is flaky, whichever query failed decided the direction.
  // Redirect only on a lookup that actually succeeded.
  if (profileResult.status === "unavailable") {
    return <DataUnavailable />;
  }

  if (profileResult.status === "ok" && profileResult.profile.onboarding_completed_at) {
    redirect("/today");
  }

  return (
    <div className="min-h-screen bg-stone-950 bg-shell-glow">
      {isPracticeEnabled() ? (
        <p className="px-4 pt-4 text-sm text-bone-muted">
          <Link href="/forecasts/practice/joined" className="underline-offset-4 hover:underline">Spaces you joined</Link>
        </p>
      ) : null}
      {children}
    </div>
  );
}
