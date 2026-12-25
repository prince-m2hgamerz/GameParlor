"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Radio, RefreshCw } from "lucide-react";
import { getGameMeta } from "@/games/registry";
import { getGameTournamentProfile } from "@/lib/tournaments/game-profiles";
import type {
  TournamentMatchRecord,
  TournamentRecord,
  TournamentRoundRecord,
  TournamentStandingRecord,
} from "@/lib/tournaments/types";
import { BracketViewer } from "@/components/tournaments/BracketViewer";
import { StandingsTable } from "@/components/tournaments/StandingsTable";
import { useTournamentLive } from "@/components/tournaments/useTournamentLive";
import { useAuthStore } from "@/stores/authStore";
import { ButtonLink } from "@/components/design-system";

export default function LiveTournamentPage() {
  const { id } = useParams<{ id: string }>();
  const user = useAuthStore((s) => s.user);
  const getIdToken = useAuthStore((s) => s.getIdToken);

  const [tournament, setTournament] = useState<TournamentRecord | null>(null);
  const [rounds, setRounds] = useState<TournamentRoundRecord[]>([]);
  const [matches, setMatches] = useState<TournamentMatchRecord[]>([]);
  const [standings, setStandings] = useState<TournamentStandingRecord[]>([]);
  const [lastSync, setLastSync] = useState<number>(Date.now());
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const token = await getIdToken();
      const res = await fetch(`/api/tournaments/${id}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error || "Could not load live view.");
        return;
      }
      setTournament(json.tournament);
      setRounds(json.rounds || []);
      setMatches(json.matches || []);
      setStandings(json.standings || []);
      setLastSync(Date.now());
      setError(null);
    } catch {
      setError("Connection lost — retrying...");
    }
  }, [id, getIdToken]);

  useEffect(() => {
    load();
  }, [load, user?.uid]);

  useTournamentLive(id, load, 5000);

  if (error && !tournament) {
    return (
      <div className="editorial-container py-16 space-y-4">
        <p className="type-body text-[#b94a3e]">{error}</p>
        <ButtonLink href={`/tournaments/${id}`} variant="secondary">Back</ButtonLink>
      </div>
    );
  }
  if (!tournament) return <div className="editorial-container py-16 type-caption text-[var(--fg-muted)]">Syncing live board...</div>;

  const game = getGameMeta(tournament.gameId);
  const profile = getGameTournamentProfile(tournament.gameId);
  const activeMatches = matches.filter((m) => ["live", "check_in", "awaiting_confirmation", "disputed"].includes(m.status));
  const upcomingMatches = matches.filter((m) => m.status === "scheduled");

  return (
    <div className="editorial-container pt-6 sm:pt-10 pb-16 space-y-8">
      {/* Live Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[var(--line)]">
        <div className="space-y-1">
          <Link href={`/tournaments/${id}`} className="inline-flex items-center gap-1.5 type-caption text-[var(--fg-muted)] hover:text-[var(--fg-ink)]">
            <ArrowLeft className="w-3.5 h-3.5" /> Details
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 h-6 px-2.5 rounded-full bg-[#b94a3e] text-[#faf9f5] type-mono-xs">
              <Radio className="w-3 h-3 animate-pulse" /> {tournament.status.toUpperCase()}
            </span>
            <h1 className="type-heading-lg">{tournament.title}</h1>
          </div>
          <p className="type-mono-xs text-[var(--fg-subtle)]">
            {game?.shortName} · ROUND {tournament.currentRound}/{tournament.totalRounds} · UPDATED {new Date(lastSync).toLocaleTimeString()}
          </p>
        </div>

        <button
          type="button"
          onClick={load}
          className="h-9 px-4 rounded-[10px] bg-[var(--bg-card)] border border-[var(--line)] hover:border-[var(--fg-ink)] inline-flex items-center gap-2 type-caption cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Sync
        </button>
      </div>

      {/* Active & Upcoming Match Strip */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-[12px] bg-[var(--bg-card)] border border-[var(--line)] p-4 space-y-3">
          <h2 className="type-mono-xs text-[#b94a3e]">ACTIVE MATCHES ({activeMatches.length})</h2>
          {activeMatches.length === 0 ? (
            <p className="type-caption text-[var(--fg-subtle)]">No live matches right now.</p>
          ) : (
            activeMatches.map((m) => (
              <div key={m.id} className="rounded-[10px] bg-[var(--bg-canvas)] border border-[var(--line)] p-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="type-micro text-[var(--fg-subtle)]">{m.label}</div>
                  <div className="type-caption-strong truncate">{m.playerIds.map((u) => m.playerNames[u] || u).join(" vs ")}</div>
                </div>
                {m.roomCode && (
                  <ButtonLink href={`/rooms/${m.roomCode}`} variant="primary" className="h-8 px-3">Watch / Join</ButtonLink>
                )}
              </div>
            ))
          )}
        </div>

        <div className="rounded-[12px] bg-[var(--bg-card)] border border-[var(--line)] p-4 space-y-3">
          <h2 className="type-mono-xs text-[var(--fg-muted)]">UPCOMING ({upcomingMatches.length})</h2>
          {upcomingMatches.length === 0 ? (
            <p className="type-caption text-[var(--fg-subtle)]">No queued matches remaining.</p>
          ) : (
            upcomingMatches.slice(0, 6).map((m) => (
              <div key={m.id} className="rounded-[10px] bg-[var(--bg-canvas)] border border-[var(--line)] p-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="type-micro text-[var(--fg-subtle)]">{m.label}</div>
                  <div className="type-caption-strong truncate">{m.playerIds.map((u) => m.playerNames[u] || u).join(" vs ")}</div>
                </div>
                {m.deadlineAt && (
                  <span className="type-mono-xs text-[var(--fg-subtle)] shrink-0">
                    DUE {new Date(m.deadlineAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                  </span>
                )}
              </div>
            ))
          )}
        </div>
      </div>

      {/* Live Bracket */}
      {tournament.format !== "time_based_leaderboard" && (
        <section className="space-y-3">
          <h2 className="type-heading-md">Live Bracket</h2>
          <BracketViewer rounds={rounds} matches={matches} currentUid={user?.uid} />
        </section>
      )}

      {/* Live Standings */}
      <section className="space-y-3">
        <h2 className="type-heading-md">Live Standings</h2>
        <StandingsTable
          standings={standings}
          format={tournament.format}
          metricLabel={profile.metricLabel}
          metricType={tournament.scoring.metric}
          currentUid={user?.uid}
        />
      </section>
    </div>
  );
}
