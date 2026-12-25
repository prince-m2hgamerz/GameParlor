"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Compass, Trophy } from "lucide-react";
import type { NotificationItem, TournamentRecord } from "@/lib/tournaments/types";
import { TournamentCard } from "@/components/tournaments/TournamentCard";
import { LiveStatusPill } from "@/components/layout/LiveStatusPill";
import { useRealtimeSync } from "@/hooks/useRealtimeSync";
import { useAuthStore } from "@/stores/authStore";
import { ButtonLink, EmptyState } from "@/components/design-system";

export default function MyTournamentsDashboardPage() {
  const user = useAuthStore((s) => s.user);
  const getIdToken = useAuthStore((s) => s.getIdToken);
  const [joined, setJoined] = useState<TournamentRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (silent = false) => {
    if (!user || user.isAnonymous) { setLoading(false); return; }
    if (!silent) setLoading(true);
    try {
      const token = await getIdToken();
      const headers = { Authorization: `Bearer ${token}` };
      const [tRes, nRes] = await Promise.all([
        fetch("/api/tournaments?scope=joined&sort=starts_asc", { headers, cache: "no-store" }),
        fetch("/api/notifications", { headers, cache: "no-store" }),
      ]);
      const [tData, nData] = await Promise.all([tRes.json(), nRes.json()]);
      setJoined(tData.tournaments || []);
      setNotifications(nData.notifications || []);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [user, getIdToken]);

  useEffect(() => {
    load(false);
  }, [load]);

  const feedStatus = useRealtimeSync(["tournaments", "matches", "notifications"], () => load(true), {
    enabled: Boolean(user && !user.isAnonymous),
    pollMs: 20_000,
  });

  const wins = joined.filter((t) => t.championUid === user?.uid).length;
  const active = joined.filter((t) => t.status === "live" || t.status === "check_in");
  const upcoming = joined.filter((t) => t.status === "open" || t.status === "paused");
  const history = joined.filter((t) => t.status === "completed" || t.status === "cancelled");

  return (
    <div className="editorial-container pt-8 sm:pt-12 pb-16 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link href="/tournaments" className="inline-flex items-center gap-1.5 type-caption text-[var(--fg-muted)] hover:text-[var(--fg-ink)] mb-2">
            <ArrowLeft className="w-3.5 h-3.5" /> Tournaments
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="type-heading-xl">My Tournaments</h1>
            <LiveStatusPill status={feedStatus} />
          </div>
        </div>
        <ButtonLink href="/tournaments/explore" variant="secondary">
          <Compass className="w-4 h-4" /> Explore Events
        </ButtonLink>
      </div>

      {(!user || user.isAnonymous) ? (
        <EmptyState
          title="Sign in to track your tournaments"
          description="View joined brackets, match assignments, trophies, and notifications."
          action={<ButtonLink href="/auth" variant="primary">Sign in</ButtonLink>}
        />
      ) : loading ? (
        <p className="type-caption text-[var(--fg-muted)]">Loading...</p>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              ["Joined", joined.length],
              ["Live", active.length],
              ["Upcoming", upcoming.length],
              ["Titles Won", wins],
            ].map(([label, val]) => (
              <div key={label as string} className="rounded-[12px] bg-[var(--bg-card)] border border-[var(--line)] p-4">
                <div className="type-mono-xs text-[var(--fg-subtle)]">{label}</div>
                <div className="type-heading-lg mt-1 flex items-center gap-2">
                  {label === "Titles Won" && <Trophy className="w-4 h-4 text-[#d4a63a]" />}
                  {val}
                </div>
              </div>
            ))}
          </div>

          {joined.length === 0 ? (
            <EmptyState
              title="You haven't joined any tournaments yet"
              description="Browse open brackets or create your own."
              action={<ButtonLink href="/tournaments/explore" variant="primary">Find a Tournament</ButtonLink>}
            />
          ) : (
            <div className="space-y-8">
              {active.length > 0 && (
                <section className="space-y-3">
                  <h2 className="type-heading-md">Live & Check-In</h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {active.map((t) => <TournamentCard key={t.id} tournament={t} href={`/tournaments/${t.id}/live`} />)}
                  </div>
                </section>
              )}
              {upcoming.length > 0 && (
                <section className="space-y-3">
                  <h2 className="type-heading-md">Upcoming</h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {upcoming.map((t) => <TournamentCard key={t.id} tournament={t} />)}
                  </div>
                </section>
              )}
              {history.length > 0 && (
                <section className="space-y-3">
                  <h2 className="type-heading-md">History</h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {history.map((t) => <TournamentCard key={t.id} tournament={t} />)}
                  </div>
                </section>
              )}
            </div>
          )}

          {/* Notifications Feed */}
          <section className="rounded-[14px] bg-[var(--bg-canvas)] border border-[var(--line)] p-5 space-y-3">
            <h2 className="type-title-sm">Recent Tournament Notifications</h2>
            {notifications.length === 0 ? (
              <p className="type-caption text-[var(--fg-subtle)]">No notifications yet.</p>
            ) : (
              <div className="divide-y divide-[var(--line)]">
                {notifications.slice(0, 12).map((n) => (
                  <Link key={n.id} href={n.href || "/tournaments"} className="block py-2.5 hover:opacity-80">
                    <div className="type-caption-strong">{n.title}</div>
                    <div className="type-micro text-[var(--fg-muted)]">{n.body}</div>
                  </Link>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
