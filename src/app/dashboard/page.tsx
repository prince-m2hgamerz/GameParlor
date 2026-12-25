"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Play } from "lucide-react";
import { useAuthStore } from "@/stores/authStore";
import { useRealtimeSync } from "@/hooks/useRealtimeSync";
import { LiveStatusPill } from "@/components/layout/LiveStatusPill";
import { GAMES_LIST, getGameMeta } from "@/games/registry";
import { ACHIEVEMENTS_CATALOG, computeLevelFromXp } from "@/lib/firebase/collections";
import { getLocalStatsSummary, type LocalMatchEntry } from "@/lib/local-archive";
import { GameArtwork } from "@/components/artwork/GameArtwork";
import { Button, ButtonLink, EmptyState, SectionCountBar } from "@/components/design-system";

export default function DashboardPage() {
  const user = useAuthStore((s) => s.user);
  const profile = useAuthStore((s) => s.profile);
  const guestLocalName = useAuthStore((s) => s.guestLocalName);
  const signOut = useAuthStore((s) => s.signOut);

  const refreshProfile = useAuthStore((s) => s.refreshProfile);

  const [localStats, setLocalStats] = useState<{
    total: number;
    wins: number;
    losses: number;
    draws: number;
    entries: LocalMatchEntry[];
  }>({ total: 0, wins: 0, losses: 0, draws: 0, entries: [] });

  const refreshAll = useCallback(() => {
    setLocalStats(getLocalStatsSummary());
    if (user && !user.isAnonymous) {
      void refreshProfile();
    }
  }, [user, refreshProfile]);

  useEffect(() => {
    setLocalStats(getLocalStatsSummary());
    const onStorage = () => setLocalStats(getLocalStatsSummary());
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const feedStatus = useRealtimeSync(["matches", "profile", "tournaments", "notifications"], refreshAll, {
    pollMs: 45_000,
  });

  const xp = profile?.xp ?? 0;
  const levelInfo = computeLevelFromXp(xp);
  const displayName = profile?.displayName || user?.displayName || guestLocalName || "Player";
  const winRate = localStats.total > 0 ? Math.round((localStats.wins / localStats.total) * 100) : 0;
  const quickPickSlugs = ["level-devil", "dont-trust-ui", "chess", "ludo", "poker-practice"];
  const quickPicks = quickPickSlugs
    .map((s) => GAMES_LIST.find((g) => g.slug === s))
    .filter((g): g is (typeof GAMES_LIST)[number] => Boolean(g));

  return (
    <div className="editorial-container pt-10 sm:pt-14 pb-16">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-8 border-b border-[var(--line)]">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1.5">
            <p className="type-mono-xs text-[var(--fg-subtle)]">
              {user ? `LV ${levelInfo.level} · ${xp} XP` : "GUEST"}
            </p>
            <LiveStatusPill status={feedStatus} />
          </div>
          <h1 className="type-heading-xl">{displayName}</h1>
          <p className="type-caption text-[var(--fg-muted)] mt-1">Track matches, XP, quick launches, and badges.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <ButtonLink href="/play" variant="primary">Online room</ButtonLink>
          {user ? (
            <>
              <ButtonLink href={`/profile/${profile?.username || user.uid}`} variant="secondary">Profile</ButtonLink>
              <Button variant="secondary" onClick={() => signOut()}>Sign out</Button>
            </>
          ) : (
            <ButtonLink href="/auth" variant="secondary">Sign in</ButtonLink>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <section className="mt-6 grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          ["PLAYED", String(localStats.total)],
          ["W / L / D", `${localStats.wins} / ${localStats.losses} / ${localStats.draws}`],
          ["WIN RATE", localStats.total > 0 ? `${winRate}%` : "—"],
          ["LEVEL", user ? `LV ${levelInfo.level}` : "GUEST"],
        ].map(([label, val]) => (
          <div key={label} className="rounded-[12px] bg-[var(--bg-card)] border border-[var(--line)] p-4">
            <p className="type-mono-xs text-[var(--fg-subtle)]">{label}</p>
            <p className="type-heading-md mt-1">{val}</p>
            {label === "LEVEL" && user && (
              <div className="mt-2 h-1.5 rounded-full bg-[var(--bg-strong)] overflow-hidden">
                <div
                  className="h-full bg-[var(--fg-ink)] transition-all duration-300"
                  style={{ width: `${levelInfo.progressPct}%` }}
                />
              </div>
            )}
          </div>
        ))}
      </section>

      {/* Quick Launch Visual Grid */}
      <section className="mt-10">
        <p className="type-mono-xs text-[var(--fg-subtle)] mb-3">QUICK PLAY</p>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {quickPicks.map((g) => (
            <Link
              key={g.slug}
              href={`/games/${g.slug}/play`}
              className="group rounded-[10px] bg-[var(--bg-card)] border border-[var(--line)] overflow-hidden hover:border-[var(--line-strong)] transition-colors"
            >
              <GameArtwork slug={g.slug} aspect="wide" className="border-0 rounded-none" />
              <div className="px-3 py-2 flex items-center justify-between">
                <span className="type-caption-strong truncate">{g.shortName}</span>
                <Play className="w-3 h-3 opacity-60 group-hover:opacity-100" />
              </div>
            </Link>
          ))}
        </div>
      </section>

      <div className="mt-10 grid grid-cols-1 lg:grid-cols-12 gap-10">
        <div className="lg:col-span-7">
          <SectionCountBar count={localStats.entries.length} noun="RECENT MATCHES" />
          {localStats.entries.length === 0 ? (
            <div className="mt-5">
              <EmptyState
                title="No matches yet"
                description="Finish any game to record it here."
                action={<ButtonLink href="/games" variant="primary">Play a game</ButtonLink>}
              />
            </div>
          ) : (
            <div className="divide-y divide-[var(--line)] border-b border-[var(--line)]">
              {localStats.entries.slice(0, 10).map((entry) => {
                const meta = getGameMeta(entry.gameId);
                return (
                  <div key={entry.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="type-title-sm">{meta?.shortName || entry.gameId}</span>
                        <span className="type-mono-xs px-2 py-0.5 rounded-[4px] bg-[var(--bg-strong)] border border-[var(--line)]">
                          {entry.result.toUpperCase()}
                        </span>
                      </div>
                      <span className="type-mono-xs text-[var(--fg-subtle)]">
                        {entry.opponentLabel} · {entry.movesCount}M
                      </span>
                    </div>
                    <div className="flex gap-2">
                      {entry.moves && entry.moves.length > 0 && (
                        <ButtonLink href={`/replay/${entry.id}`} variant="small">Replay</ButtonLink>
                      )}
                      <ButtonLink href={`/games/${entry.gameId}/play`} variant="small">Rematch</ButtonLink>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-5">
          <p className="type-mono-xs text-[var(--fg-subtle)] mb-3">BADGES</p>
          <div className="flex flex-wrap gap-2">
            {ACHIEVEMENTS_CATALOG.map((ach) => (
              <span
                key={ach.id}
                title={ach.description}
                className="px-3 py-1.5 rounded-[8px] bg-[var(--bg-card)] border border-[var(--line)] type-caption"
              >
                {ach.title}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
