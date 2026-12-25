"use client";

import React from "react";
import Link from "next/link";
import { Play, Globe, Users, User } from "lucide-react";
import type { GameMetadata } from "@/games/types";
import { GameArtwork } from "@/components/artwork/GameArtwork";
import { NewBadge, cx } from "@/components/design-system";

export function GameCard({
  game,
  variant = "compact",
}: {
  game: GameMetadata;
  variant?: "compact" | "detailed";
}) {
  const isOnline = game.modes.includes("online");
  const isSoloOnly = game.playerCounts.length === 1 && game.playerCounts[0] === 1;
  const playersText =
    game.playerCounts.length > 1
      ? `${game.playerCounts[0]}–${game.playerCounts[game.playerCounts.length - 1]}P`
      : `${game.playerCounts[0]}P`;
  const shortDiff = game.difficultyLabel === "Intermediate" ? "Med" : game.difficultyLabel === "Accessible" ? "Easy" : "Deep";

  return (
    <article className="group flex flex-col rounded-[12px] bg-[var(--bg-card)] border border-[var(--line)] overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--line-strong)] active:scale-[0.99] h-full">
      <Link
        href={`/games/${game.slug}/play`}
        className="relative block overflow-hidden shrink-0"
        title={`Play ${game.name} — ${game.controlsHint}`}
      >
        <GameArtwork slug={game.slug} aspect="square" className="border-0 rounded-none" />
        <div className="absolute top-2 left-2 flex flex-wrap gap-1.5">
          {game.recentlyAdded && <NewBadge />}
          {isOnline && (
            <span className="h-5 px-1.5 rounded-[5px] bg-[#141413]/90 text-[#faf9f5] inline-flex items-center gap-1 text-[10px] font-mono tracking-wide uppercase">
              <Globe className="w-2.5 h-2.5" aria-hidden="true" /> Live
            </span>
          )}
        </div>
        {/* Always gently accessible on touch devices, hover-elevated on desktop */}
        <span className="absolute bottom-2 right-2 h-7 px-2.5 rounded-full bg-[#141413]/92 text-[#faf9f5] inline-flex items-center gap-1 type-micro uppercase tracking-wider opacity-95 sm:opacity-0 sm:translate-y-1 sm:group-hover:opacity-100 sm:group-hover:translate-y-0 transition-all duration-200">
          <Play className="w-2.5 h-2.5 fill-current" aria-hidden="true" /> Play
        </span>
      </Link>

      <div className="p-3 flex flex-col flex-1 justify-between gap-2.5">
        <div className="min-w-0">
          <Link
            href={`/games/${game.slug}/play`}
            className="type-title-sm block truncate hover:underline underline-offset-4"
            title={game.name}
          >
            {game.shortName}
          </Link>
          <p className="type-micro text-[var(--fg-subtle)] truncate mt-0.5">
            {game.subcategory}
          </p>
          {variant === "detailed" && (
            <p className="type-caption text-[var(--fg-muted)] line-clamp-2 mt-1.5 leading-snug">
              {game.tagline}
            </p>
          )}
        </div>

        <div className="flex items-center justify-between gap-1.5 pt-1.5 border-t border-[var(--line)]">
          <span
            className="type-mono-xs text-[var(--fg-subtle)] inline-flex items-center gap-1 truncate"
            title={`${game.playerCounts.join("/")} players · ${game.difficultyLabel} · ${game.estimatedMinutes}`}
          >
            {isSoloOnly ? (
              <User className="w-3 h-3 shrink-0" aria-hidden="true" />
            ) : (
              <Users className="w-3 h-3 shrink-0" aria-hidden="true" />
            )}
            <span>
              {playersText} · {shortDiff}
            </span>
          </span>
          <Link
            href={`/games/${game.slug}`}
            className={cx(
              "min-h-[28px] px-2.5 rounded-[6px] inline-flex items-center type-micro font-mono bg-[var(--bg-strong)] border border-[var(--line)]",
              "text-[var(--fg-ink)] hover:border-[var(--line-strong)] shrink-0 transition-colors"
            )}
            title={`Rules & controls for ${game.name}`}
          >
            Rules
          </Link>
        </div>
      </div>
    </article>
  );
}
