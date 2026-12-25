"use client";

import React from "react";
import type { TournamentFormat, TournamentStandingRecord } from "@/lib/tournaments/types";
import { cx } from "@/components/design-system";

export function StandingsTable({
  standings,
  format,
  metricLabel,
  metricType,
  currentUid,
}: {
  standings: TournamentStandingRecord[];
  format: TournamentFormat;
  metricLabel?: string;
  metricType?: "time_asc" | "score_desc";
  currentUid?: string | null;
}) {
  if (standings.length === 0) {
    return (
      <div className="rounded-[12px] bg-[var(--bg-card)] border border-dashed border-[var(--line-strong)] p-6 text-center type-caption text-[var(--fg-muted)]">
        Standings will populate once the tournament begins.
      </div>
    );
  }

  const groups = Array.from(new Set(standings.map((s) => s.groupId).filter(Boolean) as string[])).sort();
  const sections = groups.length > 0
    ? groups.map((g) => ({ title: `Group ${g}`, rows: standings.filter((s) => s.groupId === g) }))
    : [{ title: null, rows: standings }];

  const isLeaderboard = format === "time_based_leaderboard";

  return (
    <div className="space-y-6">
      {sections.map((sec) => (
        <div key={sec.title || "all"} className="rounded-[12px] border border-[var(--line)] bg-[var(--bg-canvas)] overflow-hidden">
          {sec.title && (
            <div className="px-4 py-2 bg-[var(--bg-card)] border-b border-[var(--line)] type-mono-xs text-[var(--fg-muted)]">
              {sec.title}
            </div>
          )}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--line)] type-mono-xs text-[var(--fg-subtle)]">
                  <th className="py-2.5 px-3 w-10">#</th>
                  <th className="py-2.5 px-3">Player</th>
                  {isLeaderboard ? (
                    <>
                      <th className="py-2.5 px-3 text-right">{metricLabel || (metricType === "time_asc" ? "Best Time" : "Best Score")}</th>
                      <th className="py-2.5 px-3 text-right">Tiebreak</th>
                    </>
                  ) : (
                    <>
                      <th className="py-2.5 px-3 text-right">P</th>
                      <th className="py-2.5 px-3 text-right">W/D/L</th>
                      <th className="py-2.5 px-3 text-right">Pts</th>
                      <th className="py-2.5 px-3 text-right hidden sm:table-cell">
                        {format === "swiss" ? "Buchholz" : "Diff"}
                      </th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {sec.rows.map((row, idx) => (
                  <tr
                    key={row.uid}
                    className={cx(
                      "type-caption transition-colors",
                      currentUid === row.uid && "bg-[var(--bg-card)] font-semibold",
                      row.eliminated && "opacity-60"
                    )}
                  >
                    <td className="py-2.5 px-3 type-mono-xs text-[var(--fg-muted)]">
                      {String(sec.title ? idx + 1 : row.rank).padStart(2, "0")}
                    </td>
                    <td className="py-2.5 px-3">
                      <span className="truncate block">
                        {row.displayName}
                        {row.eliminated ? " · out" : ""}
                      </span>
                    </td>
                    {isLeaderboard ? (
                      <>
                        <td className="py-2.5 px-3 text-right type-code">
                          {row.bestMetric !== null && row.bestMetric !== undefined
                            ? metricType === "time_asc"
                              ? `${row.bestMetric}s`
                              : row.bestMetric
                            : "—"}
                        </td>
                        <td className="py-2.5 px-3 text-right type-mono-xs text-[var(--fg-subtle)]">
                          {row.tiebreaker || "—"}
                        </td>
                      </>
                    ) : (
                      <>
                        <td className="py-2.5 px-3 text-right type-mono-xs">{row.played}</td>
                        <td className="py-2.5 px-3 text-right type-mono-xs text-[var(--fg-muted)]">
                          {row.wins}/{row.draws}/{row.losses}
                        </td>
                        <td className="py-2.5 px-3 text-right type-code font-semibold">{row.points}</td>
                        <td className="py-2.5 px-3 text-right type-mono-xs text-[var(--fg-subtle)] hidden sm:table-cell">
                          {row.tiebreaker}
                        </td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}
    </div>
  );
}
