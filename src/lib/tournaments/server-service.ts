import crypto from "node:crypto";
import { getFirebaseAdmin } from "../firebase/admin";
import { COLLECTIONS } from "../firebase/collections";
import { generateSwissRound, generateTournamentStructure, recomputeStandings } from "./engine";
import { getGameTournamentProfile } from "./game-profiles";
import type {
  HostProfileRecord,
  NotificationItem,
  TournamentAuditLogRecord,
  TournamentMatchRecord,
  TournamentParticipantRecord,
  TournamentRecord,
  TournamentRoundRecord,
  TournamentStandingRecord,
  VerificationSource,
} from "./types";

const SOCKET_INTERNAL_URL = (
  process.env.SOCKET_INTERNAL_URL ||
  process.env.NEXT_PUBLIC_SOCKET_URL ||
  `http://127.0.0.1:${process.env.SOCKET_PORT || 3001}`
)
  .replace(/^wss:\/\//, "https://")
  .replace(/^ws:\/\//, "http://")
  .replace(/\/$/, "");
const INTERNAL_SOCKET_SECRET = process.env.INTERNAL_SOCKET_SECRET || "";

export function generateInviteCode(len = 7): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.randomBytes(len);
  let out = "";
  for (let i = 0; i < len; i++) out += chars[bytes[i] % chars.length];
  return out;
}

/** Notify the realtime server (Cloudflare DO or Socket.IO) to broadcast live updates. */
export async function emitTournamentChanged(tournamentId: string, event = "updated"): Promise<void> {
  const targets = tournamentId === "global" ? ["global"] : [tournamentId, "global"];
  await Promise.all(
    targets.map(async (id) => {
      try {
        await fetch(`${SOCKET_INTERNAL_URL}/internal/tournament-event`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(INTERNAL_SOCKET_SECRET ? { "x-internal-secret": INTERNAL_SOCKET_SECRET } : {}),
          },
          body: JSON.stringify({ tournamentId: id, event, timestamp: Date.now() }),
          signal: AbortSignal.timeout(1800),
        });
      } catch {
        // Non-fatal: visibility/focus + polling fallback guarantees consistency.
      }
    })
  );
}

export async function bumpTournamentRevision(tournamentId: string): Promise<void> {
  const admin = getFirebaseAdmin();
  if (!admin) return;
  const ref = admin.db.collection(COLLECTIONS.tournaments).doc(tournamentId);
  await admin.db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) return;
    tx.update(ref, { revision: ((snap.data()?.revision as number) || 0) + 1, updatedAt: Date.now() });
  });
  void emitTournamentChanged(tournamentId);
}

export async function appendAuditLog(params: {
  tournamentId: string;
  actorUid: string;
  actorName: string;
  action: string;
  summary: string;
  targetId?: string | null;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  const admin = getFirebaseAdmin();
  if (!admin) return;
  const id = `aud_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;
  const doc: TournamentAuditLogRecord = {
    id,
    tournamentId: params.tournamentId,
    actorUid: params.actorUid,
    actorName: params.actorName,
    action: params.action,
    summary: params.summary,
    targetId: params.targetId ?? null,
    metadata: params.metadata || {},
    createdAt: Date.now(),
  };
  await admin.db.collection(COLLECTIONS.tournamentAuditLogs).doc(id).set(doc);
}

export async function sendNotification(
  uid: string,
  item: Omit<NotificationItem, "id" | "read" | "createdAt">
): Promise<void> {
  const admin = getFirebaseAdmin();
  if (!admin || !uid || uid.startsWith("guest_")) return;
  try {
    const id = `ntf_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;
    await admin.db
      .collection(COLLECTIONS.notifications)
      .doc(uid)
      .collection("items")
      .doc(id)
      .set({
        id,
        ...item,
        read: false,
        createdAt: Date.now(),
      });
  } catch {
    // Non-blocking
  }
}

export async function notifyMany(
  uids: string[],
  item: Omit<NotificationItem, "id" | "read" | "createdAt">
): Promise<void> {
  const unique = Array.from(new Set(uids.filter(Boolean)));
  await Promise.all(unique.map((u) => sendNotification(u, item)));
}

