import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { SkyBackdrop } from "@/components/shared/Sky";

export default async function RenewalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { userId } = await auth();
  if (!userId) redirect("/sign-in");

  return (
    <div className="relative min-h-screen overflow-hidden bg-stone-950 bg-shell-glow text-bone">
      <SkyBackdrop seed={707} count={70} />
      <div className="relative">{children}</div>
    </div>
  );
}
