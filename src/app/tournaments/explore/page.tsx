"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Plus } from "lucide-react";
import { GAMES_LIST } from "@/games/registry";
import { FORMAT_LABELS } from "@/lib/tournaments/game-profiles";
import type { TournamentRecord } from "@/lib/tournaments/types";
import { TournamentCard } from "@/components/tournaments/TournamentCard";
import { LiveStatusPill } from "@/components/layout/LiveStatusPill";
import { useRealtimeSync } from "@/hooks/useRealtimeSync";
import { useAuthStore } from "@/stores/authStore";
import {
  ButtonLink,
  EmptyState,
  SearchField,
  SectionCountBar,
  SelectFilter,
} from "@/components/design-system";

function ExploreContent() {
  const params = useSearchParams();
  const user = useAuthStore((s) => s.user);
  const getIdToken = useAuthStore((s) => s.getIdToken);

  const [q, setQ] = useState(params.get("q") || "");
  const [gameId, setGameId] = useState(params.get("gameId") || "all");
  const [format, setFormat] = useState(params.get("format") || "all");
  const [status, setStatus] = useState(params.get("status") || "all");
  const [visibility, setVisibility] = useState("all");
  const [sort, setSort] = useState("starts_asc");
  const [size, setSize] = useState("all");
  const [tournaments, setTournaments] = useState<TournamentRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const token = await getIdToken();
      const sp = new URLSearchParams({ gameId, format, status, visibility, sort });
      if (q.trim()) sp.set("q", q.trim());
      if (size === "small") sp.set("maxPlayers", "8");
      if (size === "medium") { sp.set("minPlayers", "9"); sp.set("maxPlayers", "16"); }
      if (size === "large") sp.set("minPlayers", "17");

      const res = await fetch(`/api/tournaments?${sp.toString()}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        cache: "no-store",
      });
      const data = await res.json();
      setTournaments(data.tournaments || []);
    } catch {
      if (!silent) setTournaments([]);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [gameId, format, status, visibility, sort, q, size, getIdToken]);

  useEffect(() => {
    load(false);
  }, [load, user?.uid]);

  const feedStatus = useRealtimeSync(["tournaments", "matches"], () => load(true), { pollMs: 25_000 });

  return (
    <div className="editorial-container pt-8 sm:pt-12 pb-16 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link href="/tournaments" className="inline-flex items-center gap-1.5 type-caption text-[var(--fg-muted)] hover:text-[var(--fg-ink)] mb-2">
            <ArrowLeft className="w-3.5 h-3.5" /> Tournaments
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="type-heading-xl">Explore Tournaments</h1>
            <LiveStatusPill status={feedStatus} />
          </div>
        </div>
        <ButtonLink href="/tournaments/create" variant="primary">
          <Plus className="w-4 h-4" /> Host Tournament
        </ButtonLink>
      </div>

      <SectionCountBar
        count={tournaments.length}
        noun={tournaments.length === 1 ? "TOURNAMENT" : "TOURNAMENTS"}
        right={
          <div className="w-full sm:w-auto grid grid-cols-2 sm:flex sm:flex-wrap gap-2 items-center">
            <SelectFilter
              label="Game"
              value={gameId}
              onChange={setGameId}
              options={[
                { value: "all", label: "All games" },
                ...GAMES_LIST.map((g) => ({ value: g.slug, label: g.shortName })),
              ]}
              className="w-full sm:w-auto"
            />
            <SelectFilter
              label="Format"
              value={format}
              onChange={setFormat}
              options={[
                { value: "all", label: "All formats" },
                ...Object.entries(FORMAT_LABELS).map(([id, m]) => ({ value: id, label: m.short })),
              ]}
              className="w-full sm:w-auto"
            />
            <SelectFilter
              label="Status"
              value={status}
              onChange={setStatus}
              options={[
                { value: "all", label: "All status" },
                { value: "upcoming", label: "Upcoming" },
                { value: "live", label: "Live" },
                { value: "completed", label: "Completed" },
              ]}
              className="w-full sm:w-auto"
            />
            <SelectFilter
              label="Visibility"
              value={visibility}
              onChange={setVisibility}
              options={[
                { value: "all", label: "Visibility" },
                { value: "public", label: "Public" },
                { value: "private", label: "Private" },
              ]}
              className="w-full sm:w-auto"
            />
            <SelectFilter
              label="Size"
              value={size}
              onChange={setSize}
              options={[
                { value: "all", label: "Any size" },
                { value: "small", label: "Up to 8" },
                { value: "medium", label: "9–16" },
                { value: "large", label: "17+" },
              ]}
              className="w-full sm:w-auto"
            />
            <SelectFilter
              label="Sort"
              value={sort}
              onChange={setSort}
              options={[
                { value: "starts_asc", label: "Soonest" },
                { value: "popular", label: "Popular" },
                { value: "newest", label: "Newest" },
              ]}
              className="w-full sm:w-auto"
            />
            <SearchField value={q} onChange={setQ} placeholder="Search..." className="col-span-2 sm:col-span-1" />
          </div>
        }
      />

      {loading ? (
        <div className="py-12 type-caption text-[var(--fg-muted)]">Searching...</div>
      ) : tournaments.length === 0 ? (
        <EmptyState
          title="No tournaments match"
          description="Try clearing filters or start your own event."
          action={<ButtonLink href="/tournaments/create" variant="primary">Create Tournament</ButtonLink>}
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {tournaments.map((t) => (
            <TournamentCard key={t.id} tournament={t} />
          ))}
        </div>
      )}
    </div>
  );
}

export default function ExploreTournamentsPage() {
  return (
    <Suspense fallback={<div className="editorial-container py-20 type-caption">Loading...</div>}>
      <ExploreContent />
    </Suspense>
  );
}
