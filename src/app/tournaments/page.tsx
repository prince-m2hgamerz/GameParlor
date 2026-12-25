"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Compass, LayoutDashboard, Plus, Radio, Trophy } from "lucide-react";
import type { TournamentRecord } from "@/lib/tournaments/types";
import { TournamentCard } from "@/components/tournaments/TournamentCard";
import { LiveStatusPill } from "@/components/layout/LiveStatusPill";
import { useRealtimeSync } from "@/hooks/useRealtimeSync";
import { useAuthStore } from "@/stores/authStore";
import { Button, ButtonLink, EmptyState } from "@/components/design-system";

export default function TournamentsHomePage() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const getIdToken = useAuthStore((s) => s.getIdToken);

  const [tournaments, setTournaments] = useState<TournamentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [inviteCode, setInviteCode] = useState("");
  const [codeError, setCodeError] = useState<string | null>(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const token = await getIdToken();
      const res = await fetch("/api/tournaments?sort=starts_asc", {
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
  }, [getIdToken]);

  useEffect(() => {
    load(false);
  }, [load, user?.uid]);

  const feedStatus = useRealtimeSync(["tournaments", "matches"], () => load(true), { pollMs: 25_000 });

  async function handleLookupCode(e: React.FormEvent) {
    e.preventDefault();
    setCodeError(null);
    const cleaned = inviteCode.trim().toUpperCase();
    if (cleaned.length < 4) return;
    try {
      const res = await fetch(`/api/tournaments/lookup?code=${encodeURIComponent(cleaned)}`);
      const data = await res.json();
      if (!res.ok || !data?.tournamentId) {
        setCodeError(data?.error || "Code not found.");
      } else {
        router.push(`/tournaments/${data.tournamentId}?code=${encodeURIComponent(cleaned)}`);
      }
    } catch {
      setCodeError("Could not look up code.");
    }
  }

  const live = tournaments.filter((t) => t.status === "live" || t.status === "check_in");
  const upcoming = tournaments.filter((t) => t.status === "open" || t.status === "paused");
  const completed = tournaments.filter((t) => t.status === "completed");
  const featured = [...live, ...upcoming].slice(0, 3);

  return (
    <div className="w-full">
      {/* Light Editorial Hero */}
      <section className="w-full bg-[var(--bg-canvas)] border-b border-[var(--line)] pt-8 sm:pt-12 pb-10">
        <div className="editorial-container space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div className="max-w-xl space-y-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <p className="type-mono-xs text-[var(--fg-subtle)]">PLAYER-HOSTED · ZERO ADMIN</p>
                <LiveStatusPill status={feedStatus} />
              </div>
              <h1 className="type-display-sans text-[var(--fg-ink)]">Tournaments</h1>
              <p className="type-body text-[var(--fg-muted)]">
                Any registered player can host brackets, invite friends, verify matches automatically, and crown champions.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <ButtonLink href="/tournaments/create" variant="primary">
                <Plus className="w-4 h-4" /> Create Tournament
              </ButtonLink>
              <ButtonLink href="/tournaments/explore" variant="secondary">
                <Compass className="w-4 h-4" /> Explore
              </ButtonLink>
            </div>
          </div>

          {/* Quick links + Private Invite Code Join */}
          <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
            <div className="flex flex-wrap gap-2">
              <Link
                href="/tournaments/host"
                className="h-9 px-4 rounded-full bg-[var(--bg-card)] border border-[var(--line)] hover:border-[var(--fg-ink)] inline-flex items-center gap-2 type-caption transition-colors"
              >
                <LayoutDashboard className="w-3.5 h-3.5" /> Host Dashboard
              </Link>
              <Link
                href="/tournaments/my"
                className="h-9 px-4 rounded-full bg-[var(--bg-card)] border border-[var(--line)] hover:border-[var(--fg-ink)] inline-flex items-center gap-2 type-caption transition-colors"
              >
                <Trophy className="w-3.5 h-3.5" /> My Tournaments
              </Link>
            </div>

            <form onSubmit={handleLookupCode} className="flex items-center gap-2 w-full sm:w-auto">
              <input
                type="text"
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value.toUpperCase().slice(0, 12))}
                placeholder="INVITE CODE"
                aria-label="Private tournament invite code"
                className="flex-1 sm:w-40 h-9 px-3 rounded-[8px] bg-[var(--bg-card)] border border-[var(--line-strong)] type-code uppercase outline-none focus:border-[var(--fg-ink)]"
              />
              <Button type="submit" variant="secondary" className="h-9 px-4">
                Join
              </Button>
            </form>
          </div>
          {codeError && (
            <p role="alert" aria-live="polite" className="type-caption text-[#b94a3e]">
              {codeError}
            </p>
          )}
        </div>
      </section>

      <div className="editorial-container pt-10 pb-16 space-y-12">
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4" aria-label="Loading tournaments">
            {[0, 1, 2].map((idx) => (
              <div
                key={idx}
                className="h-56 rounded-[14px] bg-[var(--bg-card)] border border-[var(--line)] p-5 space-y-4 animate-pulse"
              >
                <div className="h-4 w-24 rounded bg-[var(--bg-strong)]" />
                <div className="h-6 w-3/4 rounded bg-[var(--bg-strong)]" />
                <div className="h-4 w-full rounded bg-[var(--bg-canvas)]" />
                <div className="h-4 w-2/3 rounded bg-[var(--bg-canvas)]" />
              </div>
            ))}
          </div>
        ) : tournaments.length === 0 ? (
          <EmptyState
            title="No public tournaments yet"
            description="Host the first community bracket — pick any game, choose a format, and share the link."
            action={
              <ButtonLink href="/tournaments/create" variant="primary">
                <Plus className="w-4 h-4" /> Create first tournament
              </ButtonLink>
            }
          />
        ) : (
          <>
            {/* Featured */}
            {featured.length > 0 && (
              <section className="space-y-4">
                <div className="flex items-center justify-between border-b border-[var(--line)] pb-3">
                  <h2 className="type-heading-md">Featured</h2>
                  <Link href="/tournaments/explore" className="type-caption inline-flex items-center gap-1 text-[var(--fg-muted)] hover:text-[var(--fg-ink)]">
                    Explore all <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {featured.map((t) => (
                    <TournamentCard key={t.id} tournament={t} />
                  ))}
                </div>
              </section>
            )}

            {/* Live */}
            {live.length > 0 && (
              <section className="space-y-4">
                <div className="flex items-center gap-2 border-b border-[var(--line)] pb-3">
                  <Radio className="w-4 h-4 text-[#b94a3e]" />
                  <h2 className="type-heading-md">Live Now ({live.length})</h2>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {live.map((t) => (
                    <TournamentCard key={t.id} tournament={t} href={`/tournaments/${t.id}/live`} />
                  ))}
                </div>
              </section>
            )}

            {/* Upcoming */}
            <section className="space-y-4">
              <div className="flex items-center justify-between border-b border-[var(--line)] pb-3">
                <h2 className="type-heading-md">Upcoming ({upcoming.length})</h2>
                <Link href="/tournaments/explore?status=upcoming" className="type-caption text-[var(--fg-muted)] hover:text-[var(--fg-ink)]">
                  Filter →
                </Link>
              </div>
              {upcoming.length === 0 ? (
                <p className="type-caption text-[var(--fg-subtle)]">No upcoming brackets open right now.</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {upcoming.map((t) => (
                    <TournamentCard key={t.id} tournament={t} />
                  ))}
                </div>
              )}
            </section>

            {/* Recently Completed */}
            {completed.length > 0 && (
              <section className="space-y-4">
                <div className="border-b border-[var(--line)] pb-3">
                  <h2 className="type-heading-md">Recently Completed</h2>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {completed.slice(0, 6).map((t) => (
                    <TournamentCard key={t.id} tournament={t} />
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
}
