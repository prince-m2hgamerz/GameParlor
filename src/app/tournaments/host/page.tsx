"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Plus, Settings } from "lucide-react";
import type { TournamentRecord } from "@/lib/tournaments/types";
import { TournamentCard } from "@/components/tournaments/TournamentCard";
import { LiveStatusPill } from "@/components/layout/LiveStatusPill";
import { useRealtimeSync } from "@/hooks/useRealtimeSync";
import { useAuthStore } from "@/stores/authStore";
import { ButtonLink, EmptyState } from "@/components/design-system";

export default function HostDashboardPage() {
  const user = useAuthStore((s) => s.user);
  const getIdToken = useAuthStore((s) => s.getIdToken);
  const [list, setList] = useState<TournamentRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (silent = false) => {
    if (!user || user.isAnonymous) { setLoading(false); return; }
    if (!silent) setLoading(true);
    try {
      const token = await getIdToken();
      const res = await fetch("/api/tournaments?scope=hosted&sort=newest", {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      const data = await res.json();
      setList(data.tournaments || []);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [user, getIdToken]);

  useEffect(() => {
    load(false);
  }, [load]);

  const feedStatus = useRealtimeSync(["tournaments", "matches"], () => load(true), {
    enabled: Boolean(user && !user.isAnonymous),
    pollMs: 20_000,
  });

  const stats = {
    total: list.length,
    live: list.filter((t) => t.status === "live").length,
    completed: list.filter((t) => t.status === "completed").length,
    players: list.reduce((s, t) => s + (t.approvedCount || t.participantsCount || 0), 0),
  };

  return (
    <div className="editorial-container pt-8 sm:pt-12 pb-16 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link href="/tournaments" className="inline-flex items-center gap-1.5 type-caption text-[var(--fg-muted)] hover:text-[var(--fg-ink)] mb-2">
            <ArrowLeft className="w-3.5 h-3.5" /> Tournaments
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="type-heading-xl">Host Dashboard</h1>
            <LiveStatusPill status={feedStatus} />
          </div>
          <p className="type-body-sm text-[var(--fg-muted)] mt-1">Manage every tournament you created — no platform approval required.</p>
        </div>
        <ButtonLink href="/tournaments/create" variant="primary">
          <Plus className="w-4 h-4" /> Create Tournament
        </ButtonLink>
      </div>

      {(!user || user.isAnonymous) ? (
        <EmptyState
          title="Sign in to host tournaments"
          description="Any registered player can create, manage, and complete brackets."
          action={<ButtonLink href="/auth" variant="primary">Sign in</ButtonLink>}
        />
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              ["Hosted", stats.total],
              ["Live", stats.live],
              ["Completed", stats.completed],
              ["Registrations", stats.players],
            ].map(([label, val]) => (
              <div key={label as string} className="rounded-[12px] bg-[var(--bg-card)] border border-[var(--line)] p-4">
                <div className="type-mono-xs text-[var(--fg-subtle)]">{label}</div>
                <div className="type-heading-lg mt-1">{val}</div>
              </div>
            ))}
          </div>

          {loading ? (
            <p className="type-caption text-[var(--fg-muted)]">Loading...</p>
          ) : list.length === 0 ? (
            <EmptyState
              title="No hosted tournaments yet"
              description="Launch your first community bracket in under a minute."
              action={<ButtonLink href="/tournaments/create" variant="primary">Create Tournament</ButtonLink>}
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {list.map((t) => (
                <div key={t.id} className="flex flex-col gap-2">
                  <TournamentCard tournament={t} href={`/tournaments/${t.id}/host`} />
                  <Link
                    href={`/tournaments/${t.id}/host`}
                    className="h-9 rounded-[8px] bg-[var(--bg-card)] border border-[var(--line)] hover:border-[var(--fg-ink)] inline-flex items-center justify-center gap-1.5 type-caption"
                  >
                    <Settings className="w-3.5 h-3.5" /> Manage Console
                  </Link>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
