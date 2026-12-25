import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getFirebaseAdmin } from "@/lib/firebase/admin";
import { calculateElo, COLLECTIONS, computeLevelFromXp } from "@/lib/firebase/collections";
import { applyMatchResultAndAdvance, emitTournamentChanged } from "@/lib/tournaments/server-service";
import { GameSlugSchema } from "@/lib/validation/schemas";

const MatchResultSchema = z.object({
  sessionId: z.string().min(1).max(128),
  roomCode: z.string().min(4).max(10).optional(),
  gameId: GameSlugSchema,
  rated: z.boolean().default(false),
  participants: z.array(
    z.object({
      uid: z.string().min(1).max(128),
      name: z.string().min(1).max(40),
      seat: z.number().int().min(0).max(8),
      isGuest: z.boolean().default(false),
    })
  ),
  winnerIds: z.array(z.string().min(1).max(128)).default([]),
  isDraw: z.boolean().default(false),
  endReason: z.string().max(240).optional(),
  movesCount: z.number().int().min(0).default(0),
  durationMs: z.number().int().min(0).default(0),
  endedAt: z.number().int().positive().optional(),
  tournamentId: z.string().optional(),
  tournamentMatchId: z.string().optional(),
});

function verifyInternalSecret(header: string | null): boolean {
  const expected = process.env.INTERNAL_SOCKET_SECRET || "";
  if (!expected || !header) return false;
  const a = Buffer.from(header);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function POST(req: NextRequest) {
  if (!verifyInternalSecret(req.headers.get("x-internal-secret"))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const admin = getFirebaseAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Database not configured" }, { status: 503 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const parsed = MatchResultSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid payload" }, { status: 400 });
  }

  const data = parsed.data;
  const endedAt = data.endedAt || Date.now();

  try {
    await admin.db
      .collection(COLLECTIONS.gameResults)
      .doc(data.sessionId)
      .set({
        resultId: data.sessionId,
        sessionId: data.sessionId,
        gameId: data.gameId,
        rated: data.rated,
        playerIds: data.participants.map((p) => p.uid),
        players: data.participants.map((p) => ({ uid: p.uid, name: p.name, seat: p.seat })),
        winnerIds: data.winnerIds,
        isDraw: data.isDraw,
        endReason: data.endReason || null,
        movesCount: data.movesCount,
        durationMs: data.durationMs,
        endedAt,
      });

    const registered = data.participants.filter((p) => !p.isGuest && !p.uid.startsWith("guest_"));
    for (const p of registered) {
      const won = data.winnerIds.includes(p.uid);
      const draw = data.isDraw;
      const statsRef = admin.db
        .collection(COLLECTIONS.playerStatistics)
        .doc(p.uid)
        .collection("games")
        .doc(data.gameId);

      await admin.db.runTransaction(async (tx) => {
        const snap = await tx.get(statsRef);
        const cur = snap.exists
          ? snap.data()!
          : { played: 0, wins: 0, losses: 0, draws: 0, streak: 0, bestStreak: 0 };
        const streak = won ? (cur.streak || 0) + 1 : 0;
        const bestStreak = Math.max(cur.bestStreak || 0, streak);
        tx.set(
          statsRef,
          {
            gameId: data.gameId,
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

    if (data.rated && registered.length === 2) {
      const [pA, pB] = registered;
      const refA = admin.db.collection(COLLECTIONS.gameRatings).doc(data.gameId).collection("entries").doc(pA.uid);
      const refB = admin.db.collection(COLLECTIONS.gameRatings).doc(data.gameId).collection("entries").doc(pB.uid);
      await admin.db.runTransaction(async (tx) => {
        const [sA, sB] = await Promise.all([tx.get(refA), tx.get(refB)]);
        const rA = sA.exists ? (sA.data()?.rating as number) || 1200 : 1200;
        const rB = sB.exists ? (sB.data()?.rating as number) || 1200 : 1200;
        const scoreA = data.isDraw ? 0.5 : data.winnerIds.includes(pA.uid) ? 1 : 0;
        const [newA, newB] = calculateElo(rA, rB, scoreA);

        tx.set(
          refA,
          {
            uid: pA.uid,
            name: pA.name,
            gameId: data.gameId,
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
            gameId: data.gameId,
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

    if (data.tournamentId && data.tournamentMatchId) {
      const scores: Record<string, number> = {};
      for (const p of data.participants) {
        scores[p.uid] = data.isDraw ? 0.5 : data.winnerIds.includes(p.uid) ? 1 : 0;
      }
      await applyMatchResultAndAdvance({
        tournamentId: data.tournamentId,
        matchId: data.tournamentMatchId,
        winnerIds: data.winnerIds,
        isDraw: data.isDraw,
        scores,
        verificationSource: "engine",
        endReason: data.endReason || "Verified by game engine",
        actorUid: "system",
        actorName: "Game Engine",
      });
    }

    void emitTournamentChanged("global", "match_completed");
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[internal/match-result]", err);
    return NextResponse.json({ error: err instanceof Error ? err.message : "Failed" }, { status: 500 });
  }
}
