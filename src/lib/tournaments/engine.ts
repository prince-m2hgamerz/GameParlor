import crypto from "node:crypto";
import type { GameSlug } from "@/games/types";
import type {
  TournamentFormat,
  TournamentMatchRecord,
  TournamentParticipantRecord,
  TournamentRoundRecord,
  TournamentScoringConfig,
  TournamentStandingRecord,
} from "./types";

function makeId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(5).toString("hex")}`;
}

export interface GeneratedTournamentStructure {
  rounds: TournamentRoundRecord[];
  matches: TournamentMatchRecord[];
  standings: TournamentStandingRecord[];
  totalRounds: number;
}

function nextPowerOf2(n: number): number {
  let p = 1;
  while (p < n) p *= 2;
  return p;
}

function namesMap(players: TournamentParticipantRecord[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const p of players) out[p.uid] = p.displayName;
  return out;
}

function baseStandings(
  tournamentId: string,
  players: TournamentParticipantRecord[],
  now: number,
  groupByUid?: Record<string, string>
): TournamentStandingRecord[] {
  return players.map((p, idx) => ({
    id: `${tournamentId}_${p.uid}`,
    tournamentId,
    uid: p.uid,
    displayName: p.displayName,
    groupId: groupByUid?.[p.uid] ?? p.groupId ?? null,
    rank: idx + 1,
    played: 0,
    wins: 0,
    losses: 0,
    draws: 0,
    points: 0,
    scoreFor: 0,
    scoreAgainst: 0,
    tiebreaker: 0,
    bestMetric: p.bestMetric ?? null,
    eliminated: false,
    updatedAt: now,
  }));
}

function buildSeededOrder(size: number): number[] {
  // Standard bracket seeding order (e.g., 8 -> [1,8,4,5,2,7,3,6])
  let seeds = [1, 2];
  while (seeds.length < size) {
    const nextSize = seeds.length * 2 + 1;
    const expanded: number[] = [];
    for (const s of seeds) {
      expanded.push(s, nextSize - s);
    }
    seeds = expanded;
  }
  return seeds;
}

/** Generate Single Elimination bracket with automatic BYEs and next-match pointers. */
function generateSingleElimination(
  tournamentId: string,
  gameId: GameSlug,
  players: TournamentParticipantRecord[],
  scoring: TournamentScoringConfig,
  startsAt: number,
  matchDurationMs: number,
  stage: "winners" | "knockout" = "winners",
  roundOffset = 0,
  prefix = "se"
): { rounds: TournamentRoundRecord[]; matches: TournamentMatchRecord[]; totalRounds: number } {
  const now = Date.now();
  const sorted = [...players].sort((a, b) => a.seed - b.seed);
  const bracketSize = Math.max(2, nextPowerOf2(sorted.length));
  const numRounds = Math.log2(bracketSize);
  const seedOrder = buildSeededOrder(bracketSize);

  const rounds: TournamentRoundRecord[] = [];
  const matches: TournamentMatchRecord[] = [];
  const roundMatches: TournamentMatchRecord[][] = [];

  for (let r = 0; r < numRounds; r++) {
    const matchCount = bracketSize / Math.pow(2, r + 1);
    const roundNumber = roundOffset + r + 1;
    const remaining = numRounds - r;
    const label =
      remaining === 1
        ? stage === "knockout"
          ? "Knockout Final"
          : "Final"
        : remaining === 2
          ? "Semifinals"
          : remaining === 3
            ? "Quarterfinals"
            : `Round ${r + 1}`;
    const rStart = startsAt + r * matchDurationMs;
    const list: TournamentMatchRecord[] = [];

    for (let m = 0; m < matchCount; m++) {
      const mId = makeId(`${prefix}_r${roundNumber}_m${m + 1}`);
      list.push({
        id: mId,
        tournamentId,
        gameId,
        roundNumber,
        matchOrder: m + 1,
        stage,
        groupId: null,
        label: `${label} #${m + 1}`,
        playerIds: [],
        playerNames: {},
        checkedInUids: [],
        status: "pending",
        scheduledAt: rStart,
        deadlineAt: rStart + matchDurationMs,
        winnerIds: [],
        isDraw: false,
        scores: {},
        verificationSource: "none",
        updatedAt: now,
        createdAt: now,
      });
    }

    roundMatches.push(list);
    rounds.push({
      id: `${tournamentId}_${stage}_${roundNumber}`,
      tournamentId,
      roundNumber,
      stage,
      label,
      status: r === 0 ? "live" : "upcoming",
      matchIds: list.map((x) => x.id),
      startsAt: rStart,
      deadlineAt: rStart + matchDurationMs,
    });
  }

  // Link next match pointers
  for (let r = 0; r < numRounds - 1; r++) {
    for (let m = 0; m < roundMatches[r].length; m++) {
      const cur = roundMatches[r][m];
      const next = roundMatches[r + 1][Math.floor(m / 2)];
      cur.nextMatchId = next.id;
      cur.nextSlot = m % 2;
    }
  }

  // Optional 3rd-place match when >= 4 players
  if (scoring.thirdPlaceMatch && numRounds >= 2) {
    const sfMatches = roundMatches[numRounds - 2];
    const thirdId = makeId(`${prefix}_3rd`);
    const finalStart = startsAt + (numRounds - 1) * matchDurationMs;
    const thirdMatch: TournamentMatchRecord = {
      id: thirdId,
      tournamentId,
      gameId,
      roundNumber: roundOffset + numRounds,
      matchOrder: 2,
      stage,
      label: "3rd Place Playoff",
      playerIds: [],
      playerNames: {},
      checkedInUids: [],
      status: "pending",
      scheduledAt: finalStart,
      deadlineAt: finalStart + matchDurationMs,
      winnerIds: [],
      isDraw: false,
      scores: {},
      verificationSource: "none",
      updatedAt: now,
      createdAt: now,
    };
    sfMatches[0].loserNextMatchId = thirdId;
    sfMatches[0].loserNextSlot = 0;
    sfMatches[1].loserNextMatchId = thirdId;
    sfMatches[1].loserNextSlot = 1;
    roundMatches[numRounds - 1].push(thirdMatch);
    rounds[numRounds - 1].matchIds.push(thirdId);
  }

  // Seed Round 1 and resolve automatic BYEs
  const r1 = roundMatches[0];
  for (let m = 0; m < r1.length; m++) {
    const p1Seed = seedOrder[m * 2];
    const p2Seed = seedOrder[m * 2 + 1];
    const p1 = sorted[p1Seed - 1] ?? null;
    const p2 = sorted[p2Seed - 1] ?? null;
    const cur = r1[m];
    const participants = [p1, p2].filter((x): x is TournamentParticipantRecord => x !== null);
    cur.playerIds = participants.map((x) => x.uid);
    cur.playerNames = namesMap(participants);

    if (participants.length === 2) {
      cur.status = "scheduled";
    } else if (participants.length === 1) {
      cur.status = "bye";
      cur.winnerIds = [participants[0].uid];
      cur.verificationSource = "bye";
      cur.verifiedAt = now;
      cur.endReason = "BYE advance";
    }
  }

  // Flatten all matches
  for (const group of roundMatches) matches.push(...group);

  // Propagate BYEs into Round 2
  const byId = new Map(matches.map((m) => [m.id, m]));
  for (const m of r1) {
    if (m.status === "bye" && m.winnerIds[0] && m.nextMatchId) {
      const target = byId.get(m.nextMatchId);
      if (target) {
        const wUid = m.winnerIds[0];
        if (!target.playerIds.includes(wUid)) {
          target.playerIds.push(wUid);
          target.playerNames[wUid] = m.playerNames[wUid] || wUid;
        }
        if (target.playerIds.length === 2 && target.status === "pending") {
          target.status = "scheduled";
        }
      }
    }
  }

  return { rounds, matches, totalRounds: numRounds };
}

