"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Gamepad2, Globe, Home, Trophy, User } from "lucide-react";
import { cx } from "@/components/design-system";
import { useAuthStore } from "@/stores/authStore";

export function MobileBottomNav() {
  const pathname = usePathname();
  const user = useAuthStore((s) => s.user);

  // Hide inside active live play screens so game controls get full screen space
  if (pathname.endsWith("/play") && pathname.startsWith("/games/")) {
    return null;
  }

  const tabs = [
    { href: "/", label: "Home", icon: Home, match: (p: string) => p === "/" },
    { href: "/games", label: "Games", icon: Gamepad2, match: (p: string) => p.startsWith("/games") },
    { href: "/play", label: "Rooms", icon: Globe, match: (p: string) => p.startsWith("/play") || p.startsWith("/rooms") },
    { href: "/tournaments", label: "Events", icon: Trophy, match: (p: string) => p.startsWith("/tournaments") || p.startsWith("/leaderboards") },
    {
      href: user ? "/dashboard" : "/auth",
      label: user ? "Profile" : "Sign in",
      icon: User,
      match: (p: string) => p.startsWith("/dashboard") || p.startsWith("/profile") || p.startsWith("/auth") || p.startsWith("/settings") || p.startsWith("/friends"),
    },
  ];

  return (
    <nav
      aria-label="Mobile bottom navigation"
      className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-[var(--bg-canvas)]/95 backdrop-blur-sm border-t border-[var(--line)] pb-[env(safe-area-inset-bottom)]"
    >
      <div className="grid grid-cols-5 h-16">
        {tabs.map(({ href, label, icon: Icon, match }) => {
          const active = match(pathname);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={cx(
                "flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors touch-game",
                active ? "text-[var(--fg-ink)]" : "text-[var(--fg-subtle)] hover:text-[var(--fg-ink)]"
              )}
            >
              <span
                className={cx(
                  "flex items-center justify-center w-10 h-6 rounded-full transition-colors",
                  active && "bg-[var(--bg-strong)]"
                )}
              >
                <Icon className="w-[18px] h-[18px]" strokeWidth={active ? 2.2 : 1.8} aria-hidden="true" />
              </span>
              <span className="leading-none">{label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
