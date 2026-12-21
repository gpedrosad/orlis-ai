import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { SignOutButton } from "@/components/AuthButtons";

/** Todo lo que está bajo este layout requiere sesión. */
export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  if (!session?.user?.email) redirect("/?login=required");
  return (
    <>
      <nav className="nav">
        <Link href="/" className="brand">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.svg" alt="" width={22} height={22} />
          Orlis
        </Link>
        <Link href="/chat">Chat</Link>
        <Link href="/documents">Documentos</Link>
        <Link href="/metrics">Métricas</Link>
        <span className="spacer" />
        <span className="muted">{session.user.email}</span>
        <SignOutButton />
      </nav>
      <main>{children}</main>
    </>
  );
}
