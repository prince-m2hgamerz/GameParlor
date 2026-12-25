"use client";

import React from "react";
import Link from "next/link";
import { ShieldCheck, Radio, Clock, AlertTriangle } from "lucide-react";
import type { TournamentMatchRecord, TournamentRoundRecord } from "@/lib/tournaments/types";
import { cx } from "@/components/design-system";

export function BracketViewer({
  rounds,
  matches,
  currentUid,
  onSelectMatch,
}: {
  rounds: TournamentRoundRecord[];
  matches: TournamentMatchRecord[];
  currentUid?: string | null;
  onSelectMatch?: (match: TournamentMatchRecord) => void;
}) {
  if (rounds.length === 0) {
    return (
      <div className="rounded-[12px] bg-[var(--bg-card)] border border-dashed border-[var(--line-strong)] p-8 text-center">
        <p className="type-title-sm">Brackets not generated yet</p>
        <p className="type-caption text-[var(--fg-muted)] mt-1">
          Rounds and pairings appear automatically once the host starts the tournament.
        </p>
      </div>
    );
  }

  const stages = Array.from(new Set(rounds.map((r) => r.stage)));
  const stageLabels: Record<string, string> = {
    winners: "Winners Bracket",
    losers: "Losers Bracket",
    grand_finals: "Grand Final",
    knockout: "Knockout Stage",
    group: "Group Stage",
    round_robin: "Round Robin",
    swiss: "Swiss Rounds",
    heat: "Heat Rounds",
    leaderboard: "Open Window",
  };

  return (
    <div className="space-y-8">
      {stages.map((stage) => {
        const stageRounds = rounds
          .filter((r) => r.stage === stage)
          .sort((a, b) => a.roundNumber - b.roundNumber);

        return (
          <div key={stage} className="space-y-3">
            <h3 className="type-mono-xs text-[var(--fg-muted)] border-b border-[var(--line)] pb-2">
              {stageLabels[stage] || stage.toUpperCase()}
            </h3>
            <div className="flex gap-4 overflow-x-auto no-scrollbar pb-2">
              {stageRounds.map((round) => {
                const rMatches = matches
                  .filter((m) => round.matchIds.includes(m.id))
                  .sort((a, b) => a.matchOrder - b.matchOrder);

                return (
                  <div key={round.id} className="min-w-[232px] max-w-[260px] shrink-0 space-y-3">
                    <div className="flex items-center justify-between gap-2 px-1">
                      <span className="type-caption-strong">{round.label}</span>
                      <span
                        className={cx(
                          "type-mono-xs",
                          round.status === "live"
                            ? "text-[#b94a3e]"
                            : round.status === "completed"
                              ? "text-[#2e5e44]"
                              : "text-[var(--fg-subtle)]"
                        )}
                      >
                        {round.status.toUpperCase()}
                      </span>
                    </div>

                    <div className="flex flex-col gap-3">
                      {rMatches.map((m) => {
                        const isMine = Boolean(currentUid && m.playerIds.includes(currentUid));
                        return (
                          <div
                            key={m.id}
                            onClick={() => onSelectMatch?.(m)}
                            role={onSelectMatch ? "button" : undefined}
                            tabIndex={onSelectMatch ? 0 : undefined}
                            onKeyDown={(e) => {
                              if (onSelectMatch && (e.key === "Enter" || e.key === " ")) onSelectMatch(m);
                            }}
                            className={cx(
                              "rounded-[10px] border bg-[var(--bg-canvas)] overflow-hidden transition-colors",
                              onSelectMatch && "cursor-pointer hover:border-[var(--fg-ink)]",
                              isMine ? "border-[var(--fg-ink)] ring-1 ring-[var(--fg-ink)]/15" : "border-[var(--line)]"
                            )}
                          >
                            {/* Match Header */}
                            <div className="px-2.5 py-1.5 bg-[var(--bg-card)] border-b border-[var(--line)] flex items-center justify-between gap-2 text-[10px] font-mono uppercase text-[var(--fg-muted)]">
                              <span className="truncate">{m.label}</span>
                              <span className="inline-flex items-center gap-1 shrink-0">
                                {m.verificationSource === "engine" && (
                                  <ShieldCheck className="w-3 h-3 text-[#2e5e44]" aria-label="Engine verified" />
                                )}
                                {m.status === "live" && <Radio className="w-3 h-3 text-[#b94a3e]" />}
                                {m.status === "disputed" && <AlertTriangle className="w-3 h-3 text-[#b94a3e]" />}
                                {m.status === "awaiting_confirmation" && <Clock className="w-3 h-3 text-[#c9952f]" />}
                                <span>{m.status.replace(/_/g, " ")}</span>
                              </span>
                            </div>

                            {/* Players */}
                            <div className="divide-y divide-[var(--line)]">
                              {m.playerIds.length === 0 ? (
                                <div className="px-3 py-3 type-caption text-[var(--fg-subtle)] italic">
                                  TBD — awaiting prior round
                                </div>
                              ) : (
                                m.playerIds.map((uid) => {
                                  const isWinner = m.winnerIds.includes(uid);
                                  const score = m.scores[uid];
                                  return (
                                    <div
                                      key={uid}
                                      className={cx(
                                        "px-3 py-2 flex items-center justify-between gap-2 type-caption",
                                        isWinner && "bg-[#e7efe9]/60 font-semibold text-[#141413]"
                                      )}
                                    >
                                      <span className="truncate">
                                        {m.playerNames[uid] || uid.slice(0, 8)}
                                        {currentUid === uid ? " (you)" : ""}
                                      </span>
                                      <span className="type-mono-xs text-[var(--fg-muted)] shrink-0">
                                        {score !== undefined ? score : isWinner ? "W" : m.isDraw ? "D" : ""}
                                      </span>
                                    </div>
                                  );
                                })
                              )}
                            </div>

                            {m.roomCode && m.status !== "completed" && (
                              <Link
                                href={`/rooms/${m.roomCode}`}
                                onClick={(e) => e.stopPropagation()}
                                className="block px-3 py-1.5 bg-[var(--fg-ink)] text-[var(--bg-canvas)] text-center type-mono-xs hover:opacity-90"
                              >
                                JOIN ROOM {m.roomCode} →
                              </Link>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