/** Generate Double Elimination: Winners bracket + Losers bracket + Grand Finals. */
function generateDoubleElimination(
  tournamentId: string,
  gameId: GameSlug,
  players: TournamentParticipantRecord[],
  startsAt: number,
  matchDurationMs: number
): { rounds: TournamentRoundRecord[]; matches: TournamentMatchRecord[]; totalRounds: number } {
  const now = Date.now();
  const wb = generateSingleElimination(
    tournamentId,
    gameId,
    players,
    { winPoints: 1, drawPoints: 0, lossPoints: 0, placementPoints: [1, 0], thirdPlaceMatch: false },
    startsAt,
    matchDurationMs,
    "winners",
    0,
    "wb"
  );
  const wbRounds = wb.totalRounds;
  const losersMatches: TournamentMatchRecord[] = [];
  const losersRounds: TournamentRoundRecord[] = [];

  // Losers bracket has max(1, wbRounds - 1) compact rounds pairing dropped WB losers
  const lbRoundCount = Math.max(1, (wbRounds - 1) * 2);
  let wbFinal = wb.matches.find((m) => m.roundNumber === wbRounds && m.stage === "winners")!;

  const prevLbRound: TournamentMatchRecord[][] = [];
  for (let lr = 0; lr < lbRoundCount; lr++) {
    const rNum = lr + 1;
    const wCount = wb.matches.filter((m) => m.stage === "winners" && m.roundNumber === Math.ceil(rNum / 2)).length;
    const mCount = Math.max(1, Math.ceil(wCount / (rNum % 2 === 1 ? 2 : 1)));
    const rStart = startsAt + (rNum) * matchDurationMs;
    const curList: TournamentMatchRecord[] = [];

    for (let i = 0; i < mCount; i++) {
      const m: TournamentMatchRecord = {
        id: makeId(`lb_r${rNum}_m${i + 1}`),
        tournamentId,
        gameId,
        roundNumber: rNum,
        matchOrder: i + 1,
        stage: "losers",
        label: `Losers R${rNum} #${i + 1}`,
        playerIds: [],
        playerNames: {},
        checkedInUids: [],
        status: "pending",
        scheduledAt: rStart,
        deadlineAt: rStart + matchDurationMs,
        winnerIds: [],
        isDraw: false,
        scores: {},
        verificationSource: "none",
        updatedAt: now,
        createdAt: now,
      };
      curList.push(m);
      losersMatches.push(m);
    }
    prevLbRound.push(curList);
    losersRounds.push({
      id: `${tournamentId}_losers_${rNum}`,
      tournamentId,
      roundNumber: rNum,
      stage: "losers",
      label: `Losers R${rNum}`,
      status: "upcoming",
      matchIds: curList.map((x) => x.id),
      startsAt: rStart,
      deadlineAt: rStart + matchDurationMs,
    });
  }

  // Link losers bracket progression
  for (let lr = 0; lr < prevLbRound.length - 1; lr++) {
    for (let i = 0; i < prevLbRound[lr].length; i++) {
      const next = prevLbRound[lr + 1][Math.floor(i / 2)] || prevLbRound[lr + 1][0];
      prevLbRound[lr][i].nextMatchId = next.id;
      prevLbRound[lr][i].nextSlot = i % 2;
    }
  }

  // Wire WB losers dropping into LB matches
  const wbR1 = wb.matches.filter((m) => m.stage === "winners" && m.roundNumber === 1);
  wbR1.forEach((m, i) => {
    const target = prevLbRound[0][Math.floor(i / 2)] || prevLbRound[0][0];
    if (target) {
      m.loserNextMatchId = target.id;
      m.loserNextSlot = i % 2;
    }
  });
  for (let wr = 2; wr <= wbRounds; wr++) {
    const wrMatches = wb.matches.filter((m) => m.stage === "winners" && m.roundNumber === wr);
    const lbTargetIdx = Math.min(prevLbRound.length - 1, (wr - 1) * 2 - 1);
    const lbTargets = prevLbRound[lbTargetIdx];
    wrMatches.forEach((m, i) => {
      const target = lbTargets[i] || lbTargets[0];
      if (target) {
        m.loserNextMatchId = target.id;
        m.loserNextSlot = 1;
      }
    });
  }

  // Grand Finals linking WB Champion & LB Champion
  const gfStart = startsAt + (wbRounds + 1) * matchDurationMs;
  const gf: TournamentMatchRecord = {
    id: makeId("gf_final"),
    tournamentId,
    gameId,
    roundNumber: wbRounds + 1,
    matchOrder: 1,
    stage: "grand_finals",
    label: "Grand Final",
    playerIds: [],
    playerNames: {},
    checkedInUids: [],
    status: "pending",
    scheduledAt: gfStart,
    deadlineAt: gfStart + matchDurationMs,
    winnerIds: [],
    isDraw: false,
    scores: {},
    verificationSource: "none",
    updatedAt: now,
    createdAt: now,
  };
  wbFinal.nextMatchId = gf.id;
  wbFinal.nextSlot = 0;
  const lbFinal = prevLbRound[prevLbRound.length - 1][0];
  if (lbFinal) {
    lbFinal.nextMatchId = gf.id;
    lbFinal.nextSlot = 1;
  }

  const gfRound: TournamentRoundRecord = {
    id: `${tournamentId}_grand_finals_${wbRounds + 1}`,
    tournamentId,
    roundNumber: wbRounds + 1,
    stage: "grand_finals",
    label: "Grand Final",
    status: "upcoming",
    matchIds: [gf.id],
    startsAt: gfStart,
    deadlineAt: gfStart + matchDurationMs,
  };

  return {
    rounds: [...wb.rounds, ...losersRounds, gfRound],
    matches: [...wb.matches, ...losersMatches, gf],
    totalRounds: wbRounds + 1,
  };
}

