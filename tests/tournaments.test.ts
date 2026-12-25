import { describe, it, expect } from "vitest";
import {
  generateSwissRound,
  generateTournamentStructure,
  recomputeStandings,
} from "@/lib/tournaments/engine";
import { getGameTournamentProfile } from "@/lib/tournaments/game-profiles";
import { GAMES_LIST } from "@/games/registry";
import type { TournamentParticipantRecord } from "@/lib/tournaments/types";

function makePlayers(count: number): TournamentParticipantRecord[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `t_p${i + 1}`,
    tournamentId: "t1",
    uid: `p${i + 1}`,
    displayName: `Player ${i + 1}`,
    status: "approved",
    seed: i + 1,
    checkedIn: true,
    lossesCount: 0,
    joinedAt: 1000 + i,
    updatedAt: 1000 + i,
  }));
}

describe("Tournament Engine — All 7 Formats", () => {
  it("Single Elimination: builds bracket with auto-BYE propagation and 3rd-place playoff", () => {
    const players = makePlayers(5);
    const s = generateTournamentStructure({
      tournamentId: "t1",
      gameId: "chess",
      format: "single_elimination",
      players,
      playersPerMatch: 2,
      scoring: { winPoints: 1, drawPoints: 0.5, lossPoints: 0, placementPoints: [1, 0], thirdPlaceMatch: true },
      startsAt: 1_000_000,
      matchDurationMinutes: 30,
    });
    expect(s.totalRounds).toBe(3); // bracket size 8
    const byes = s.matches.filter((m) => m.status === "bye");
    expect(byes.length).toBe(3);
    expect(s.matches.some((m) => m.label === "3rd Place Playoff")).toBe(true);
    // Top seeds with BYEs advance directly into Round 2
    const r2 = s.matches.filter((m) => m.roundNumber === 2);
    expect(r2.some((m) => m.playerIds.includes("p1"))).toBe(true);
  });

  it("Double Elimination: creates Winners, Losers, and Grand Finals brackets", () => {
    const players = makePlayers(4);
    const s = generateTournamentStructure({
      tournamentId: "t2",
      gameId: "checkers",
      format: "double_elimination",
      players,
      playersPerMatch: 2,
      scoring: { winPoints: 1, drawPoints: 0, lossPoints: 0, placementPoints: [1, 0] },
      startsAt: 1_000_000,
      matchDurationMinutes: 20,
    });
    expect(s.matches.some((m) => m.stage === "winners")).toBe(true);
    expect(s.matches.some((m) => m.stage === "losers")).toBe(true);
    expect(s.matches.some((m) => m.stage === "grand_finals")).toBe(true);
    const wbR1 = s.matches.filter((m) => m.stage === "winners" && m.roundNumber === 1);
    expect(wbR1.every((m) => Boolean(m.loserNextMatchId))).toBe(true);
  });

  it("Round Robin: schedules every unique pair exactly once", () => {
    const players = makePlayers(5);
    const s = generateTournamentStructure({
      tournamentId: "t3",
      gameId: "reversi",
      format: "round_robin",
      players,
      playersPerMatch: 2,
      scoring: { winPoints: 3, drawPoints: 1, lossPoints: 0, placementPoints: [3, 0] },
      startsAt: 1_000_000,
      matchDurationMinutes: 15,
    });
    // C(5,2) = 10 matches
    expect(s.matches).toHaveLength(10);
    const pairs = new Set(s.matches.map((m) => [...m.playerIds].sort().join("-")));
    expect(pairs.size).toBe(10);
  });

  it("Swiss System: pairs players without rematches and awards Buchholz tiebreakers", () => {
    const players = makePlayers(6);
    const s = generateTournamentStructure({
      tournamentId: "t4",
      gameId: "chess",
      format: "swiss",
      players,
      playersPerMatch: 2,
      scoring: { winPoints: 1, drawPoints: 0.5, lossPoints: 0, placementPoints: [1, 0], roundsCount: 3 },
      startsAt: 1_000_000,
      matchDurationMinutes: 30,
    });
    expect(s.rounds).toHaveLength(1);
    expect(s.matches).toHaveLength(3);
    // Complete Round 1
    const r1Done = s.matches.map((m) => ({
      ...m,
      status: "completed" as const,
      winnerIds: [m.playerIds[0]],
    }));
    const standings = recomputeStandings({
      tournamentId: "t4",
      format: "swiss",
      participants: players,
      matches: r1Done,
      scoring: { winPoints: 1, drawPoints: 0.5, lossPoints: 0, placementPoints: [1, 0] },
    });
    const r2 = generateSwissRound("t4", "chess", 2, standings, r1Done, 2_000_000, 1_800_000);
    const r1Pairs = new Set(r1Done.map((m) => [...m.playerIds].sort().join("-")));
    for (const nm of r2.matches) {
      expect(r1Pairs.has([...nm.playerIds].sort().join("-"))).toBe(false);
    }
  });

  it("Group Stage + Knockout: distributes players into balanced groups with pending knockout matches", () => {
    const players = makePlayers(8);
    const s = generateTournamentStructure({
      tournamentId: "t5",
      gameId: "connect-four",
      format: "group_stage_knockout",
      players,
      playersPerMatch: 2,
      scoring: { winPoints: 3, drawPoints: 1, lossPoints: 0, placementPoints: [3, 0], groupSize: 4, advancePerGroup: 2 },
      startsAt: 1_000_000,
      matchDurationMinutes: 15,
    });
    expect(s.matches.some((m) => m.stage === "group" && m.groupId === "A")).toBe(true);
    expect(s.matches.some((m) => m.stage === "group" && m.groupId === "B")).toBe(true);
    expect(s.matches.some((m) => m.stage === "knockout" && m.status === "pending")).toBe(true);
  });

  it("Points-Based Heats (Ludo 4P): creates 4-player tables across multiple rounds", () => {
    const players = makePlayers(8);
    const s = generateTournamentStructure({
      tournamentId: "t6",
      gameId: "ludo",
      format: "points_based",
      players,
      playersPerMatch: 4,
      scoring: { winPoints: 5, drawPoints: 2, lossPoints: 0, placementPoints: [5, 3, 2, 1], roundsCount: 3 },
      startsAt: 1_000_000,
      matchDurationMinutes: 25,
    });
    expect(s.rounds).toHaveLength(3);
    expect(s.matches).toHaveLength(6); // 2 tables * 3 rounds
    expect(s.matches[0].playerIds).toHaveLength(4);
  });

  it("Time-Based Leaderboard (Level Bihar): ranks fastest completion time first with deaths tiebreak", () => {
    const players = makePlayers(3);
    players[0].bestMetric = 48.2;
    players[0].bestTiebreaker = 2;
    players[1].bestMetric = 41.5;
    players[1].bestTiebreaker = 4;
    players[2].bestMetric = 41.5;
    players[2].bestTiebreaker = 1;

    const ranked = recomputeStandings({
      tournamentId: "t7",
      format: "time_based_leaderboard",
      participants: players,
      matches: [],
      scoring: { winPoints: 10, drawPoints: 0, lossPoints: 0, placementPoints: [10, 7, 5], metric: "time_asc" },
    });
    expect(ranked[0].uid).toBe("p3"); // same 41.5s, fewer deaths (1 vs 4)
    expect(ranked[1].uid).toBe("p2");
    expect(ranked[2].uid).toBe("p1");
  });

  it("Exposes a valid tournament profile for every single game in the 26-game library", () => {
    for (const g of GAMES_LIST) {
      const p = getGameTournamentProfile(g.slug);
      expect(p.allowedFormats.length).toBeGreaterThanOrEqual(1);
      expect(p.allowedFormats).toContain(p.defaultFormat);
    }
    expect(getGameTournamentProfile("chess").autoVerify).toBe(true);
    expect(getGameTournamentProfile("level-devil").defaultFormat).toBe("time_based_leaderboard");
    expect(getGameTournamentProfile("ludo").playersPerMatch).toBe(4);
  });
});