export async function upsertHostProfileDelta(
  hostUid: string,
  displayName: string,
  delta: Partial<{
    tournamentsHosted: number;
    tournamentsCompleted: number;
    tournamentsCancelled: number;
    disputesResolved: number;
    abuseReportsCount: number;
    feedbackCount: number;
    ratingSum: number;
  }>
): Promise<void> {
  const admin = getFirebaseAdmin();
  if (!admin) return;
  const ref = admin.db.collection(COLLECTIONS.hostProfiles).doc(hostUid);
  await admin.db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const cur: HostProfileRecord = snap.exists
      ? (snap.data() as HostProfileRecord)
      : {
          uid: hostUid,
          displayName,
          tournamentsHosted: 0,
          tournamentsCompleted: 0,
          tournamentsCancelled: 0,
          disputesResolved: 0,
          abuseReportsCount: 0,
          feedbackCount: 0,
          ratingSum: 0,
          averageRating: 0,
          updatedAt: Date.now(),
        };
    const feedbackCount = cur.feedbackCount + (delta.feedbackCount || 0);
    const ratingSum = cur.ratingSum + (delta.ratingSum || 0);
    const next: HostProfileRecord = {
      ...cur,
      displayName: displayName || cur.displayName,
      tournamentsHosted: cur.tournamentsHosted + (delta.tournamentsHosted || 0),
      tournamentsCompleted: cur.tournamentsCompleted + (delta.tournamentsCompleted || 0),
      tournamentsCancelled: cur.tournamentsCancelled + (delta.tournamentsCancelled || 0),
      disputesResolved: cur.disputesResolved + (delta.disputesResolved || 0),
      abuseReportsCount: cur.abuseReportsCount + (delta.abuseReportsCount || 0),
      feedbackCount,
      ratingSum,
      averageRating: feedbackCount > 0 ? Math.round((ratingSum / feedbackCount) * 10) / 10 : 0,
      updatedAt: Date.now(),
    };
    tx.set(ref, next);
  });
}

export async function awardTournamentAchievement(uid: string, achievementId: string): Promise<void> {
  const admin = getFirebaseAdmin();
  if (!admin || !uid || uid.startsWith("guest_")) return;
  try {
    await admin.db
      .collection(COLLECTIONS.userAchievements)
      .doc(uid)
      .collection("earned")
      .doc(achievementId)
      .set({ achievementId, earnedAt: Date.now() }, { merge: true });
  } catch {
    // Non-blocking
  }
}

export async function getUserDisplayName(uid: string, fallback = "Player"): Promise<{ displayName: string; username?: string }> {
  const admin = getFirebaseAdmin();
  if (!admin) return { displayName: fallback };
  const snap = await admin.db.collection(COLLECTIONS.userProfiles).doc(uid).get();
  if (!snap.exists) return { displayName: fallback };
  const d = snap.data()!;
  return {
    displayName: (d.displayName as string) || fallback,
    username: (d.username as string) || undefined,
  };
}