/** Circle-method Round Robin schedule. */
function generateRoundRobin(
  tournamentId: string,
  gameId: GameSlug,
  players: TournamentParticipantRecord[],
  startsAt: number,
  matchDurationMs: number,
  stage: "round_robin" | "group" = "round_robin",
  groupId: string | null = null
): { rounds: TournamentRoundRecord[]; matches: TournamentMatchRecord[]; totalRounds: number } {
  const now = Date.now();
  const list: Array<TournamentParticipantRecord | null> = [...players];
  if (list.length % 2 === 1) list.push(null); // BYE sentinel
  const n = list.length;
  const totalRounds = Math.max(1, n - 1);
  const rounds: TournamentRoundRecord[] = [];
  const matches: TournamentMatchRecord[] = [];

  for (let r = 0; r < totalRounds; r++) {
    const rStart = startsAt + r * matchDurationMs;
    const roundMatchIds: string[] = [];
    for (let i = 0; i < n / 2; i++) {
      const a = list[i];
      const b = list[n - 1 - i];
      if (!a || !b) continue;
      const mId = makeId(groupId ? `grp_${groupId}_r${r + 1}_m${i + 1}` : `rr_r${r + 1}_m${i + 1}`);
      matches.push({
        id: mId,
        tournamentId,
        gameId,
        roundNumber: r + 1,
        matchOrder: i + 1,
        stage,
        groupId,
        label: groupId ? `Group ${groupId} · R${r + 1}` : `Round ${r + 1} · Match ${i + 1}`,
        playerIds: [a.uid, b.uid],
        playerNames: namesMap([a, b]),
        checkedInUids: [],
        status: "scheduled",
        scheduledAt: rStart,
        deadlineAt: rStart + matchDurationMs,
        winnerIds: [],
        isDraw: false,
        scores: {},
        verificationSource: "none",
        updatedAt: now,
        createdAt: now,
      });
      roundMatchIds.push(mId);
    }

    rounds.push({
      id: `${tournamentId}_${stage}_${groupId || "all"}_${r + 1}`,
      tournamentId,
      roundNumber: r + 1,
      stage,
      groupId,
      label: groupId ? `Group ${groupId} · R${r + 1}` : `Round ${r + 1}`,
      status: r === 0 ? "live" : "upcoming",
      matchIds: roundMatchIds,
      startsAt: rStart,
      deadlineAt: rStart + matchDurationMs,
    });

    // Rotate all except index 0
    const fixed = list[0];
    const rest = list.slice(1);
    rest.unshift(rest.pop()!);
    list.splice(0, list.length, fixed, ...rest);
  }

  return { rounds, matches, totalRounds };
}

