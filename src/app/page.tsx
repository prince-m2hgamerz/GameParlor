"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Compass,
  Cpu,
  Flame,
  Globe,
  Grid2x2,
  Keyboard,
  Play,
  Sparkles,
  Users,
} from "lucide-react";
import { CATEGORY_LIST, GAMES_LIST } from "@/games/registry";
import { GameArtwork } from "@/components/artwork/GameArtwork";
import { GameCard } from "@/components/games/GameCard";
import { useRealtimeSync } from "@/hooks/useRealtimeSync";
import { Button, ButtonLink, cx } from "@/components/design-system";

interface HealthData {
  realtimeConnected: boolean;
  onlinePlayers?: number;
}

const FEATURED_SLUGS = ["level-devil", "dont-trust-ui", "chess", "ludo"] as const;

export default function HomePage() {
  const router = useRouter();
  const [filter, setFilter] = useState<string>("featured");
  const [roomCode, setRoomCode] = useState("");
  const [health, setHealth] = useState<HealthData | null>(null);

  const loadHealth = useCallback(() => {
    fetch("/api/health", { cache: "no-store" })
      .then((r) => r.json())
      .then((d: HealthData) => setHealth(d))
      .catch(() => setHealth(null));
  }, []);

  useEffect(() => {
    loadHealth();
  }, [loadHealth]);

  useRealtimeSync(["rooms", "matches", "tournaments"], loadHealth, { pollMs: 30_000 });

  const visibleGames = useMemo(() => {
    if (filter === "featured") {
      return GAMES_LIST.filter((g) => g.featured || g.popular).slice(0, 10);
    }
    if (filter === "new") {
      return GAMES_LIST.filter((g) => g.recentlyAdded).slice(0, 10);
    }
    if (filter === "online") {
      return GAMES_LIST.filter((g) => g.modes.includes("online"));
    }
    return GAMES_LIST.filter((g) => g.category === filter);
  }, [filter]);

  function handleJoinCode(e: React.FormEvent) {
    e.preventDefault();
    const code = roomCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (code.length >= 4) router.push(`/rooms/${code}`);
  }

  return (
    <div className="w-full">
      {/* 1. Light Editorial Main Hero */}
      <section className="w-full bg-[var(--bg-canvas)] text-[var(--fg-ink)] pt-8 sm:pt-12 pb-10 border-b border-[var(--line)]">
        <div className="editorial-container grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          <div className="lg:col-span-6 space-y-5">
            <div className="inline-flex items-center gap-2 h-7 px-3 rounded-full bg-[var(--bg-card)] border border-[var(--line)] type-mono-xs text-[var(--fg-muted)]">
              <span
                className={cx(
                  "w-1.5 h-1.5 rounded-full",
                  health?.realtimeConnected ? "bg-[#4d7c58]" : "bg-[#87867f]"
                )}
              />
              {health?.realtimeConnected
                ? `${health.onlinePlayers ?? 0} ONLINE · ${GAMES_LIST.length} GAMES`
                : `${GAMES_LIST.length} GAMES · ${CATEGORY_LIST.length} CATEGORIES`}
            </div>

            <h1 className="type-display-serif text-[var(--fg-ink)]">
              Pick a game. <span className="text-[var(--fg-muted)]">Play instantly.</span>
            </h1>

            <p className="type-body text-[var(--fg-muted)] max-w-md">
              Board classics, multiplayer strategy, troll traps, brain puzzles, and arcade hits — synced in real time across desktop and mobile.
            </p>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <ButtonLink href="/games/level-devil/play" variant="primary">
                <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" /> Level Bihar
              </ButtonLink>
              <ButtonLink href="/games/category/troll-ragebait" variant="secondary">
                <Flame className="w-3.5 h-3.5 text-[#b94a3e]" aria-hidden="true" /> Troll & Rage
              </ButtonLink>
              <ButtonLink href="/games" variant="secondary">
                <Grid2x2 className="w-3.5 h-3.5" aria-hidden="true" /> All {GAMES_LIST.length} Games
              </ButtonLink>
            </div>

            {/* Inline Room Code Join */}
            <form onSubmit={handleJoinCode} className="flex items-center gap-2 max-w-xs pt-2">
              <input
                type="text"
                value={roomCode}
                onChange={(e) => setRoomCode(e.target.value.toUpperCase().slice(0, 8))}
                placeholder="ONLINE ROOM CODE"
                aria-label="Online room code"
                className="flex-1 min-w-0 h-9 px-3 rounded-[8px] bg-[var(--bg-card)] border border-[var(--line-strong)] text-[var(--fg-ink)] placeholder:text-[var(--fg-subtle)] type-code uppercase outline-none focus:border-[var(--fg-ink)]"
              />
              <Button type="submit" variant="primary" className="h-9 px-4">
                Join
              </Button>
            </form>
          </div>

          {/* 4-Game Spotlight Grid */}
          <div className="lg:col-span-6 grid grid-cols-2 gap-3 sm:gap-4">
            {FEATURED_SLUGS.map((slug) => {
              const g = GAMES_LIST.find((x) => x.slug === slug)!;
              return (
                <Link
                  key={slug}
                  href={`/games/${slug}/play`}
                  className="group relative rounded-[12px] overflow-hidden border border-[var(--line)] bg-[var(--bg-card)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--fg-ink)]"
                >
                  <GameArtwork slug={slug} aspect="wide" className="border-0 rounded-none" />
                  <div className="px-3 py-2.5 flex items-center justify-between gap-2 bg-[var(--bg-canvas)] border-t border-[var(--line)]">
                    <div className="min-w-0">
                      <span className="type-caption-strong text-[var(--fg-ink)] block truncate">{g.shortName}</span>
                      <span className="type-micro text-[var(--fg-subtle)] block truncate">{g.categoryLabel}</span>
                    </div>
                    <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-[var(--fg-ink)] text-[var(--bg-canvas)] shrink-0 group-hover:scale-105 transition-transform">
                      <Play className="w-3 h-3 fill-current ml-0.5" />
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* 2. Quick-Start Onboarding Strip */}
      <section className="editorial-container pt-8">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {[
            { icon: Compass, title: "1. Pick any genre", sub: `${CATEGORY_LIST.length} curated categories, all playable.` },
            { icon: Keyboard, title: "2. Multi-touch & keys", sub: "Clear instructions & zero screen jump." },
            { icon: Users, title: "3. Solo, local, or online", sub: "AI bots, pass-and-play, or live rooms." },
          ].map(({ icon: Icon, title, sub }) => (
            <div
              key={title}
              className="rounded-[12px] bg-[var(--bg-card)] border border-[var(--line)] px-4 py-3.5 flex items-center gap-3.5"
            >
              <span className="w-9 h-9 rounded-[10px] bg-[var(--bg-canvas)] border border-[var(--line)] flex items-center justify-center shrink-0">
                <Icon className="w-4 h-4 text-[var(--fg-ink)]" />
              </span>
              <div className="min-w-0">
                <div className="type-title-sm leading-tight">{title}</div>
                <div className="type-caption text-[var(--fg-muted)] leading-snug">{sub}</div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 3. Featured & Filtered Playable Showcase */}
      <section className="editorial-container pt-12">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--line)]">
          <div role="group" aria-label="Filter games" className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 min-w-0">
            {[
              { id: "featured", label: "Popular" },
              { id: "troll-ragebait", label: "Troll & Rage" },
              { id: "new", label: "Just Added" },
              { id: "online", label: `Online (${GAMES_LIST.filter((g) => g.modes.includes("online")).length})` },
              { id: "adventure-platformer", label: "Platformer" },
              { id: "puzzle-brain", label: "Puzzle" },
              { id: "arcade-action", label: "Arcade" },
              { id: "card-casino", label: "Cards" },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                aria-pressed={filter === tab.id}
                onClick={() => setFilter(tab.id)}
                className={cx(
                  "h-9 px-3.5 rounded-full type-caption whitespace-nowrap shrink-0 cursor-pointer border transition-all active:scale-[0.98]",
                  filter === tab.id
                    ? "bg-[var(--fg-ink)] text-[var(--bg-canvas)] border-[var(--fg-ink)]"
                    : "bg-[var(--bg-card)] text-[var(--fg-ink)] border-[var(--line)] hover:bg-[var(--bg-strong)] hover:border-[var(--line-strong)]"
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <Link
            href="/games"
            className="type-caption-strong inline-flex items-center gap-1 text-[var(--fg-muted)] hover:text-[var(--fg-ink)] shrink-0"
          >
            All {GAMES_LIST.length} games <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </Link>
        </div>

        <div key={filter} className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5 sm:gap-4 mt-6 animate-fade-in">
          {visibleGames.map((game) => (
            <GameCard key={game.slug} game={game} />
          ))}
        </div>
      </section>

      {/* 4. Browse by Category */}
      <section className="editorial-container pt-14">
        <div className="flex flex-wrap items-end justify-between gap-3 pb-4 border-b border-[var(--line)]">
          <div>
            <p className="type-mono-xs text-[var(--fg-subtle)]">ORGANIZED LIBRARY</p>
            <h2 className="type-heading-lg mt-1">Browse by Category</h2>
          </div>
          <Link
            href="/games"
            className="type-caption inline-flex items-center gap-1 text-[var(--fg-muted)] hover:text-[var(--fg-ink)]"
          >
            Full library <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6 gap-3 mt-6">
          {CATEGORY_LIST.map((cat) => {
            const count = GAMES_LIST.filter((g) => g.category === cat.id).length;
            const [c1, c2, c3] = cat.accentPalette;
            return (
              <Link
                key={cat.id}
                href={`/games/category/${cat.slug}`}
                className="group rounded-[12px] bg-[var(--bg-card)] border border-[var(--line)] hover:border-[var(--fg-ink)] p-4 flex flex-col justify-between gap-3 transition-all hover:-translate-y-0.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center -space-x-1" aria-hidden="true">
                    <span className="w-3.5 h-3.5 rounded-full border border-[var(--bg-canvas)]" style={{ backgroundColor: c1 }} />
                    <span className="w-3.5 h-3.5 rounded-full border border-[var(--bg-canvas)]" style={{ backgroundColor: c2 }} />
                    <span className="w-3.5 h-3.5 rounded-full border border-[var(--bg-canvas)]" style={{ backgroundColor: c3 }} />
                  </div>
                  <span className="type-mono-xs text-[var(--fg-subtle)]">{count} {count === 1 ? "GAME" : "GAMES"}</span>
                </div>
                <div>
                  <h3 className="type-title-sm group-hover:underline underline-offset-4">{cat.name}</h3>
                  <p className="type-caption text-[var(--fg-muted)] mt-1 line-clamp-2">{cat.tagline}</p>
                </div>
                <span className="type-micro font-mono text-[var(--fg-subtle)] group-hover:text-[var(--fg-ink)] inline-flex items-center gap-1">
                  Explore <ArrowRight className="w-3 h-3" />
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      {/* 5. Spotlight Banner — Level Bihar + Auto Generator */}
      <section className="editorial-container pt-14">
        <div className="rounded-[16px] bg-[var(--bg-card)] border border-[var(--line)] p-6 sm:p-8 grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
          <div className="md:col-span-4 max-w-[260px] mx-auto md:mx-0 w-full">
            <GameArtwork slug="level-devil" aspect="wide" />
          </div>
          <div className="md:col-span-8 space-y-3">
            <span className="inline-flex items-center gap-1.5 h-6 px-2.5 rounded-full bg-[var(--fg-ink)] text-[var(--bg-canvas)] type-mono-xs">
              <Sparkles className="w-3 h-3" /> 16 STAGES + AUTO GENERATOR
            </span>
            <h2 className="type-heading-xl">Level Bihar — Endless Troll Mode</h2>
            <p className="type-body-sm text-[var(--fg-muted)] max-w-xl">
              Play 16 handcrafted troll stages with gravity flips, reversed controls, springs, and bait coins — or generate infinite seeded stages automatically across Spicy, Brutal, and Insane tiers.
            </p>
            <div className="flex flex-wrap gap-2.5 pt-1">
              <ButtonLink href="/games/level-devil/play" variant="primary">
                <Play className="w-3.5 h-3.5 fill-current" /> Play Level Bihar
              </ButtonLink>
              <ButtonLink href="/games/category/troll-ragebait" variant="secondary">
                More Troll Games
              </ButtonLink>
            </div>
          </div>
        </div>
      </section>

      {/* 6. Play Modes Footer Strip */}
      <section className="editorial-container pt-14">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          {[
            { href: "/games", icon: Cpu, title: "Solo & AI", meta: "27 instant games + 10 smart bots" },
            { href: "/games/category/multiplayer-party", icon: Users, title: "Pass & Play", meta: "Local 2–4 player matches" },
            { href: "/play", icon: Globe, title: "Online Rooms", meta: "10 live multiplayer boards" },
          ].map(({ href, icon: Icon, title, meta }) => (
            <Link
              key={title}
              href={href}
              className="rounded-[12px] bg-[var(--bg-canvas)] border border-[var(--line)] hover:border-[var(--fg-ink)] px-5 py-4 flex items-center justify-between gap-4 transition-colors"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <span className="w-9 h-9 rounded-[8px] bg-[var(--bg-card)] border border-[var(--line)] flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <div className="type-title-sm">{title}</div>
                  <div className="type-mono-xs text-[var(--fg-subtle)] truncate">{meta}</div>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 opacity-50 shrink-0" />
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