export async function fetchTournamentSnapshot(tournamentId: string) {
  const admin = getFirebaseAdmin();
  if (!admin) return null;
  const tRef = admin.db.collection(COLLECTIONS.tournaments).doc(tournamentId);
  const tSnap = await tRef.get();
  if (!tSnap.exists) return null;
  const tournament = { id: tSnap.id, ...tSnap.data() } as TournamentRecord;

  const [partsSnap, roundsSnap, matchesSnap, standingsSnap, annsSnap, logsSnap, hostSnap, fbSnap] =
    await Promise.all([
      admin.db.collection(COLLECTIONS.tournamentParticipants).where("tournamentId", "==", tournamentId).get(),
      admin.db.collection(COLLECTIONS.tournamentRounds).where("tournamentId", "==", tournamentId).get(),
      admin.db.collection(COLLECTIONS.tournamentMatches).where("tournamentId", "==", tournamentId).get(),
      admin.db.collection(COLLECTIONS.tournamentStandings).where("tournamentId", "==", tournamentId).get(),
      admin.db.collection(COLLECTIONS.tournamentAnnouncements).where("tournamentId", "==", tournamentId).get(),
      admin.db.collection(COLLECTIONS.tournamentAuditLogs).where("tournamentId", "==", tournamentId).get(),
      admin.db.collection(COLLECTIONS.hostProfiles).doc(tournament.hostUid).get(),
      admin.db.collection(COLLECTIONS.hostFeedback).where("tournamentId", "==", tournamentId).get(),
    ]);

  const participants = partsSnap.docs
    .map((d) => ({ id: d.id, ...d.data() }) as TournamentParticipantRecord)
    .sort((a, b) => a.seed - b.seed || a.joinedAt - b.joinedAt);

  const rounds = roundsSnap.docs
    .map((d) => ({ id: d.id, ...d.data() }) as TournamentRoundRecord)
    .sort((a, b) => a.roundNumber - b.roundNumber || a.stage.localeCompare(b.stage));

  const matches = matchesSnap.docs
    .map((d) => ({ id: d.id, ...d.data() }) as TournamentMatchRecord)
    .sort((a, b) => a.roundNumber - b.roundNumber || a.matchOrder - b.matchOrder);

  const standings = standingsSnap.docs
    .map((d) => ({ id: d.id, ...d.data() }) as TournamentStandingRecord)
    .sort((a, b) => a.rank - b.rank);

  const announcements = annsSnap.docs
    .map((d) => ({ id: d.id, ...d.data() }) as { id: string; pinned?: boolean; createdAt: number })
    .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || b.createdAt - a.createdAt);

  const auditLogs = logsSnap.docs
    .map((d) => ({ id: d.id, ...d.data() }) as TournamentAuditLogRecord)
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 80);

  const hostProfile: HostProfileRecord | null = hostSnap.exists
    ? (hostSnap.data() as HostProfileRecord)
    : {
        uid: tournament.hostUid,
        displayName: tournament.hostName,
        tournamentsHosted: 1,
        tournamentsCompleted: 0,
        tournamentsCancelled: 0,
        disputesResolved: 0,
        abuseReportsCount: 0,
        feedbackCount: 0,
        ratingSum: 0,
        averageRating: 0,
        updatedAt: tournament.createdAt,
      };

  const feedback = fbSnap.docs
    .map((d) => ({ id: d.id, ...d.data() }) as { id: string; createdAt: number })
    .sort((a, b) => b.createdAt - a.createdAt);

  return {
    tournament,
    participants,
    rounds,
    matches,
    standings,
    announcements,
    auditLogs,
    hostProfile,
    feedback,
  };
}

