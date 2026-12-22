"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { ChatIcon, FileTextIcon, MetricsIcon, OrlisMark } from "./Icons";
import { ThemeToggle } from "./ThemeToggle";

const NAV_ITEMS = [
  { href: "/chat", label: "Chat", icon: ChatIcon },
  { href: "/documents", label: "Documentos", icon: FileTextIcon },
  { href: "/metrics", label: "Métricas", icon: MetricsIcon },
] as const;

interface DashboardNavProps {
  userEmail: string;
  userName?: string | null;
  signOutSlot: ReactNode;
}

export function DashboardNav({ userEmail, userName, signOutSlot }: DashboardNavProps) {
  const pathname = usePathname();
  const initial = (userName?.trim() || userEmail).slice(0, 1).toUpperCase();

  return (
    <header className="site-header">
      <div className="dash-header-inner">
        <div className="dash-header-top">
          <Link href="/" className="brand-link">
            <OrlisMark size={28} />
            <span>Orlis</span>
          </Link>

          <nav className="dash-nav-links dash-nav-desktop" aria-label="Navegación principal">
            {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
              const active = pathname === href || pathname.startsWith(`${href}/`);
              return (
                <Link
                  key={href}
                  href={href}
                  className={`dash-nav-link${active ? " active" : ""}`}
                  aria-current={active ? "page" : undefined}
                >
                  <Icon size={16} />
                  <span>{label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="header-actions">
            <ThemeToggle />
            <div className="user-chip" title={userEmail}>
              <span className="user-avatar" aria-hidden="true">
                {initial}
              </span>
              <span className="user-email">{userEmail}</span>
            </div>
            {signOutSlot}
          </div>
        </div>

        <nav className="dash-nav-links dash-nav-mobile" aria-label="Navegación móvil">
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const active = pathname === href || pathname.startsWith(`${href}/`);
            return (
              <Link
                key={href}
                href={href}
                className={`dash-nav-link${active ? " active" : ""}`}
                aria-current={active ? "page" : undefined}
              >
                <Icon size={15} />
                <span>{label}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
