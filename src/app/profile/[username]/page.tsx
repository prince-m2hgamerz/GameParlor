"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { getGameMeta } from "@/games/registry";
import { computeLevelFromXp } from "@/lib/firebase/collections";
import { ButtonLink, EmptyState } from "@/components/design-system";

interface ProfilePayload {
  profile: {
    uid: string;
    username: string;
    displayName: string;
    bio?: string;
    xp?: number;
  } | null;
  stats: Array<{ gameId: string; played: number; wins: number; losses: number; draws: number }>;
}

export default function ProfilePage() {
  const params = useParams<{ username: string }>();
  const [data, setData] = useState<ProfilePayload | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`/api/profiles/${encodeURIComponent(params.username)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setData(d))
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, [params.username]);

  if (loading) {
    return <div className="editorial-container py-20 type-caption text-[var(--fg-muted)]">Loading...</div>;
  }

  if (!data?.profile) {
    return (
      <div className="editorial-container py-16 max-w-md">
        <EmptyState
          title="Player not found"
          description="Check the username and try again."
          action={<ButtonLink href="/dashboard" variant="primary">Dashboard</ButtonLink>}
        />
      </div>
    );
  }

  const p = data.profile;
  const lvl = computeLevelFromXp(p.xp || 0);
  const totalPlayed = data.stats.reduce((a, b) => a + b.played, 0);
  const totalWins = data.stats.reduce((a, b) => a + b.wins, 0);

  return (
    <div className="editorial-container pt-10 sm:pt-14 pb-16">
      <div className="flex flex-wrap items-center gap-5 pb-8 border-b border-[var(--line)]">
        <div className="w-14 h-14 rounded-[12px] bg-[#141413] text-[#faf9f5] flex items-center justify-center type-heading-lg shrink-0">
          {(p.displayName || p.username)[0]?.toUpperCase()}
        </div>
        <div>
          <p className="type-mono-xs text-[var(--fg-subtle)]">@{p.username} · LV {lvl.level}</p>
          <h1 className="type-heading-xl">{p.displayName}</h1>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3 mt-6">
        <div className="rounded-[12px] bg-[var(--bg-card)] border border-[var(--line)] p-4">
          <p className="type-mono-xs text-[var(--fg-subtle)]">PLAYED</p>
          <p className="type-heading-md mt-1">{totalPlayed}</p>
        </div>
        <div className="rounded-[12px] bg-[var(--bg-card)] border border-[var(--line)] p-4">
          <p className="type-mono-xs text-[var(--fg-subtle)]">WINS</p>
          <p className="type-heading-md mt-1">{totalWins}</p>
        </div>
        <div className="rounded-[12px] bg-[var(--bg-card)] border border-[var(--line)] p-4">
          <p className="type-mono-xs text-[var(--fg-subtle)]">XP</p>
          <p className="type-heading-md mt-1">{p.xp || 0}</p>
        </div>
      </div>

      <section className="mt-10">
        <p className="type-mono-xs text-[var(--fg-subtle)] mb-2">STATS BY GAME</p>
        {data.stats.length === 0 ? (
          <p className="type-caption text-[var(--fg-muted)] py-4">No online matches yet.</p>
        ) : (
          <div className="divide-y divide-[var(--line)] border-y border-[var(--line)]">
            {data.stats.map((st) => (
              <div key={st.gameId} className="py-3 flex items-center justify-between gap-4">
                <span className="type-title-sm">{getGameMeta(st.gameId)?.shortName || st.gameId}</span>
                <span className="type-code text-[var(--fg-muted)]">
                  {st.wins}W · {st.losses}L · {st.draws}D
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