/** Start a tournament: validate participant count, generate brackets/rounds/standings, lock rules, notify players. */
export async function startTournamentLifecycle(tournamentId: string, hostUid: string, hostName: string) {
  const admin = getFirebaseAdmin();
  if (!admin) throw new Error("Database not configured");

  const tRef = admin.db.collection(COLLECTIONS.tournaments).doc(tournamentId);
  const tSnap = await tRef.get();
  if (!tSnap.exists) throw new Error("Tournament not found");
  const tournament = { id: tSnap.id, ...tSnap.data() } as TournamentRecord;

  if (tournament.hostUid !== hostUid) throw new Error("Only the tournament host can start this tournament");
  if (!["open", "paused", "check_in"].includes(tournament.status)) {
    throw new Error(`Cannot start tournament from status "${tournament.status}"`);
  }

  const partsSnap = await admin.db
    .collection(COLLECTIONS.tournamentParticipants)
    .where("tournamentId", "==", tournamentId)
    .get();
  const approved = partsSnap.docs
    .map((d) => ({ id: d.id, ...d.data() }) as TournamentParticipantRecord)
    .filter((p) => p.status === "approved")
    .sort((a, b) => a.seed - b.seed || a.joinedAt - b.joinedAt);

  const minNeeded = tournament.format === "time_based_leaderboard" ? 1 : Math.max(2, tournament.minPlayers);
  if (approved.length < minNeeded) {
    throw new Error(`Need at least ${minNeeded} approved players to start (currently ${approved.length}).`);
  }

  // Re-number clean consecutive seeds 1..N
  approved.forEach((p, idx) => {
    p.seed = idx + 1;
  });

  const structure = generateTournamentStructure({
    tournamentId,
    gameId: tournament.gameId,
    format: tournament.format,
    players: approved,
    playersPerMatch: tournament.playersPerMatch || getGameTournamentProfile(tournament.gameId).playersPerMatch,
    scoring: tournament.scoring,
    startsAt: Date.now(),
    matchDurationMinutes: tournament.matchDurationMinutes,
  });

  const batch = admin.db.batch();
  for (const p of approved) {
    batch.update(admin.db.collection(COLLECTIONS.tournamentParticipants).doc(p.id), {
      seed: p.seed,
      groupId: structure.standings.find((s) => s.uid === p.uid)?.groupId ?? null,
      updatedAt: Date.now(),
    });
  }
  for (const r of structure.rounds) {
    batch.set(admin.db.collection(COLLECTIONS.tournamentRounds).doc(r.id), r);
  }
  for (const m of structure.matches) {
    batch.set(admin.db.collection(COLLECTIONS.tournamentMatches).doc(m.id), m);
  }
  for (const s of structure.standings) {
    batch.set(admin.db.collection(COLLECTIONS.tournamentStandings).doc(s.id), s);
  }

  batch.update(tRef, {
    status: "live",
    rulesLocked: true,
    currentRound: 1,
    totalRounds: structure.totalRounds,
    startedAt: Date.now(),
    updatedAt: Date.now(),
    revision: (tournament.revision || 0) + 1,
  });

  await batch.commit();

  await appendAuditLog({
    tournamentId,
    actorUid: hostUid,
    actorName: hostName,
    action: "tournament_started",
    summary: `Started ${tournament.format.replace(/_/g, " ")} with ${approved.length} players (${structure.matches.length} matches generated).`,
  });

  await notifyMany(
    approved.map((p) => p.uid),
    {
      type: "match_assigned",
      title: `${tournament.title} is live!`,
      body: "Brackets and matches are ready. Open the live view to check in and play.",
      tournamentId,
      href: `/tournaments/${tournamentId}/live`,
    }
  );

  void emitTournamentChanged(tournamentId, "started");
  return { matchesCount: structure.matches.length, roundsCount: structure.rounds.length };
}

