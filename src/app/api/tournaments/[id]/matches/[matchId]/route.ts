import { NextRequest, NextResponse } from "next/server";
import { getFirebaseAdmin, verifyBearerToken } from "@/lib/firebase/admin";
import { COLLECTIONS } from "@/lib/firebase/collections";
import { MatchHostActionSchema, SubmitResultSchema } from "@/lib/tournaments/schemas";
import { getGameTournamentProfile } from "@/lib/tournaments/game-profiles";
import {
  appendAuditLog,
  applyMatchResultAndAdvance,
  emitTournamentChanged,
  getUserDisplayName,
  notifyMany,
} from "@/lib/tournaments/server-service";
import type { TournamentMatchRecord, TournamentRecord } from "@/lib/tournaments/types";

const SOCKET_INTERNAL_URL = process.env.SOCKET_INTERNAL_URL || `http://127.0.0.1:${process.env.SOCKET_PORT || 3001}`;
const INTERNAL_SOCKET_SECRET = process.env.INTERNAL_SOCKET_SECRET || "";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string; matchId: string }> }
) {
  const { id, matchId } = await context.params;
  const user = await verifyBearerToken(req.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const admin = getFirebaseAdmin();
  if (!admin) return NextResponse.json({ error: "Database not configured" }, { status: 503 });

  const body = await req.json();
  const action = String(body.action || "");

  const tRef = admin.db.collection(COLLECTIONS.tournaments).doc(id);
  const mRef = admin.db.collection(COLLECTIONS.tournamentMatches).doc(matchId);
  const [tSnap, mSnap] = await Promise.all([tRef.get(), mRef.get()]);
  if (!tSnap.exists || !mSnap.exists) return NextResponse.json({ error: "Match not found" }, { status: 404 });

  const tournament = { id: tSnap.id, ...tSnap.data() } as TournamentRecord;
  const match = { id: mSnap.id, ...mSnap.data() } as TournamentMatchRecord;
  if (match.tournamentId !== id) return NextResponse.json({ error: "Match mismatch" }, { status: 400 });

  const isHost = user.uid === tournament.hostUid;
  const isPlayer = match.playerIds.includes(user.uid);
  const { displayName } = await getUserDisplayName(user.uid, "Player");
  const now = Date.now();

  // 1. Player check-in for assigned match
  if (action === "check_in") {
    if (!isPlayer) return NextResponse.json({ error: "Only assigned players can check in." }, { status: 403 });
    const checked = Array.from(new Set([...(match.checkedInUids || []), user.uid]));
    await mRef.update({
      checkedInUids: checked,
      status: checked.length >= match.playerIds.length && match.status === "scheduled" ? "check_in" : match.status,
      updatedAt: now,
    });
    const partRef = admin.db.collection(COLLECTIONS.tournamentParticipants).doc(`${id}_${user.uid}`);
    const pSnap = await partRef.get();
    if (pSnap.exists) await partRef.update({ checkedIn: true, checkedInAt: now, updatedAt: now });

    await notifyMany(
      match.playerIds.filter((u) => u !== user.uid),
      {
        type: "check_in",
        title: `${displayName} checked in`,
        body: `${match.label} in ${tournament.title} is ready to play.`,
        tournamentId: id,
        matchId,
        href: `/tournaments/${id}/live`,
      }
    );
    void emitTournamentChanged(id, "check_in");
    return NextResponse.json({ ok: true, checkedInUids: checked });
  }

  // 2. Launch a server-authoritative Socket.IO game room bound to this match
  if (action === "launch_room") {
    if (!isPlayer && !isHost) return NextResponse.json({ error: "Only match players or host can open the room." }, { status: 403 });
    const profile = getGameTournamentProfile(tournament.gameId);
    if (!profile.autoVerify) {
      return NextResponse.json({ error: "This game uses manual submission or leaderboard mode." }, { status: 400 });
    }
    if (match.roomCode) {
      return NextResponse.json({ ok: true, roomCode: match.roomCode, sessionId: match.sessionId });
    }
    if (match.playerIds.length < 2) {
      return NextResponse.json({ error: "Waiting for opponents to be assigned." }, { status: 400 });
    }

    const res = await fetch(`${SOCKET_INTERNAL_URL}/internal/tournament-room`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(INTERNAL_SOCKET_SECRET ? { "x-internal-secret": INTERNAL_SOCKET_SECRET } : {}),
      },
      body: JSON.stringify({
        tournamentId: id,
        matchId,
        gameId: tournament.gameId,
        hostUid: tournament.hostUid,
        hostName: tournament.hostName,
        playerIds: match.playerIds,
      }),
    });
    const data = await res.json();
    if (!res.ok || !data?.roomCode) {
      return NextResponse.json({ error: data?.error || "Realtime room server unavailable." }, { status: 503 });
    }

    await mRef.update({
      roomCode: data.roomCode,
      sessionId: data.sessionId,
      status: "live",
      updatedAt: now,
    });
    await notifyMany(match.playerIds, {
      type: "match_assigned",
      title: `Match room ready — ${match.label}`,
      body: `Join room ${data.roomCode} to play your verified match.`,
      tournamentId: id,
      matchId,
      href: `/rooms/${data.roomCode}`,
    });
    await appendAuditLog({
      tournamentId: id,
      actorUid: user.uid,
      actorName: displayName,
      action: "match_room_launched",
      targetId: matchId,
      summary: `Opened live room ${data.roomCode} for ${match.label}.`,
    });
    void emitTournamentChanged(id, "room_launched");
    return NextResponse.json({ ok: true, roomCode: data.roomCode, sessionId: data.sessionId });
  }

  // 3. Submit manual match result (blocked when engine-verified!)
  if (action === "submit_result") {
    if (!isPlayer) return NextResponse.json({ error: "Only assigned match players can submit results." }, { status: 403 });
    if (match.verificationSource === "engine") {
      return NextResponse.json({ error: "This match is verified automatically by the game engine." }, { status: 403 });
    }
    if (match.status === "completed" || match.status === "disputed") {
      return NextResponse.json({ error: `Cannot submit while match is "${match.status}".` }, { status: 400 });
    }
    const parsed = SubmitResultSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid result" }, { status: 400 });

    const validWinners = parsed.data.winnerIds.filter((u) => match.playerIds.includes(u));
    if (!parsed.data.isDraw && validWinners.length === 0) {
      return NextResponse.json({ error: "Select a valid winner or mark as draw." }, { status: 400 });
    }

    await mRef.update({
      status: "awaiting_confirmation",
      pendingSubmission: {
        submittedByUid: user.uid,
        winnerIds: parsed.data.isDraw ? [] : validWinners,
        scores: parsed.data.scores,
        isDraw: parsed.data.isDraw,
        notes: parsed.data.notes || "",
        evidenceUrl: parsed.data.evidenceUrl || null,
        submittedAt: now,
        confirmedByUids: [user.uid],
      },
      updatedAt: now,
    });

    await notifyMany(
      match.playerIds.filter((u) => u !== user.uid),
      {
        type: "match_result",
        title: `Confirm result — ${match.label}`,
        body: `${displayName} submitted a match result. Confirm or open a dispute.`,
        tournamentId: id,
        matchId,
        href: `/tournaments/${id}`,
      }
    );
    await appendAuditLog({
      tournamentId: id,
      actorUid: user.uid,
      actorName: displayName,
      action: "result_submitted",
      targetId: matchId,
      summary: `${displayName} submitted result for ${match.label} (awaiting opponent confirmation).`,
    });
    void emitTournamentChanged(id, "result_submitted");
    return NextResponse.json({ ok: true });
  }

  // 4. Opponent confirms pending submission
  if (action === "confirm_result") {
    if (!isPlayer) return NextResponse.json({ error: "Only assigned players can confirm." }, { status: 403 });
    const sub = match.pendingSubmission;
    if (!sub || match.status !== "awaiting_confirmation") {
      return NextResponse.json({ error: "No pending submission to confirm." }, { status: 400 });
    }
    if (sub.confirmedByUids.includes(user.uid)) {
      return NextResponse.json({ ok: true, alreadyConfirmed: true });
    }
    const nextConfirmed = Array.from(new Set([...sub.confirmedByUids, user.uid]));
    if (nextConfirmed.length >= match.playerIds.length) {
      await applyMatchResultAndAdvance({
        tournamentId: id,
        matchId,
        winnerIds: sub.winnerIds,
        isDraw: sub.isDraw,
        scores: sub.scores,
        verificationSource: "mutual_agreement",
        endReason: "Confirmed by all match players",
        actorUid: user.uid,
        actorName: displayName,
      });
    } else {
      await mRef.update({
        "pendingSubmission.confirmedByUids": nextConfirmed,
        updatedAt: now,
      });
      void emitTournamentChanged(id, "result_confirmed_partial");
    }
    return NextResponse.json({ ok: true });
  }

  // 5. Host actions (no-show forfeit, rematch, scheduling)
  if (isHost) {
    const parsed = MatchHostActionSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "Invalid match action" }, { status: 400 });

    if (parsed.data.action === "forfeit_player") {
      if (match.verificationSource === "engine") {
        return NextResponse.json({ error: "Cannot forfeit an already engine-verified match." }, { status: 403 });
      }
      const target = parsed.data.targetUid;
      if (!target || !match.playerIds.includes(target)) {
        return NextResponse.json({ error: "Select a valid player to forfeit." }, { status: 400 });
      }
      const winners = match.playerIds.filter((u) => u !== target);
      await applyMatchResultAndAdvance({
        tournamentId: id,
        matchId,
        winnerIds: winners,
        isDraw: false,
        scores: {},
        verificationSource: "timeout",
        endReason: parsed.data.reason || "No-show / forfeit by host ruling",
        actorUid: user.uid,
        actorName: displayName,
        allowOverrideManual: false,
      });
      return NextResponse.json({ ok: true });
    }

    if (parsed.data.action === "rematch") {
      if (match.verificationSource === "engine") {
        return NextResponse.json({ error: "Engine-verified results cannot be erased." }, { status: 403 });
      }
      await mRef.update({
        status: "scheduled",
        winnerIds: [],
        isDraw: false,
        scores: {},
        roomCode: null,
        sessionId: null,
        pendingSubmission: null,
        verificationSource: "none",
        endReason: null,
        updatedAt: now,
      });
      await appendAuditLog({
        tournamentId: id,
        actorUid: user.uid,
        actorName: displayName,
        action: "match_rematch",
        targetId: matchId,
        summary: `Reset ${match.label} for rematch${parsed.data.reason ? `: ${parsed.data.reason}` : ""}.`,
      });
      void emitTournamentChanged(id, "rematch");
      return NextResponse.json({ ok: true });
    }

    if (parsed.data.action === "set_deadline" && parsed.data.deadlineAt) {
      await mRef.update({ deadlineAt: parsed.data.deadlineAt, updatedAt: now });
      void emitTournamentChanged(id, "schedule_updated");
      return NextResponse.json({ ok: true });
    }

    if (parsed.data.action === "set_schedule" && parsed.data.scheduledAt) {
      await mRef.update({ scheduledAt: parsed.data.scheduledAt, updatedAt: now });
      void emitTournamentChanged(id, "schedule_updated");
      return NextResponse.json({ ok: true });
    }
  }

  return NextResponse.json({ error: "Not authorized for this match action." }, { status: 403 });
}
