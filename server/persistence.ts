import { FieldValue } from "firebase-admin/firestore";
import { getFirebaseAdmin } from "../src/lib/firebase/admin";
import { calculateElo, COLLECTIONS, computeLevelFromXp } from "../src/lib/firebase/collections";
import { applyMatchResultAndAdvance } from "../src/lib/tournaments/server-service";
import type { RoomRecord } from "./store";

export async function persistSessionSnapshot(room: RoomRecord, publicState: unknown) {
  const admin = getFirebaseAdmin();
  if (!admin) return;
  try {
    await admin.db
      .collection(COLLECTIONS.gameSessions)
      .doc(room.sessionId)
      .set(
        {
          sessionId: room.sessionId,
          roomCode: room.roomCode,
          gameId: room.gameId,
          hostUid: room.hostUid,
          isPrivate: room.isPrivate,
          allowSpectate: room.allowSpectate,
          rated: room.rated,
          status: room.status,
          phase: room.status,
          playerIds: room.participants.map((p) => p.uid),
          seq: room.seq,
          publicState: JSON.parse(JSON.stringify(publicState)),
          winnerIds: room.winnerIds,
          isDraw: room.isDraw,
          endReason: room.endReason || null,
          updatedAt: FieldValue.serverTimestamp(),
          createdAt: room.createdAt,
          startedAt: room.startedAt,
          endedAt: room.endedAt,
        },
        { merge: true }
      );
  } catch (err) {
    console.warn("[persistence] session snapshot failed:", err instanceof Error ? err.message : err);
  }
}

export async function persistMove(
  sessionId: string,
  seq: number,
  uid: string,
  move: unknown,
  notation?: string
) {
  const admin = getFirebaseAdmin();
  if (!admin) return;
  try {
    await admin.db
      .collection(COLLECTIONS.gameMoves)
      .doc(sessionId)
      .collection("moves")
      .doc(String(seq))
      .set({
        seq,
        uid,
        move: JSON.parse(JSON.stringify(move)),
        notation: notation || null,
        timestamp: Date.now(),
      });
  } catch (err) {
    console.warn("[persistence] move write failed:", err instanceof Error ? err.message : err);
  }
}