/** Write a verified match result, advance brackets/groups/Swiss rounds, update standings, and crown champion if finished. */
export async function applyMatchResultAndAdvance(params: {
  tournamentId: string;
  matchId: string;
  winnerIds: string[];
  isDraw: boolean;
  scores: Record<string, number>;
  verificationSource: VerificationSource;
  endReason?: string;
  actorUid: string;
  actorName: string;
  allowOverrideManual?: boolean;
}): Promise<{ tournamentCompleted: boolean; championUid?: string | null }> {
  const admin = getFirebaseAdmin();
  if (!admin) throw new Error("Database not configured");

  const { tournamentId, matchId, winnerIds, isDraw, scores, verificationSource, endReason, actorUid, actorName } = params;
  const now = Date.now();

  const tRef = admin.db.collection(COLLECTIONS.tournaments).doc(tournamentId);
  const mRef = admin.db.collection(COLLECTIONS.tournamentMatches).doc(matchId);

  const [tSnap, mSnap] = await Promise.all([tRef.get(), mRef.get()]);
  if (!tSnap.exists || !mSnap.exists) throw new Error("Tournament or match not found");

  const tournament = { id: tSnap.id, ...tSnap.data() } as TournamentRecord;
  const match = { id: mSnap.id, ...mSnap.data() } as TournamentMatchRecord;

  if (match.verificationSource === "engine" && verificationSource !== "engine") {
    throw new Error("Engine-verified match results are immutable and cannot be modified.");
  }
  if (match.status === "completed" && !params.allowOverrideManual && verificationSource !== "host_ruling") {
    throw new Error("Match result is already finalized.");
  }

  const normalizedWinners = isDraw ? [] : winnerIds.filter((uid) => match.playerIds.includes(uid));
  const losers = isDraw ? [] : match.playerIds.filter((uid) => !normalizedWinners.includes(uid));

  const updatedMatch: TournamentMatchRecord = {
    ...match,
    status: verificationSource === "timeout" ? "forfeit" : "completed",
    winnerIds: normalizedWinners,
    isDraw,
    scores: { ...match.scores, ...scores },
    verificationSource,
    verifiedAt: now,
    pendingSubmission: null,
    endReason: endReason || match.endReason || null,
    updatedAt: now,
  };
  await mRef.set(updatedMatch);

  // Load fresh state of all matches, rounds, and participants for progression
  const [allMatchesSnap, allRoundsSnap, allPartsSnap, allStandingsSnap] = await Promise.all([
    admin.db.collection(COLLECTIONS.tournamentMatches).where("tournamentId", "==", tournamentId).get(),
    admin.db.collection(COLLECTIONS.tournamentRounds).where("tournamentId", "==", tournamentId).get(),
    admin.db.collection(COLLECTIONS.tournamentParticipants).where("tournamentId", "==", tournamentId).get(),
    admin.db.collection(COLLECTIONS.tournamentStandings).where("tournamentId", "==", tournamentId).get(),
  ]);

  const matches = allMatchesSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as TournamentMatchRecord);
  const rounds = allRoundsSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as TournamentRoundRecord);
  const participants = allPartsSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as TournamentParticipantRecord);
  const existingStandings = allStandingsSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as TournamentStandingRecord);

  const byId = new Map(matches.map((m) => [m.id, m]));
  const batch = admin.db.batch();

  // 1. Advance winner(s) into nextMatchId (Single Elim, Double Elim, Knockout)
  if (!isDraw && normalizedWinners.length > 0 && updatedMatch.nextMatchId) {
    const nextMatch = byId.get(updatedMatch.nextMatchId);
    if (nextMatch) {
      const winnerUid = normalizedWinners[0];
      if (!nextMatch.playerIds.includes(winnerUid)) {
        nextMatch.playerIds = [...nextMatch.playerIds, winnerUid];
        nextMatch.playerNames = {
          ...nextMatch.playerNames,
          [winnerUid]: updatedMatch.playerNames[winnerUid] || winnerUid,
        };
      }
      if (nextMatch.playerIds.length >= 2 && nextMatch.status === "pending") {
        nextMatch.status = "scheduled";
        void notifyMany(nextMatch.playerIds, {
          type: "match_assigned",
          title: `Next match ready — ${tournament.title}`,
          body: `${nextMatch.label}: opponents are set.`,
          tournamentId,
          matchId: nextMatch.id,
          href: `/tournaments/${tournamentId}/live`,
        });
      }
      nextMatch.updatedAt = now;
      batch.set(admin.db.collection(COLLECTIONS.tournamentMatches).doc(nextMatch.id), nextMatch);
    }
  }

  // 2. Drop loser into loserNextMatchId (Double Elim / 3rd-place playoff)
  if (!isDraw && losers.length > 0 && updatedMatch.loserNextMatchId) {
    const loserMatch = byId.get(updatedMatch.loserNextMatchId);
    if (loserMatch) {
      const loserUid = losers[0];
      if (!loserMatch.playerIds.includes(loserUid)) {
        loserMatch.playerIds = [...loserMatch.playerIds, loserUid];
        loserMatch.playerNames = {
          ...loserMatch.playerNames,
          [loserUid]: updatedMatch.playerNames[loserUid] || loserUid,
        };
      }
      if (loserMatch.playerIds.length >= 2 && loserMatch.status === "pending") {
        loserMatch.status = "scheduled";
      }
      loserMatch.updatedAt = now;
      batch.set(admin.db.collection(COLLECTIONS.tournamentMatches).doc(loserMatch.id), loserMatch);
    }
  }

  // 3. Recompute elimination flags for elimination brackets
  for (const loserUid of losers) {
    const part = participants.find((p) => p.uid === loserUid);
    if (!part) continue;
    const isFinalElim =
      tournament.format === "single_elimination" ||
      (tournament.format === "group_stage_knockout" && updatedMatch.stage === "knockout") ||
      (tournament.format === "double_elimination" && (updatedMatch.stage === "losers" || updatedMatch.stage === "grand_finals"));
    if (isFinalElim) {
      part.status = "eliminated";
      part.lossesCount += 1;
      batch.update(admin.db.collection(COLLECTIONS.tournamentParticipants).doc(part.id), {
        status: "eliminated",
        lossesCount: part.lossesCount,
        updatedAt: now,
      });
    } else if (tournament.format === "double_elimination") {
      part.lossesCount += 1;
      batch.update(admin.db.collection(COLLECTIONS.tournamentParticipants).doc(part.id), {
        lossesCount: part.lossesCount,
        updatedAt: now,
      });
    }
  }

  // 4. Recompute standings deterministically
  const newStandings = recomputeStandings({
    tournamentId,
    format: tournament.format,
    participants,
    matches,
    scoring: tournament.scoring,
    existingStandings,
  });
  for (const s of newStandings) {
    batch.set(admin.db.collection(COLLECTIONS.tournamentStandings).doc(s.id), s);
  }

  // 5. Update round completion statuses
  let maxCompletedRound = 0;
  for (const r of rounds) {
    const rMatches = matches.filter((m) => r.matchIds.includes(m.id));
    const allDone = rMatches.length > 0 && rMatches.every((m) => ["completed", "bye", "forfeit"].includes(m.status));
    if (allDone && r.status !== "completed") {
      r.status = "completed";
      batch.update(admin.db.collection(COLLECTIONS.tournamentRounds).doc(r.id), { status: "completed" });
    }
    if (allDone) maxCompletedRound = Math.max(maxCompletedRound, r.roundNumber);
  }

  // 6. Group Stage -> Knockout promotion when ALL group matches complete
  if (tournament.format === "group_stage_knockout") {
    const groupMatches = matches.filter((m) => m.stage === "group");
    const koR1Matches = matches
      .filter((m) => m.stage === "knockout" && m.playerIds.length === 0)
      .sort((a, b) => a.roundNumber - b.roundNumber || a.matchOrder - b.matchOrder);
    const minKoRound = koR1Matches.length > 0 ? koR1Matches[0].roundNumber : 0;
    const koFirstRound = koR1Matches.filter((m) => m.roundNumber === minKoRound);

    if (
      groupMatches.length > 0 &&
      groupMatches.every((m) => ["completed", "bye", "forfeit"].includes(m.status)) &&
      koFirstRound.length > 0
    ) {
      const groups = Array.from(new Set(newStandings.map((s) => s.groupId).filter(Boolean) as string[])).sort();
      const advanceN = tournament.scoring.advancePerGroup || 2;
      const qualifiers: TournamentStandingRecord[] = [];
      for (const g of groups) {
        const gRows = newStandings.filter((s) => s.groupId === g).slice(0, advanceN);
        qualifiers.push(...gRows);
      }
      for (let i = 0; i < koFirstRound.length; i++) {
        const p1 = qualifiers[i * 2];
        const p2 = qualifiers[qualifiers.length - 1 - i * 2] || qualifiers[i * 2 + 1];
        const km = koFirstRound[i];
        const pair = [p1, p2].filter(Boolean);
        if (pair.length >= 2) {
          km.playerIds = pair.map((x) => x.uid);
          km.playerNames = Object.fromEntries(pair.map((x) => [x.uid, x.displayName]));
          km.status = "scheduled";
          batch.set(admin.db.collection(COLLECTIONS.tournamentMatches).doc(km.id), km);
        }
      }
    }
  }

  // 7. Swiss next round generation when current round finishes and round < totalRounds
  let currentRound = Math.max(tournament.currentRound || 1, maxCompletedRound + 1);
  if (tournament.format === "swiss") {
    const curMatches = matches.filter((m) => m.roundNumber === tournament.currentRound);
    const curDone = curMatches.length > 0 && curMatches.every((m) => ["completed", "bye", "forfeit"].includes(m.status));
    if (curDone && tournament.currentRound < tournament.totalRounds) {
      const nextNum = tournament.currentRound + 1;
      const existingNext = rounds.some((r) => r.roundNumber === nextNum);
      if (!existingNext) {
        const sw = generateSwissRound(
          tournamentId,
          tournament.gameId,
          nextNum,
          newStandings,
          matches,
          now,
          Math.max(10, tournament.matchDurationMinutes) * 60_000
        );
        batch.set(admin.db.collection(COLLECTIONS.tournamentRounds).doc(sw.round.id), sw.round);
        for (const nm of sw.matches) {
          batch.set(admin.db.collection(COLLECTIONS.tournamentMatches).doc(nm.id), nm);
        }
        currentRound = nextNum;
        void notifyMany(
          participants.filter((p) => p.status === "approved").map((p) => p.uid),
          {
            type: "round_advanced",
            title: `Round ${nextNum} started — ${tournament.title}`,
            body: "New Swiss pairings have been generated.",
            tournamentId,
            href: `/tournaments/${tournamentId}/live`,
          }
        );
      }
    }
  }

  // 8. Check if tournament has completed!
  const remainingUnfinished = matches.filter((m) => !["completed", "bye", "forfeit"].includes(m.status));
  const readyToFinish =
    tournament.format !== "time_based_leaderboard" &&
    remainingUnfinished.length === 0 &&
    (tournament.format !== "swiss" || currentRound >= tournament.totalRounds);

  let championUid: string | null = null;
  let championName: string | null = null;
  let runnerUpUid: string | null = null;
  let runnerUpName: string | null = null;

  if (readyToFinish) {
    if (tournament.format === "single_elimination" || tournament.format === "double_elimination" || tournament.format === "group_stage_knockout") {
      const finalMatch =
        matches.find((m) => m.stage === "grand_finals") ||
        [...matches]
          .filter((m) => m.label.includes("Final") && !m.label.includes("3rd"))
          .sort((a, b) => b.roundNumber - a.roundNumber)[0];
      if (finalMatch && finalMatch.winnerIds[0]) {
        championUid = finalMatch.winnerIds[0];
        championName = finalMatch.playerNames[championUid] || championUid;
        const rUid = finalMatch.playerIds.find((u) => u !== championUid) || null;
        runnerUpUid = rUid;
        runnerUpName = rUid ? finalMatch.playerNames[rUid] || rUid : null;
      }
    }
    if (!championUid && newStandings[0]) {
      championUid = newStandings[0].uid;
      championName = newStandings[0].displayName;
      runnerUpUid = newStandings[1]?.uid ?? null;
      runnerUpName = newStandings[1]?.displayName ?? null;
    }

    batch.update(tRef, {
      status: "completed",
      currentRound: Math.min(tournament.totalRounds, currentRound),
      championUid,
      championName,
      runnerUpUid,
      runnerUpName,
      completedAt: now,
      updatedAt: now,
      revision: (tournament.revision || 0) + 1,
    });
  } else {
    batch.update(tRef, {
      currentRound: Math.min(tournament.totalRounds, currentRound),
      updatedAt: now,
      revision: (tournament.revision || 0) + 1,
    });
  }

  await batch.commit();

  await appendAuditLog({
    tournamentId,
    actorUid,
    actorName,
    action: "match_result_verified",
    targetId: matchId,
    summary: `${updatedMatch.label}: ${
      isDraw
        ? "Draw"
        : `Winner ${normalizedWinners.map((u) => updatedMatch.playerNames[u] || u).join(", ")}`
    } (${verificationSource.replace(/_/g, " ")})`,
  });

  await notifyMany(match.playerIds, {
    type: "match_result",
    title: `Match recorded — ${tournament.title}`,
    body: `${updatedMatch.label} finalized (${verificationSource.replace(/_/g, " ")}).`,
    tournamentId,
    matchId,
    href: `/tournaments/${tournamentId}`,
  });

  if (readyToFinish) {
    await upsertHostProfileDelta(tournament.hostUid, tournament.hostName, { tournamentsCompleted: 1 });
    await awardTournamentAchievement(tournament.hostUid, "community_host");
    if (championUid) await awardTournamentAchievement(championUid, "tourney_champion");
    for (const p of participants.filter((x) => x.status !== "rejected" && x.status !== "withdrawn")) {
      await awardTournamentAchievement(p.uid, "tourney_first");
    }
    await notifyMany(
      participants.map((p) => p.uid),
      {
        type: "completed",
        title: `${tournament.title} completed!`,
        body: championName ? `Champion: ${championName}` : "Final standings published.",
        tournamentId,
        href: `/tournaments/${tournamentId}`,
      }
    );
    await appendAuditLog({
      tournamentId,
      actorUid: "system",
      actorName: "Tournament Engine",
      action: "tournament_completed",
      summary: `Tournament completed. Champion: ${championName || "TBD"}.`,
    });
  }

  void emitTournamentChanged(tournamentId, readyToFinish ? "completed" : "match_updated");
  return { tournamentCompleted: readyToFinish, championUid };
}

