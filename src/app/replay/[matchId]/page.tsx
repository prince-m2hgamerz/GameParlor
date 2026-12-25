"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, ChevronLeft, ChevronRight } from "lucide-react";
import { getLocalMatchById } from "@/lib/local-archive";
import { getGameMeta } from "@/games/registry";
import type { GameSlug, RecordedMove } from "@/games/types";
import { Button, EmptyState } from "@/components/design-system";

export default function ReplayPage() {
  const params = useParams<{ matchId: string }>();
  const [gameId, setGameId] = useState<GameSlug | null>(null);
  const [moves, setMoves] = useState<RecordedMove[]>([]);
  const [cursor, setCursor] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const id = params.matchId;
    if (id.startsWith("local-")) {
      const local = getLocalMatchById(id);
      if (local) {
        setGameId(local.gameId);
        setMoves(local.moves || []);
      }
      setLoading(false);
      return;
    }
    fetch(`/api/matches/${encodeURIComponent(id)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.match) {
          setGameId(d.match.gameId);
          setMoves(d.moves || []);
        }
      })
      .finally(() => setLoading(false));
  }, [params.matchId]);

  if (loading) {
    return <div className="editorial-container py-20 type-caption text-[var(--fg-muted)]">Loading replay...</div>;
  }

  if (!gameId || moves.length === 0) {
    return (
      <div className="editorial-container py-16 max-w-xl">
        <EmptyState
          title="Replay unavailable"
          description="No recorded move sequence was found for this match ID."
          action={<Link href="/dashboard" className="h-9 px-6 rounded-[10px] bg-[#141413] text-[#faf9f5] inline-flex items-center type-body">Back to Dashboard</Link>}
        />
      </div>
    );
  }

  const meta = getGameMeta(gameId);
  const activeMove = moves[cursor];

  return (
    <div className="editorial-container pt-10 pb-16 max-w-3xl">
      <Link href="/dashboard" className="inline-flex items-center gap-1.5 type-caption text-[var(--fg-muted)] hover:text-[var(--fg-ink)] mb-6">
        <ArrowLeft className="w-3.5 h-3.5" /> Back to Dashboard
      </Link>
      <p className="type-mono-xs text-[var(--fg-subtle)]">MATCH REPLAY · {meta?.name.toUpperCase()}</p>
      <h1 className="type-heading-lg mt-1">Move {cursor + 1} of {moves.length}</h1>

      <div className="mt-6 rounded-[12px] bg-[var(--bg-card)] border border-[var(--line)] p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="type-mono-xs text-[var(--fg-subtle)]">PLAYER</p>
            <p className="type-title-sm">{activeMove.playerId}</p>
          </div>
          <div className="text-right">
            <p className="type-mono-xs text-[var(--fg-subtle)]">NOTATION</p>
            <p className="type-heading-sm font-mono">{activeMove.notation || "move"}</p>
          </div>
        </div>

        <div className="flex items-center justify-between pt-4 border-t border-[var(--line)]">
          <Button
            variant="secondary"
            disabled={cursor === 0}
            onClick={() => setCursor((c) => Math.max(0, c - 1))}
          >
            <ChevronLeft className="w-4 h-4" /> Previous
          </Button>
          <span className="type-mono-xs text-[var(--fg-muted)]">{cursor + 1} / {moves.length}</span>
          <Button
            variant="primary"
            disabled={cursor >= moves.length - 1}
            onClick={() => setCursor((c) => Math.min(moves.length - 1, c + 1))}
          >
            Next <ChevronRight className="w-4 h-4" />
          </Button>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap gap-1.5">
        {moves.map((m, idx) => (
          <button
            key={m.seq}
            type="button"
            onClick={() => setCursor(idx)}
            className={`px-2.5 py-1 rounded-[6px] border type-code text-[12px] cursor-pointer ${
              idx === cursor
                ? "bg-[#141413] text-[#faf9f5] border-[#141413]"
                : "bg-[var(--bg-card)] border-[var(--line)]"
            }`}
          >
            {idx + 1}. {m.notation || "move"}
          </button>
        ))}
      </div>
    </div>
  );
}