/** Generate Swiss Round pairings avoiding repeat opponents where possible. */
export function generateSwissRound(
  tournamentId: string,
  gameId: GameSlug,
  roundNumber: number,
  standings: TournamentStandingRecord[],
  previousMatches: TournamentMatchRecord[],
  startsAt: number,
  matchDurationMs: number
): { round: TournamentRoundRecord; matches: TournamentMatchRecord[] } {
  const now = Date.now();
  const playedPairs = new Set<string>();
  for (const m of previousMatches) {
    if (m.playerIds.length === 2) {
      const pair = [...m.playerIds].sort().join("::");
      playedPairs.add(pair);
    }
  }

  const ordered = [...standings].sort(
    (a, b) => b.points - a.points || b.tiebreaker - a.tiebreaker || a.rank - b.rank
  );
  const used = new Set<string>();
  const matches: TournamentMatchRecord[] = [];
  let order = 1;

  for (let i = 0; i < ordered.length; i++) {
    const p1 = ordered[i];
    if (used.has(p1.uid)) continue;
    used.add(p1.uid);

    // Find closest-score unpaired opponent without rematch
    let opponent = ordered.find(
      (cand) => !used.has(cand.uid) && !playedPairs.has([p1.uid, cand.uid].sort().join("::"))
    );
    if (!opponent) {
      opponent = ordered.find((cand) => !used.has(cand.uid));
    }

    const mId = makeId(`sw_r${roundNumber}_m${order}`);
    if (opponent) {
      used.add(opponent.uid);
      matches.push({
        id: mId,
        tournamentId,
        gameId,
        roundNumber,
        matchOrder: order,
        stage: "swiss",
        label: `Swiss R${roundNumber} · Board ${order}`,
        playerIds: [p1.uid, opponent.uid],
        playerNames: { [p1.uid]: p1.displayName, [opponent.uid]: opponent.displayName },
        checkedInUids: [],
        status: "scheduled",
        scheduledAt: startsAt,
        deadlineAt: startsAt + matchDurationMs,
        winnerIds: [],
        isDraw: false,
        scores: {},
        verificationSource: "none",
        updatedAt: now,
        createdAt: now,
      });
    } else {
      matches.push({
        id: mId,
        tournamentId,
        gameId,
        roundNumber,
        matchOrder: order,
        stage: "swiss",
        label: `Swiss R${roundNumber} · BYE`,
        playerIds: [p1.uid],
        playerNames: { [p1.uid]: p1.displayName },
        checkedInUids: [],
        status: "bye",
        scheduledAt: startsAt,
        deadlineAt: startsAt + matchDurationMs,
        winnerIds: [p1.uid],
        isDraw: false,
        scores: { [p1.uid]: 1 },
        verificationSource: "bye",
        verifiedAt: now,
        endReason: "Odd-player Swiss BYE",
        updatedAt: now,
        createdAt: now,
      });
    }
    order++;
  }

  return {
    round: {
      id: `${tournamentId}_swiss_${roundNumber}`,
      tournamentId,
      roundNumber,
      stage: "swiss",
      label: `Swiss Round ${roundNumber}`,
      status: "live",
      matchIds: matches.map((m) => m.id),
      startsAt,
      deadlineAt: startsAt + matchDurationMs,
    },
    matches,
  };
}