/** Finalize a time/score leaderboard tournament explicitly when host closes the window. */
export async function completeLeaderboardTournament(tournamentId: string, hostUid: string, hostName: string) {
  const admin = getFirebaseAdmin();
  if (!admin) throw new Error("Database not configured");
  const tRef = admin.db.collection(COLLECTIONS.tournaments).doc(tournamentId);
  const tSnap = await tRef.get();
  if (!tSnap.exists) throw new Error("Tournament not found");
  const tournament = { id: tSnap.id, ...tSnap.data() } as TournamentRecord;
  if (tournament.hostUid !== hostUid) throw new Error("Only the host can publish final results.");
  if (tournament.status !== "live") throw new Error("Tournament must be live to publish results.");

  const [partsSnap, standingsSnap] = await Promise.all([
    admin.db.collection(COLLECTIONS.tournamentParticipants).where("tournamentId", "==", tournamentId).get(),
    admin.db.collection(COLLECTIONS.tournamentStandings).where("tournamentId", "==", tournamentId).get(),
  ]);
  const participants = partsSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as TournamentParticipantRecord);
  const existing = standingsSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as TournamentStandingRecord);

  const standings = recomputeStandings({
    tournamentId,
    format: tournament.format,
    participants,
    matches: [],
    scoring: tournament.scoring,
    existingStandings: existing,
  });

  const now = Date.now();
  const champion = standings.find((s) => s.bestMetric !== null && s.bestMetric !== undefined) || standings[0];
  const runnerUp = standings[1];

  const batch = admin.db.batch();
  for (const s of standings) batch.set(admin.db.collection(COLLECTIONS.tournamentStandings).doc(s.id), s);
  batch.update(tRef, {
    status: "completed",
    championUid: champion?.uid ?? null,
    championName: champion?.displayName ?? null,
    runnerUpUid: runnerUp?.uid ?? null,
    runnerUpName: runnerUp?.displayName ?? null,
    completedAt: now,
    updatedAt: now,
    revision: (tournament.revision || 0) + 1,
  });
  await batch.commit();

  await upsertHostProfileDelta(tournament.hostUid, tournament.hostName, { tournamentsCompleted: 1 });
  await awardTournamentAchievement(tournament.hostUid, "community_host");
  if (champion?.uid) await awardTournamentAchievement(champion.uid, "tourney_champion");
  for (const p of participants) await awardTournamentAchievement(p.uid, "tourney_first");

  await appendAuditLog({
    tournamentId,
    actorUid: hostUid,
    actorName: hostName,
    action: "tournament_completed",
    summary: `Final standings published. Champion: ${champion?.displayName || "N/A"}.`,
  });

  await notifyMany(
    participants.map((p) => p.uid),
    {
      type: "completed",
      title: `${tournament.title} completed!`,
      body: champion ? `Champion: ${champion.displayName}` : "Final standings published.",
      tournamentId,
      href: `/tournaments/${tournamentId}`,
    }
  );
  void emitTournamentChanged(tournamentId, "completed");
}
