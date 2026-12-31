import { currentUser } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { AdminSidebar } from "@/components/admin/AdminSidebar";
import { SkyBackdrop } from "@/components/shared/Sky";
import { isArtifactWorkflowEnabled } from "@/lib/artifacts/fulfillment/availability";
import { isPracticeEnabled } from "@/lib/practice/flag";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await currentUser();
  const isAdmin = user?.publicMetadata?.isAdmin === true;

  if (!user || !isAdmin) {
    redirect("/");
  }

  return (
    <div className="relative flex min-h-screen flex-col bg-background md:flex-row">
      <SkyBackdrop seed={907} count={40} horizon={false} />
      <AdminSidebar showArtifactWorkflow={isArtifactWorkflowEnabled()} showPractice={isPracticeEnabled()} />
      <div className="relative flex flex-1 flex-col">
        <main className="flex-1 px-4 py-6 sm:px-6 md:px-8 md:py-8">{children}</main>
      </div>
    </div>
  );
}