/** Generate Group Stage + Knockout structure (groups finish first, then top N advance). */
function generateGroupStageKnockout(
  tournamentId: string,
  gameId: GameSlug,
  players: TournamentParticipantRecord[],
  scoring: TournamentScoringConfig,
  startsAt: number,
  matchDurationMs: number
): { rounds: TournamentRoundRecord[]; matches: TournamentMatchRecord[]; totalRounds: number; groupByUid: Record<string, string> } {
  const groupSize = Math.max(3, Math.min(6, scoring.groupSize || 4));
  const numGroups = Math.max(2, Math.ceil(players.length / groupSize));
  const labels = "ABCDEFGH";
  const buckets: TournamentParticipantRecord[][] = Array.from({ length: numGroups }, () => []);
  const groupByUid: Record<string, string> = {};

  // Snake seeding across groups for fairness
  const sorted = [...players].sort((a, b) => a.seed - b.seed);
  sorted.forEach((p, idx) => {
    const wave = Math.floor(idx / numGroups);
    const pos = idx % numGroups;
    const gIdx = wave % 2 === 0 ? pos : numGroups - 1 - pos;
    const gLabel = labels[gIdx] || String(gIdx + 1);
    buckets[gIdx].push({ ...p, groupId: gLabel });
    groupByUid[p.uid] = gLabel;
  });

  const rounds: TournamentRoundRecord[] = [];
  const matches: TournamentMatchRecord[] = [];
  let maxGroupRounds = 0;

  buckets.forEach((bucket, gIdx) => {
    if (bucket.length < 2) return;
    const gLabel = labels[gIdx] || String(gIdx + 1);
    const rr = generateRoundRobin(tournamentId, gameId, bucket, startsAt, matchDurationMs, "group", gLabel);
    rounds.push(...rr.rounds);
    matches.push(...rr.matches);
    maxGroupRounds = Math.max(maxGroupRounds, rr.totalRounds);
  });

  // Pre-build empty knockout bracket placeholders (populated once groups complete)
  const advancePerGroup = Math.max(1, scoring.advancePerGroup || 2);
  const qualifierCount = Math.max(2, numGroups * advancePerGroup);
  const fakeSeeds: TournamentParticipantRecord[] = Array.from({ length: qualifierCount }, (_, idx) => ({
    id: `tbd_${idx}`,
    tournamentId,
    uid: `TBD_${idx + 1}`,
    displayName: `TBD #${idx + 1}`,
    status: "approved",
    seed: idx + 1,
    checkedIn: false,
    lossesCount: 0,
    joinedAt: 0,
    updatedAt: 0,
  }));
  const ko = generateSingleElimination(
    tournamentId,
    gameId,
    fakeSeeds,
    scoring,
    startsAt + maxGroupRounds * matchDurationMs,
    matchDurationMs,
    "knockout",
    maxGroupRounds,
    "ko"
  );
  // Clear placeholder UIDs so matches show as pending until group qualifiers are promoted
  for (const m of ko.matches) {
    m.playerIds = [];
    m.playerNames = {};
    m.status = "pending";
    m.winnerIds = [];
    m.verificationSource = "none";
    m.verifiedAt = null;
    m.endReason = null;
  }

  return {
    rounds: [...rounds, ...ko.rounds],
    matches: [...matches, ...ko.matches],
    totalRounds: maxGroupRounds + ko.totalRounds,
    groupByUid,
  };
}

