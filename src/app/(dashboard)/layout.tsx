import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { SignOutButton } from "@/components/AuthButtons";
import { DashboardNav } from "@/components/DashboardNav";

/** Todo lo que está bajo este layout requiere sesión. */
export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  if (!session?.user?.email) redirect("/?login=required");

  return (
    <div className="page-shell">
      <div className="ambient-bg" aria-hidden="true">
        <div className="ambient-grid" />
        <div className="ambient-glow ambient-glow-gold" />
        <div className="ambient-glow ambient-glow-cobalt" />
      </div>
      <DashboardNav
        userEmail={session.user.email}
        userName={session.user.name}
        signOutSlot={<SignOutButton />}
      />
      <main id="main-content" className="dashboard-main">
        {children}
      </main>
    </div>
  );
}
