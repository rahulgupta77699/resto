"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import SignOutButton from "./SignOutButton";
import {
  AdminShieldIcon,
  BrandMark,
  DashboardIcon,
  ExternalLinkIcon,
  HistoryReceiptIcon,
  MenuBookIcon,
  WaiterBellIcon,
} from "./Icons";

const links = [
  { href: "/dashboard", label: "Orders", icon: DashboardIcon, exact: true },
  { href: "/dashboard/waiter", label: "Waiter", icon: WaiterBellIcon, exact: false },
  { href: "/dashboard/menu", label: "Menu", icon: MenuBookIcon, exact: false },
  { href: "/dashboard/history", label: "History", icon: HistoryReceiptIcon, exact: false },
  { href: "/dashboard/admin", label: "Admin", icon: AdminShieldIcon, exact: false },
];

export default function DashboardNav({
  restaurantId,
  restaurantName,
  restaurantSlug,
  email,
}: {
  restaurantId?: string;
  restaurantName: string;
  restaurantSlug?: string;
  email?: string;
}) {
  const pathname = usePathname();
  const supabase = useMemo(() => createClient(), []);
  const [liveName, setLiveName] = useState<string | null>(null);

  useEffect(() => {
    if (!restaurantId) return;
    const ch = supabase
      .channel(`nav-restaurant-${restaurantId}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "restaurants",
          filter: `id=eq.${restaurantId}`,
        },
        (payload) => {
          const nextName = (payload.new as { name?: string } | null)?.name;
          if (nextName) setLiveName(nextName);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(ch);
    };
  }, [supabase, restaurantId]);

  const displayName = liveName ?? restaurantName;
  const activeLink =
    links.find((l) => (l.exact ? pathname === l.href : pathname.startsWith(l.href))) ?? links[0];

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-neutral-200 bg-white">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 md:h-16">
          {/* Left: Dynamic Restaurant Brand */}
          <Link href="/dashboard" className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-neutral-900 text-white">
              <BrandMark className="h-4 w-4 text-orange-500" />
            </div>
            <div className="min-w-0">
              <p
                className="truncate text-sm font-bold tracking-tight text-neutral-900 sm:text-base"
                title={displayName}
              >
                {displayName}
              </p>
              <p className="truncate text-[11px] font-medium text-neutral-500 md:hidden">
                {activeLink.label}
              </p>
              {email && (
                <p className="hidden truncate text-[11px] font-medium text-neutral-400 md:block">
                  {email}
                </p>
              )}
            </div>
          </Link>

          {/* Center: Desktop Primary Tabs */}
          <nav aria-label="Primary navigation" className="hidden h-full items-center gap-1 md:flex">
            {links.map((l) => {
              const Icon = l.icon;
              const active = l.exact ? pathname === l.href : pathname.startsWith(l.href);
              return (
                <Link
                  key={l.href}
                  href={l.href}
                  className={`relative inline-flex h-full items-center gap-2 px-3.5 text-sm font-semibold transition ${
                    active ? "text-neutral-900" : "text-neutral-500 hover:text-neutral-900"
                  }`}
                >
                  <Icon className={`h-4 w-4 ${active ? "text-orange-600" : "text-neutral-400"}`} />
                  <span>{l.label}</span>
                  {active && (
                    <span className="absolute inset-x-2 bottom-0 h-[2px] bg-orange-600" />
                  )}
                </Link>
              );
            })}
          </nav>

          {/* Right: Live Menu + Logout */}
          <div className="flex shrink-0 items-center gap-2">
            {restaurantSlug && (
              <Link
                href={`/menu/${restaurantSlug}?table=1`}
                target="_blank"
                title="Live Customer Menu"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-neutral-200 bg-neutral-50 px-3 text-xs font-semibold text-neutral-700 transition hover:border-neutral-300 hover:bg-neutral-100"
              >
                <span className="hidden sm:inline">Live Menu</span>
                <ExternalLinkIcon className="h-3.5 w-3.5" />
              </Link>
            )}
            <span className="md:hidden">
              <SignOutButton compact />
            </span>
            <span className="hidden md:inline-flex">
              <SignOutButton />
            </span>
          </div>
        </div>
      </header>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-neutral-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
      >
        <div className="mx-auto grid h-16 max-w-lg grid-cols-5">
          {links.map((l) => {
            const Icon = l.icon;
            const active = l.exact ? pathname === l.href : pathname.startsWith(l.href);
            return (
              <Link
                key={l.href}
                href={l.href}
                className={`relative flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition ${
                  active ? "text-orange-600" : "text-neutral-500 hover:text-neutral-900"
                }`}
              >
                {active && <span className="absolute top-0 h-[2px] w-8 bg-orange-600" />}
                <Icon className={`h-5 w-5 ${active ? "text-orange-600" : "text-neutral-400"}`} />
                <span className="truncate">{l.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