/** Generate multiplayer heats (e.g., 4-player Ludo or Snakes & Ladders points tournaments). */
function generatePointsHeats(
  tournamentId: string,
  gameId: GameSlug,
  players: TournamentParticipantRecord[],
  playersPerMatch: number,
  scoring: TournamentScoringConfig,
  startsAt: number,
  matchDurationMs: number
): { rounds: TournamentRoundRecord[]; matches: TournamentMatchRecord[]; totalRounds: number } {
  const now = Date.now();
  const numRounds = Math.max(1, Math.min(6, scoring.roundsCount || 3));
  const tableSize = Math.max(2, Math.min(4, playersPerMatch));
  const rounds: TournamentRoundRecord[] = [];
  const matches: TournamentMatchRecord[] = [];

  for (let r = 0; r < numRounds; r++) {
    // Rotate seating across rounds so players face varied opponents
    const rotated = [...players.slice((r * 2) % players.length), ...players.slice(0, (r * 2) % players.length)];
    const rStart = startsAt + r * matchDurationMs;
    const matchIds: string[] = [];

    for (let i = 0; i < rotated.length; i += tableSize) {
      const slice = rotated.slice(i, i + tableSize);
      if (slice.length === 0) continue;
      const mId = makeId(`heat_r${r + 1}_t${Math.floor(i / tableSize) + 1}`);
      matches.push({
        id: mId,
        tournamentId,
        gameId,
        roundNumber: r + 1,
        matchOrder: Math.floor(i / tableSize) + 1,
        stage: "heat",
        label: `Heat R${r + 1} · Table ${Math.floor(i / tableSize) + 1}`,
        playerIds: slice.map((p) => p.uid),
        playerNames: namesMap(slice),
        checkedInUids: [],
        status: slice.length >= 2 ? "scheduled" : "bye",
        scheduledAt: rStart,
        deadlineAt: rStart + matchDurationMs,
        winnerIds: slice.length === 1 ? [slice[0].uid] : [],
        isDraw: false,
        scores: {},
        verificationSource: slice.length === 1 ? "bye" : "none",
        updatedAt: now,
        createdAt: now,
      });
      matchIds.push(mId);
    }

    rounds.push({
      id: `${tournamentId}_heat_${r + 1}`,
      tournamentId,
      roundNumber: r + 1,
      stage: "heat",
      label: `Heat Round ${r + 1}`,
      status: r === 0 ? "live" : "upcoming",
      matchIds,
      startsAt: rStart,
      deadlineAt: rStart + matchDurationMs,
    });
  }

  return { rounds, matches, totalRounds: numRounds };
}