export async function persistMatchCompletion(room: RoomRecord) {
  const admin = getFirebaseAdmin();
  if (!admin) return;
  try {
    const resultId = room.sessionId;
    const endedAt = room.endedAt || Date.now();
    await admin.db
      .collection(COLLECTIONS.gameResults)
      .doc(resultId)
      .set({
        resultId,
        sessionId: room.sessionId,
        gameId: room.gameId,
        rated: room.rated,
        playerIds: room.participants.map((p) => p.uid),
        players: room.participants.map((p) => ({
          uid: p.uid,
          name: p.name,
          seat: p.seat,
        })),
        winnerIds: room.winnerIds,
        isDraw: room.isDraw,
        endReason: room.endReason || null,
        movesCount: room.moves.length,
        durationMs: room.startedAt ? Math.max(0, endedAt - room.startedAt) : 0,
        endedAt,
      });

    // Update stats, XP, and Elo for authenticated (non-guest) participants
    const registered = room.participants.filter((p) => !p.isGuest);
    for (const p of registered) {
      const won = room.winnerIds.includes(p.uid);
      const draw = room.isDraw;
      const statsRef = admin.db
        .collection(COLLECTIONS.playerStatistics)
        .doc(p.uid)
        .collection("games")
        .doc(room.gameId);

      await admin.db.runTransaction(async (tx) => {
        const snap = await tx.get(statsRef);
        const cur = snap.exists ? snap.data()! : { played: 0, wins: 0, losses: 0, draws: 0, streak: 0, bestStreak: 0 };
        const streak = won ? (cur.streak || 0) + 1 : 0;
        const bestStreak = Math.max(cur.bestStreak || 0, streak);
        tx.set(
          statsRef,
          {
            gameId: room.gameId,
            played: (cur.played || 0) + 1,
            wins: (cur.wins || 0) + (won ? 1 : 0),
            losses: (cur.losses || 0) + (!won && !draw ? 1 : 0),
            draws: (cur.draws || 0) + (draw ? 1 : 0),
            streak,
            bestStreak,
            updatedAt: endedAt,
          },
          { merge: true }
        );
      });

      const xpGain = won ? 60 : draw ? 30 : 15;
      const profRef = admin.db.collection(COLLECTIONS.userProfiles).doc(p.uid);
      await admin.db.runTransaction(async (tx) => {
        const snap = await tx.get(profRef);
        if (!snap.exists) return;
        const nextXp = ((snap.data()?.xp as number) || 0) + xpGain;
        const { level } = computeLevelFromXp(nextXp);
        tx.update(profRef, { xp: nextXp, level });
      });
    }

    // Elo update for 2-player rated games
    if (room.rated && registered.length === 2) {
      const [pA, pB] = registered;
      const refA = admin.db.collection(COLLECTIONS.gameRatings).doc(room.gameId).collection("entries").doc(pA.uid);
      const refB = admin.db.collection(COLLECTIONS.gameRatings).doc(room.gameId).collection("entries").doc(pB.uid);
      await admin.db.runTransaction(async (tx) => {
        const [sA, sB] = await Promise.all([tx.get(refA), tx.get(refB)]);
        const rA = sA.exists ? (sA.data()?.rating as number) || 1200 : 1200;
        const rB = sB.exists ? (sB.data()?.rating as number) || 1200 : 1200;
        const scoreA = room.isDraw ? 0.5 : room.winnerIds.includes(pA.uid) ? 1 : 0;
        const [newA, newB] = calculateElo(rA, rB, scoreA);

        tx.set(
          refA,
          {
            uid: pA.uid,
            name: pA.name,
            gameId: room.gameId,
            rating: newA,
            weeklyRating: newA,
            monthlyRating: newA,
            wins: ((sA.data()?.wins as number) || 0) + (scoreA === 1 ? 1 : 0),
            losses: ((sA.data()?.losses as number) || 0) + (scoreA === 0 ? 1 : 0),
            draws: ((sA.data()?.draws as number) || 0) + (scoreA === 0.5 ? 1 : 0),
            updatedAt: endedAt,
          },
          { merge: true }
        );
        tx.set(
          refB,
          {
            uid: pB.uid,
            name: pB.name,
            gameId: room.gameId,
            rating: newB,
            weeklyRating: newB,
            monthlyRating: newB,
            wins: ((sB.data()?.wins as number) || 0) + (scoreA === 0 ? 1 : 0),
            losses: ((sB.data()?.losses as number) || 0) + (scoreA === 1 ? 1 : 0),
            draws: ((sB.data()?.draws as number) || 0) + (scoreA === 0.5 ? 1 : 0),
            updatedAt: endedAt,
          },
          { merge: true }
        );
      });
    }
    // Automatically verify and advance linked tournament matches!
    if (room.tournamentId && room.tournamentMatchId) {
      const scores: Record<string, number> = {};
      for (const p of room.participants) {
        scores[p.uid] = room.isDraw ? 0.5 : room.winnerIds.includes(p.uid) ? 1 : 0;
      }
      try {
        await applyMatchResultAndAdvance({
          tournamentId: room.tournamentId,
          matchId: room.tournamentMatchId,
          winnerIds: room.winnerIds,
          isDraw: room.isDraw,
          scores,
          verificationSource: "engine",
          endReason: room.endReason || "Verified by game engine",
          actorUid: "system",
          actorName: "Game Engine",
        });
      } catch (err) {
        console.warn("[persistence] tournament result sync failed:", err instanceof Error ? err.message : err);
      }
    }
  } catch (err) {
    console.warn("[persistence] completion write failed:", err instanceof Error ? err.message : err);
  }
}
