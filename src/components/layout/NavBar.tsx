"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Search,
  Menu,
  X,
  ChevronRight,
  User,
  Volume2,
  VolumeX,
  Gamepad2,
  Globe,
  Trophy,
  BarChart3,
  Users,
  Flame,
  Settings,
  Compass,
} from "lucide-react";
import { NavPill, Button, cx } from "@/components/design-system";
import { useAuthStore } from "@/stores/authStore";
import { useSettingsStore } from "@/stores/settingsStore";
import { NotificationsBell } from "@/components/layout/NotificationsBell";

const LEFT_NAV = [
  { href: "/games", label: "Games", tip: "Browse all 37 playable games by category", icon: Gamepad2 },
  { href: "/play", label: "Rooms", tip: "Create or join online multiplayer rooms", icon: Globe },
  { href: "/tournaments", label: "Tournaments", tip: "Join or host player-driven brackets", icon: Trophy },
  { href: "/leaderboards", label: "Ranks", tip: "Global & game-specific Elo rankings", icon: BarChart3 },
];

export function NavBar({ dark = false }: { dark?: boolean }) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const user = useAuthStore((s) => s.user);
  const profile = useAuthStore((s) => s.profile);
  const soundMuted = useSettingsStore((s) => s.soundMuted);
  const toggleSound = useSettingsStore((s) => s.toggleSound);

  // Main navigation is consistently clean & light across the platform
  const isDark = dark;

  useEffect(() => {
    setMobileOpen(false);
    setSearchOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileOpen && !searchOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMobileOpen(false);
        setSearchOpen(false);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen, searchOpen]);

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = query.trim();
    router.push(trimmed ? `/games?q=${encodeURIComponent(trimmed)}` : "/games");
    setSearchOpen(false);
  }

  return (
    <header
      className={cx(
        "w-full h-[68px] sm:h-[76px] sticky top-0 z-40 transition-colors border-b",
        isDark
          ? "bg-[#141413]/95 backdrop-blur-sm text-[#faf9f5] border-[#262624]"
          : "bg-[var(--bg-canvas)]/95 backdrop-blur-sm text-[var(--fg-ink)] border-[var(--line)]"
      )}
    >
      <div className="editorial-container h-full flex items-center justify-between gap-3">
        {/* Left Navigation Pills */}
        <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-1.5">
          {LEFT_NAV.map(({ href, label, tip, icon: Icon }) => {
            const active = pathname === href || pathname.startsWith(href + "/");
            return (
              <NavPill
                key={href}
                href={href}
                dark={isDark}
                active={active}
                title={tip}
                className="gap-1.5"
              >
                <Icon className="w-3.5 h-3.5 opacity-80" aria-hidden="true" />
                <span>{label}</span>
              </NavPill>
            );
          })}
        </nav>

        {/* Mobile menu trigger */}
        <div className="flex lg:hidden items-center gap-2">
          <Button
            variant={isDark ? "icon-dark" : "icon"}
            onClick={() => setMobileOpen((v) => !v)}
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileOpen}
            title="Menu"
            className="h-9 w-9 rounded-[10px]"
          >
            {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </Button>
        </div>

        {/* Centered Brand Wordmark */}
        <Link
          href="/"
          className="inline-flex items-center gap-2 type-title-sm tracking-[0.2em] uppercase select-none whitespace-nowrap lg:absolute lg:left-1/2 lg:-translate-x-1/2 hover:opacity-80 transition-opacity"
          aria-label="Parlor Home"
          title="Back to Parlor Home"
        >
          <span aria-hidden="true" className={cx("w-2.5 h-2.5 rounded-[3px] shrink-0", isDark ? "bg-[#faf9f5]" : "bg-[var(--fg-ink)]")} />
          <span>PARLOR</span>
        </Link>

        {/* Right Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          <div className="hidden md:flex items-center gap-1.5">
            <NavPill
              href="/games/category/troll-ragebait"
              dark={isDark}
              active={pathname.startsWith("/games/category/troll-ragebait")}
              title="Play Troll & Ragebait games"
              className="gap-1.5"
            >
              <Flame className="w-3.5 h-3.5 text-[#b94a3e]" aria-hidden="true" />
              <span>Troll</span>
            </NavPill>
            <NavPill
              href="/friends"
              dark={isDark}
              active={pathname.startsWith("/friends")}
              title="Friends list & invites"
              className="gap-1.5"
            >
              <Users className="w-3.5 h-3.5 opacity-80" aria-hidden="true" />
              <span>Friends</span>
            </NavPill>
            <NavPill
              href={user ? "/dashboard" : "/auth"}
              dark={isDark}
              active={pathname.startsWith("/dashboard") || pathname.startsWith("/auth")}
              title={user ? "Open your dashboard" : "Sign in or play as guest"}
              className="gap-1.5"
            >
              <User className="w-3.5 h-3.5 opacity-80" aria-hidden="true" />
              <span>{user ? (profile?.displayName?.split(" ")[0] || "Profile") : "Sign in"}</span>
            </NavPill>
          </div>
          <NotificationsBell />
          <Button
            variant={isDark ? "icon-dark" : "icon"}
            onClick={() => setSearchOpen((v) => !v)}
            aria-label="Search games"
            aria-expanded={searchOpen}
            title="Search all games"
            className="h-9 w-9 rounded-[10px]"
          >
            <Search className="w-4 h-4" />
          </Button>
          <Button
            variant={isDark ? "icon-dark" : "icon"}
            onClick={toggleSound}
            aria-label={soundMuted ? "Unmute game audio" : "Mute game audio"}
            title={soundMuted ? "Unmute audio" : "Mute audio"}
            className="h-9 w-9 rounded-[10px]"
          >
            {soundMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </Button>
        </div>
      </div>

      {/* Expandable quick search bar */}
      {searchOpen && (
        <div
          className={cx(
            "border-b py-3 animate-fade-in",
            isDark ? "bg-[#141413] border-[#3d3d3a]" : "bg-[var(--bg-card)] border-[var(--line)]"
          )}
        >
          <div className="editorial-container">
            <form onSubmit={handleSearchSubmit} className="flex items-center gap-2 max-w-lg ml-auto">
              <div className="relative flex-1">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--fg-subtle)]" aria-hidden="true" />
                <input
                  autoFocus
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  aria-label="Search all games"
                  placeholder="Search Level Bihar, Don't Trust UI, Mancala, Go..."
                  className={cx(
                    "w-full h-10 pl-9 pr-4 rounded-[10px] type-caption outline-none",
                    isDark
                      ? "bg-[#262624] text-[#faf9f5] border border-[#3d3d3a]"
                      : "bg-[var(--bg-canvas)] text-[var(--fg-ink)] border border-[var(--line-strong)] focus:border-[var(--fg-ink)]"
                  )}
                />
              </div>
              <Button type="submit" variant={isDark ? "small-dark" : "primary"} className="h-10 px-4">
                Find
              </Button>
            </form>
          </div>
        </div>
      )}

      {/* Mobile Drawer */}
      {mobileOpen && (
        <>
          <div
            className="lg:hidden fixed inset-0 top-[68px] sm:top-[76px] z-40 bg-[#141413]/35 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <div
            className={cx(
              "lg:hidden absolute top-[68px] sm:top-[76px] inset-x-0 z-50 border-b py-2 shadow-sm max-h-[calc(100vh-80px)] overflow-y-auto animate-fade-in",
              isDark
                ? "bg-[#141413] border-[#3d3d3a] text-[#faf9f5]"
                : "bg-[var(--bg-canvas)] border-[var(--line)] text-[var(--fg-ink)]"
            )}
          >
            <nav aria-label="Mobile menu" className="editorial-container flex flex-col divide-y divide-[var(--line)]">
              {[
                { href: "/games", label: "All Games", sub: "37 playable titles across 11 categories", icon: Gamepad2 },
                { href: "/games/level-devil/play", label: "Level Bihar", sub: "16 trap stages + auto level generator", icon: Compass },
                { href: "/games/category/troll-ragebait", label: "Troll & Ragebait", sub: "5 chaotic trick & rage games", icon: Flame },
                { href: "/play", label: "Online Rooms", sub: "Multiplayer codes & matchmaking", icon: Globe },
                { href: "/tournaments", label: "Tournaments", sub: "Single-elimination brackets", icon: Trophy },
                { href: "/leaderboards", label: "Rankings", sub: "Global & per-game Elo ladders", icon: BarChart3 },
                { href: "/friends", label: "Friends", sub: "Connect & send game invites", icon: Users },
                { href: user ? "/dashboard" : "/auth", label: user ? "Dashboard" : "Sign in", sub: user ? "Stats & recent matches" : "Account or instant guest play", icon: User },
                { href: "/settings", label: "Settings", sub: "Audio, theme & privacy", icon: Settings },
              ].map(({ href, label, sub, icon: Icon }) => {
                const isActive = pathname === href || (href !== "/" && pathname.startsWith(href + "/"));
                return (
                  <Link
                    key={href}
                    href={href}
                    aria-current={isActive ? "page" : undefined}
                    className={cx(
                      "flex items-center justify-between gap-3 py-3 px-2 -mx-2 rounded-[10px] transition-colors",
                      isActive ? "bg-[var(--bg-card)]" : "hover:bg-[var(--bg-card)]/60"
                    )}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={cx(
                          "w-9 h-9 rounded-[10px] border flex items-center justify-center shrink-0",
                          isActive
                            ? "bg-[var(--fg-ink)] text-[var(--bg-canvas)] border-[var(--fg-ink)]"
                            : "bg-[var(--bg-card)] text-[var(--fg-ink)] border-[var(--line)]"
                        )}
                      >
                        <Icon className="w-4 h-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <div className="type-title-sm leading-tight">{label}</div>
                        <div className="type-micro text-[var(--fg-muted)] truncate">{sub}</div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 opacity-50 shrink-0" aria-hidden="true" />
                  </Link>
                );
              })}
            </nav>
          </div>
        </>
      )}
    </header>
  );
}