/** Main entry point: builds rounds, matches, and initial standings for any format. */
export function generateTournamentStructure(params: {
  tournamentId: string;
  gameId: GameSlug;
  format: TournamentFormat;
  players: TournamentParticipantRecord[];
  playersPerMatch: number;
  scoring: TournamentScoringConfig;
  startsAt: number;
  matchDurationMinutes: number;
}): GeneratedTournamentStructure {
  const { tournamentId, gameId, format, players, playersPerMatch, scoring, startsAt, matchDurationMinutes } = params;
  const now = Date.now();
  const matchDurationMs = Math.max(10, matchDurationMinutes) * 60_000;

  if (format === "single_elimination") {
    const se = generateSingleElimination(tournamentId, gameId, players, scoring, startsAt, matchDurationMs);
    return { ...se, standings: baseStandings(tournamentId, players, now) };
  }

  if (format === "double_elimination") {
    const de = generateDoubleElimination(tournamentId, gameId, players, startsAt, matchDurationMs);
    return { ...de, standings: baseStandings(tournamentId, players, now) };
  }

  if (format === "round_robin") {
    const rr = generateRoundRobin(tournamentId, gameId, players, startsAt, matchDurationMs);
    return { ...rr, standings: baseStandings(tournamentId, players, now) };
  }

  if (format === "swiss") {
    const totalRounds = Math.max(1, Math.min(scoring.roundsCount || Math.ceil(Math.log2(Math.max(2, players.length))), players.length - 1));
    const standings = baseStandings(tournamentId, players, now);
    const { round, matches } = generateSwissRound(tournamentId, gameId, 1, standings, [], startsAt, matchDurationMs);
    return { rounds: [round], matches, standings, totalRounds };
  }

  if (format === "group_stage_knockout") {
    const gsk = generateGroupStageKnockout(tournamentId, gameId, players, scoring, startsAt, matchDurationMs);
    return {
      rounds: gsk.rounds,
      matches: gsk.matches,
      standings: baseStandings(tournamentId, players, now, gsk.groupByUid),
      totalRounds: gsk.totalRounds,
    };
  }

  if (format === "points_based") {
    const heats = generatePointsHeats(tournamentId, gameId, players, playersPerMatch, scoring, startsAt, matchDurationMs);
    return { ...heats, standings: baseStandings(tournamentId, players, now) };
  }

  // time_based_leaderboard: single open submission round, rankings update dynamically as runs are posted
  const lbRound: TournamentRoundRecord = {
    id: `${tournamentId}_leaderboard_1`,
    tournamentId,
    roundNumber: 1,
    stage: "leaderboard",
    label: "Open Leaderboard Window",
    status: "live",
    matchIds: [],
    startsAt,
    deadlineAt: startsAt + matchDurationMs,
  };
  return {
    rounds: [lbRound],
    matches: [],
    standings: baseStandings(tournamentId, players, now),
    totalRounds: 1,
  };
}

