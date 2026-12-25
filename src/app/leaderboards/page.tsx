"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { MULTIPLAYER_GAMES } from "@/games/registry";
import { LiveStatusPill } from "@/components/layout/LiveStatusPill";
import { useRealtimeSync } from "@/hooks/useRealtimeSync";
import { EmptyState, SectionCountBar, ButtonLink, cx } from "@/components/design-system";

interface LeaderboardEntry {
  rank: number;
  uid: string;
  name?: string;
  rating?: number;
  weeklyRating?: number;
  monthlyRating?: number;
  wins?: number;
  losses?: number;
  draws?: number;
}

export default function LeaderboardsPage() {
  const [gameId, setGameId] = useState("chess");
  const [period, setPeriod] = useState("all");
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);

  const loadBoard = useCallback((silent = false) => {
    if (!silent) setLoading(true);
    fetch(`/api/leaderboards?gameId=${gameId}&period=${period}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setEntries(d.entries || []))
      .catch(() => {
        if (!silent) setEntries([]);
      })
      .finally(() => {
        if (!silent) setLoading(false);
      });
  }, [gameId, period]);

  useEffect(() => {
    loadBoard(false);
  }, [loadBoard]);

  const feedStatus = useRealtimeSync(
    ["leaderboards", "matches", "tournaments"],
    () => loadBoard(true),
    { pollMs: 30_000 }
  );

  return (
    <div className="editorial-container pt-8 sm:pt-12 pb-16">
      <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-2.5 mb-2">
            <LiveStatusPill status={feedStatus} />
          </div>
          <h1 className="type-heading-xl">Rankings</h1>
          <p className="type-caption text-[var(--fg-muted)] mt-1">Updates live after every rated online match.</p>
        </div>
        <div className="flex gap-1.5">
          {(
            [
              ["all", "All time"],
              ["weekly", "Week"],
              ["monthly", "Month"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setPeriod(id)}
              className={cx(
                "h-7 px-3.5 rounded-full type-caption cursor-pointer border transition-colors",
                period === id
                  ? "bg-[#141413] text-[#faf9f5] border-[#141413]"
                  : "bg-[var(--bg-card)] border-[var(--line)] hover:bg-[var(--bg-strong)]"
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Horizontal game picker pills */}
      <div className="flex gap-2 overflow-x-auto pb-3 no-scrollbar">
        {MULTIPLAYER_GAMES.map((g) => (
          <button
            key={g.slug}
            type="button"
            onClick={() => setGameId(g.slug)}
            className={cx(
              "h-7 px-3.5 rounded-full type-caption whitespace-nowrap shrink-0 cursor-pointer border transition-colors",
              gameId === g.slug
                ? "bg-[var(--bg-strong)] text-[#141413] border-[#141413]"
                : "bg-[var(--bg-card)] border-[var(--line)] hover:bg-[var(--bg-strong)]"
            )}
          >
            {g.shortName}
          </button>
        ))}
      </div>

      <SectionCountBar count={entries.length} noun="PLAYERS" />

      {loading ? (
        <div className="py-12 type-caption text-[var(--fg-muted)]">Loading...</div>
      ) : entries.length === 0 ? (
        <div className="mt-8">
          <EmptyState
            title="No ranked matches yet"
            description="Win a rated online game to appear on the board."
            action={<ButtonLink href="/play" variant="primary">Play rated</ButtonLink>}
          />
        </div>
      ) : (
        <div className="mt-2 border-b border-[var(--line)]">
          <div className="grid grid-cols-12 gap-3 py-3 type-mono-xs text-[var(--fg-subtle)]">
            <div className="col-span-2 sm:col-span-1">#</div>
            <div className="col-span-5">Player</div>
            <div className="col-span-2 text-right">Elo</div>
            <div className="col-span-3 sm:col-span-4 text-right">W / L / D</div>
          </div>
          {entries.map((e) => {
            const rating =
              period === "weekly" ? e.weeklyRating : period === "monthly" ? e.monthlyRating : e.rating;
            return (
              <div key={e.uid} className="border-t border-[var(--line)] py-3.5 grid grid-cols-12 gap-3 items-center">
                <div className="col-span-2 sm:col-span-1 type-label-mono">{String(e.rank).padStart(2, "0")}</div>
                <div className="col-span-5">
                  <Link href={`/profile/${e.uid}`} className="type-title-sm hover:underline underline-offset-4">
                    {e.name || e.uid.slice(0, 8)}
                  </Link>
                </div>
                <div className="col-span-2 text-right type-code">{rating ?? 1200}</div>
                <div className="col-span-3 sm:col-span-4 text-right type-caption text-[var(--fg-muted)]">
                  {e.wins ?? 0} / {e.losses ?? 0} / {e.draws ?? 0}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
