import { NextRequest, NextResponse } from "next/server";
import { getFirebaseAdmin, verifyBearerToken } from "@/lib/firebase/admin";
import { COLLECTIONS } from "@/lib/firebase/collections";
import { HostParticipantActionSchema } from "@/lib/tournaments/schemas";
import {
  appendAuditLog,
  completeLeaderboardTournament,
  emitTournamentChanged,
  getUserDisplayName,
  notifyMany,
  sendNotification,
  upsertHostProfileDelta,
} from "@/lib/tournaments/server-service";
import type { TournamentParticipantRecord, TournamentRecord } from "@/lib/tournaments/types";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const user = await verifyBearerToken(req.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const admin = getFirebaseAdmin();
  if (!admin) return NextResponse.json({ error: "Database not configured" }, { status: 503 });

  const body = await req.json();
  const action = String(body.action || "");
  const ref = admin.db.collection(COLLECTIONS.tournaments).doc(id);
  const snap = await ref.get();
  if (!snap.exists) return NextResponse.json({ error: "Tournament not found" }, { status: 404 });
  const tournament = { id: snap.id, ...snap.data() } as TournamentRecord;

  if (tournament.hostUid !== user.uid) {
    return NextResponse.json({ error: "Only the tournament host can perform this action." }, { status: 403 });
  }
  const { displayName: hostName } = await getUserDisplayName(user.uid, tournament.hostName);
  const now = Date.now();

  if (action === "publish") {
    if (tournament.status !== "draft") return NextResponse.json({ error: "Already published" }, { status: 400 });
    await ref.update({ status: "open", updatedAt: now, revision: (tournament.revision || 0) + 1 });
    await appendAuditLog({ tournamentId: id, actorUid: user.uid, actorName: hostName, action: "tournament_published", summary: "Published draft tournament." });
    void emitTournamentChanged(id, "published");
    return NextResponse.json({ ok: true });
  }

  if (action === "pause_registration") {
    await ref.update({ status: "paused", updatedAt: now, revision: (tournament.revision || 0) + 1 });
    await appendAuditLog({ tournamentId: id, actorUid: user.uid, actorName: hostName, action: "registration_paused", summary: "Paused registrations." });
    void emitTournamentChanged(id, "paused");
    return NextResponse.json({ ok: true });
  }

  if (action === "resume_registration") {
    if (tournament.status !== "paused" && tournament.status !== "check_in") {
      return NextResponse.json({ error: "Cannot resume from current status" }, { status: 400 });
    }
    await ref.update({ status: "open", updatedAt: now, revision: (tournament.revision || 0) + 1 });
    await appendAuditLog({ tournamentId: id, actorUid: user.uid, actorName: hostName, action: "registration_resumed", summary: "Resumed registrations." });
    void emitTournamentChanged(id, "resumed");
    return NextResponse.json({ ok: true });
  }

  if (action === "open_checkin") {
    if (!["open", "paused"].includes(tournament.status)) {
      return NextResponse.json({ error: "Check-in can only open before the tournament starts." }, { status: 400 });
    }
    await ref.update({ status: "check_in", updatedAt: now, revision: (tournament.revision || 0) + 1 });
    await notifyMany(tournament.participantUids || [], {
      type: "starting_soon",
      title: `Check-in open — ${tournament.title}`,
      body: "Confirm your seat now so the host can launch brackets.",
      tournamentId: id,
      href: `/tournaments/${id}`,
    });
    await appendAuditLog({ tournamentId: id, actorUid: user.uid, actorName: hostName, action: "checkin_opened", summary: "Opened player check-in." });
    void emitTournamentChanged(id, "check_in");
    return NextResponse.json({ ok: true });
  }

  if (action === "cancel") {
    if (tournament.status === "completed" || tournament.status === "cancelled") {
      return NextResponse.json({ error: "Tournament already ended." }, { status: 400 });
    }
    const reason = String(body.reason || "Cancelled by host").trim().slice(0, 300);
    await ref.update({
      status: "cancelled",
      cancellationReason: reason,
      updatedAt: now,
      revision: (tournament.revision || 0) + 1,
    });
    await upsertHostProfileDelta(user.uid, hostName, { tournamentsCancelled: 1 });
    await notifyMany(tournament.participantUids || [], {
      type: "cancelled",
      title: `${tournament.title} cancelled`,
      body: reason,
      tournamentId: id,
      href: `/tournaments/${id}`,
    });
    await appendAuditLog({ tournamentId: id, actorUid: user.uid, actorName: hostName, action: "tournament_cancelled", summary: `Cancelled: ${reason}` });
    void emitTournamentChanged(id, "cancelled");
    return NextResponse.json({ ok: true });
  }

  if (action === "complete_leaderboard") {
    try {
      await completeLeaderboardTournament(id, user.uid, hostName);
      return NextResponse.json({ ok: true });
    } catch (err) {
      return NextResponse.json({ error: err instanceof Error ? err.message : "Could not complete" }, { status: 400 });
    }
  }

  if (action === "participant") {
    const parsed = HostParticipantActionSchema.safeParse({ ...body, action: body.participantAction || body.op || body.action });
    if (!parsed.success) return NextResponse.json({ error: "Invalid participant action" }, { status: 400 });
    const pRef = admin.db.collection(COLLECTIONS.tournamentParticipants).doc(`${id}_${parsed.data.uid}`);
    const pSnap = await pRef.get();
    if (!pSnap.exists) return NextResponse.json({ error: "Participant not found" }, { status: 404 });
    const p = pSnap.data() as TournamentParticipantRecord;

    if (parsed.data.action === "approve") {
      await pRef.update({ status: "approved", updatedAt: now });
      if (p.status !== "approved") {
        await ref.update({ approvedCount: (tournament.approvedCount || 0) + 1, updatedAt: now, revision: (tournament.revision || 0) + 1 });
      }
      await sendNotification(p.uid, { type: "registration", title: `Approved — ${tournament.title}`, body: "Your registration is confirmed.", tournamentId: id, href: `/tournaments/${id}` });
    } else if (parsed.data.action === "reject" || parsed.data.action === "kick") {
      const nextList = (tournament.participantUids || []).filter((u) => u !== p.uid);
      await pRef.update({ status: "rejected", updatedAt: now });
      await ref.update({
        participantUids: nextList,
        participantsCount: nextList.length,
        approvedCount: Math.max(0, (tournament.approvedCount || 0) - (p.status === "approved" ? 1 : 0)),
        updatedAt: now,
        revision: (tournament.revision || 0) + 1,
      });
      await sendNotification(p.uid, { type: "registration", title: `Removed — ${tournament.title}`, body: parsed.data.reason || "Removed by host.", tournamentId: id, href: `/tournaments/${id}` });
    } else if (parsed.data.action === "disqualify") {
      await pRef.update({ status: "disqualified", updatedAt: now });
      await sendNotification(p.uid, { type: "match_result", title: `Disqualified — ${tournament.title}`, body: parsed.data.reason || "Disqualified by host ruling.", tournamentId: id, href: `/tournaments/${id}` });
    } else if (parsed.data.action === "move_seed" && parsed.data.seed) {
      await pRef.update({ seed: parsed.data.seed, updatedAt: now });
    }

    await appendAuditLog({
      tournamentId: id,
      actorUid: user.uid,
      actorName: hostName,
      action: `participant_${parsed.data.action}`,
      targetId: p.uid,
      summary: `${parsed.data.action.toUpperCase()} ${p.displayName}${parsed.data.reason ? `: ${parsed.data.reason}` : ""}`,
    });
    void emitTournamentChanged(id, "participant_updated");
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
}