/** Recompute standings deterministically from all verified matches (or timed participant submissions). */
export function recomputeStandings(params: {
  tournamentId: string;
  format: TournamentFormat;
  participants: TournamentParticipantRecord[];
  matches: TournamentMatchRecord[];
  scoring: TournamentScoringConfig;
  existingStandings?: TournamentStandingRecord[];
}): TournamentStandingRecord[] {
  const { tournamentId, format, participants, matches, scoring, existingStandings } = params;
  const now = Date.now();
  const groupLookup = new Map<string, string | null>();
  for (const s of existingStandings || []) groupLookup.set(s.uid, s.groupId ?? null);

  const map = new Map<string, TournamentStandingRecord>();
  for (const p of participants) {
    if (p.status === "rejected" || p.status === "withdrawn") continue;
    map.set(p.uid, {
      id: `${tournamentId}_${p.uid}`,
      tournamentId,
      uid: p.uid,
      displayName: p.displayName,
      groupId: groupLookup.get(p.uid) ?? p.groupId ?? null,
      rank: 0,
      played: 0,
      wins: 0,
      losses: 0,
      draws: 0,
      points: 0,
      scoreFor: 0,
      scoreAgainst: 0,
      tiebreaker: 0,
      bestMetric: p.bestMetric ?? null,
      eliminated: p.status === "eliminated" || p.status === "disqualified",
      updatedAt: now,
    });
  }

  // Track opponent UIDs for Swiss Buchholz tiebreaker
  const opponentsByUid = new Map<string, string[]>();

  for (const m of matches) {
    if (m.status !== "completed" && m.status !== "bye" && m.status !== "forfeit") continue;

    if (m.playerIds.length === 1 && m.status === "bye") {
      const s = map.get(m.playerIds[0]);
      if (s) {
        s.wins += 1;
        s.points += scoring.winPoints;
      }
      continue;
    }

    if (format === "points_based" && m.playerIds.length > 2) {
      // Rank multiplayer heat players by match scores descending (or winnerIds first)
      const ranked = [...m.playerIds].sort((a, b) => {
        const aw = m.winnerIds.includes(a) ? 1 : 0;
        const bw = m.winnerIds.includes(b) ? 1 : 0;
        if (aw !== bw) return bw - aw;
        return (m.scores[b] ?? 0) - (m.scores[a] ?? 0);
      });
      ranked.forEach((uid, pos) => {
        const s = map.get(uid);
        if (!s) return;
        s.played += 1;
        if (pos === 0) s.wins += 1;
        else s.losses += 1;
        const pts = scoring.placementPoints[pos] ?? 0;
        s.points += pts;
        s.scoreFor += m.scores[uid] ?? pts;
      });
      continue;
    }

    for (const uid of m.playerIds) {
      const s = map.get(uid);
      if (!s) continue;
      s.played += 1;
      const myScore = m.scores[uid] ?? (m.winnerIds.includes(uid) ? 1 : 0);
      const otherIds = m.playerIds.filter((x) => x !== uid);
      const oppScore = otherIds.reduce((sum, oid) => sum + (m.scores[oid] ?? (m.winnerIds.includes(oid) ? 1 : 0)), 0);
      s.scoreFor += myScore;
      s.scoreAgainst += oppScore;

      const opps = opponentsByUid.get(uid) || [];
      opps.push(...otherIds);
      opponentsByUid.set(uid, opps);

      if (m.isDraw) {
        s.draws += 1;
        s.points += scoring.drawPoints;
      } else if (m.winnerIds.includes(uid)) {
        s.wins += 1;
        s.points += scoring.winPoints;
      } else {
        s.losses += 1;
        s.points += scoring.lossPoints;
      }
    }
  }

  // Buchholz / differential tiebreaker
  for (const s of map.values()) {
    if (format === "swiss") {
      const opps = opponentsByUid.get(s.uid) || [];
      s.tiebreaker = opps.reduce((sum, oid) => sum + (map.get(oid)?.points ?? 0), 0);
    } else if (format === "time_based_leaderboard") {
      s.points = s.bestMetric ?? 0;
      const p = participants.find((x) => x.uid === s.uid);
      s.tiebreaker = p?.bestTiebreaker ?? 0;
    } else {
      s.tiebreaker = s.scoreFor - s.scoreAgainst;
    }
  }

  const list = Array.from(map.values());
  if (format === "time_based_leaderboard") {
    const isAsc = (scoring.metric || "time_asc") === "time_asc";
    list.sort((a, b) => {
      const aHas = a.bestMetric !== null && a.bestMetric !== undefined;
      const bHas = b.bestMetric !== null && b.bestMetric !== undefined;
      if (aHas && !bHas) return -1;
      if (!aHas && bHas) return 1;
      if (!aHas && !bHas) return a.displayName.localeCompare(b.displayName);
      if (a.bestMetric !== b.bestMetric) {
        return isAsc ? (a.bestMetric! - b.bestMetric!) : (b.bestMetric! - a.bestMetric!);
      }
      return a.tiebreaker - b.tiebreaker;
    });
  } else {
    list.sort(
      (a, b) =>
        b.points - a.points ||
        b.tiebreaker - a.tiebreaker ||
        b.wins - a.wins ||
        b.scoreFor - a.scoreFor ||
        a.displayName.localeCompare(b.displayName)
    );
  }

  list.forEach((row, idx) => {
    row.rank = idx + 1;
  });
  return list;
}
