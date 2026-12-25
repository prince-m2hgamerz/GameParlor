"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, Calendar, Lock, Trophy, Users } from "lucide-react";
import type { TournamentRecord, TournamentStatus } from "@/lib/tournaments/types";
import { getGameMeta } from "@/games/registry";
import { FORMAT_LABELS } from "@/lib/tournaments/game-profiles";
import { GameArtwork } from "@/components/artwork/GameArtwork";
import { cx } from "@/components/design-system";

export const STATUS_BADGE: Record<TournamentStatus, { label: string; cls: string }> = {
  draft: { label: "Draft", cls: "bg-[#f5f4ed] text-[#5e5d59] border-[var(--line-strong)] border-dashed" },
  open: { label: "Open", cls: "bg-[#e7efe9] text-[#2e5e44] border-[#b7cfb9]" },
  paused: { label: "Paused", cls: "bg-[#f7f0d8] text-[#7a5b12] border-[#e4c99a]" },
  check_in: { label: "Check-In", cls: "bg-[var(--fg-ink)] text-[var(--bg-canvas)] border-[var(--fg-ink)]" },
  live: { label: "Live", cls: "bg-[#b94a3e] text-[#faf9f5] border-[#b94a3e]" },
  completed: { label: "Completed", cls: "bg-[#e8e6dc] text-[#30302e] border-[var(--line-strong)]" },
  cancelled: { label: "Cancelled", cls: "bg-[#f3dcd9] text-[#8f3d2e] border-[#dfb5af]" },
};

export function formatShortDate(ts: number): string {
  try {
    return new Date(ts).toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

export function TournamentCard({
  tournament,
  href,
}: {
  tournament: TournamentRecord;
  href?: string;
}) {
  const game = getGameMeta(tournament.gameId);
  const fmt = FORMAT_LABELS[tournament.format];
  const st = STATUS_BADGE[tournament.status] || STATUS_BADGE.open;
  const filled = tournament.approvedCount || tournament.participantsCount || 0;
  const pct = Math.min(100, Math.round((filled / Math.max(1, tournament.maxPlayers)) * 100));

  return (
    <Link
      href={href || `/tournaments/${tournament.id}`}
      className="group rounded-[14px] bg-[var(--bg-canvas)] border border-[var(--line)] hover:border-[var(--fg-ink)] overflow-hidden flex flex-col transition-all duration-200 hover:-translate-y-0.5 h-full"
    >
      {/* Cover Image or Game Collage Art */}
      <div className="relative w-full aspect-[16/9] bg-[var(--bg-card)] overflow-hidden border-b border-[var(--line)]">
        {tournament.coverUrl ? (
          <img
            src={tournament.coverUrl}
            alt={tournament.title}
            className="w-full h-full object-cover"
          />
        ) : (
          <GameArtwork slug={tournament.gameId} aspect="wide" className="border-0 rounded-none h-full" />
        )}
        <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
          <span
            className={cx(
              "h-5 px-2 rounded-full border inline-flex items-center gap-1 text-[10px] font-mono uppercase tracking-wider",
              st.cls
            )}
          >
            {tournament.status === "live" && <span className="w-1.5 h-1.5 rounded-full bg-[var(--bg-canvas)] animate-pulse" />}
            {st.label}
          </span>
          {tournament.visibility === "private" && (
            <span className="h-5 px-2 rounded-full bg-[#141413]/85 text-[#faf9f5] inline-flex items-center gap-1 text-[10px] font-mono uppercase">
              <Lock className="w-2.5 h-2.5" /> Private
            </span>
          )}
        </div>
        <span className="absolute bottom-2.5 right-2.5 h-5 px-2 rounded-[5px] bg-[var(--bg-canvas)]/95 border border-[var(--line)] text-[var(--fg-ink)] inline-flex items-center text-[10px] font-mono uppercase">
          {fmt?.short || tournament.format}
        </span>
      </div>

      <div className="p-4 flex flex-col flex-1 justify-between gap-3">
        <div>
          <p className="type-mono-xs text-[var(--fg-subtle)] truncate">
            {game?.shortName || tournament.gameId} · BY {tournament.hostName}
          </p>
          <h3 className="type-title-sm mt-1 line-clamp-1 group-hover:underline underline-offset-4">
            {tournament.title}
          </h3>
          {tournament.championName && tournament.status === "completed" && (
            <p className="type-caption text-[#2e5e44] mt-1 inline-flex items-center gap-1">
              <Trophy className="w-3 h-3" /> Champion: {tournament.championName}
            </p>
          )}
        </div>

        <div className="space-y-2 pt-2 border-t border-[var(--line)]">
          <div className="flex items-center justify-between type-mono-xs text-[var(--fg-muted)]">
            <span className="inline-flex items-center gap-1">
              <Users className="w-3 h-3" /> {filled}/{tournament.maxPlayers}
            </span>
            <span className="inline-flex items-center gap-1">
              <Calendar className="w-3 h-3" /> {formatShortDate(tournament.startsAt)}
            </span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-[var(--bg-strong)] overflow-hidden">
            <div className="h-full bg-[var(--fg-ink)] transition-all" style={{ width: `${pct}%` }} />
          </div>
          <div className="flex items-center justify-between type-micro text-[var(--fg-subtle)]">
            <span>{tournament.prizeDescription ? tournament.prizeDescription.slice(0, 26) : "Free entry"}</span>
            <span className="inline-flex items-center gap-0.5 text-[var(--fg-ink)] font-medium">
              Open <ArrowRight className="w-3 h-3" />
            </span>
          </div>
        </div>
      </div>
    </Link>
  );
}
