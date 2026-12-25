import { NextRequest, NextResponse } from "next/server";
import { getFirebaseAdmin, verifyBearerToken } from "@/lib/firebase/admin";
import { COLLECTIONS } from "@/lib/firebase/collections";
import { UpdateTournamentSchema } from "@/lib/tournaments/schemas";
import {
  appendAuditLog,
  emitTournamentChanged,
  fetchTournamentSnapshot,
  getUserDisplayName,
} from "@/lib/tournaments/server-service";
import type { TournamentDisputeRecord, TournamentInvitationRecord, TournamentRecord } from "@/lib/tournaments/types";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const admin = getFirebaseAdmin();
  if (!admin) return NextResponse.json({ error: "Database not configured" }, { status: 503 });

  const viewer = await verifyBearerToken(req.headers.get("authorization"));
  const inviteCodeParam = new URL(req.url).searchParams.get("code")?.trim().toUpperCase() || "";

  const snap = await fetchTournamentSnapshot(id);
  if (!snap) return NextResponse.json({ error: "Tournament not found" }, { status: 404 });

  const { tournament } = snap;
  const isHost = Boolean(viewer && viewer.uid === tournament.hostUid);
  const isParticipant = Boolean(viewer && tournament.participantUids?.includes(viewer.uid));
  const codeValid = Boolean(
    inviteCodeParam && tournament.inviteCode && inviteCodeParam === tournament.inviteCode.toUpperCase()
  );

  // Private or draft visibility protection
  if (tournament.status === "draft" && !isHost) {
    return NextResponse.json({ error: "This tournament is still a draft." }, { status: 403 });
  }
  if (tournament.visibility === "private" && !isHost && !isParticipant && !codeValid) {
    return NextResponse.json(
      { error: "Private tournament — enter a valid invitation code to view and join.", needsInviteCode: true },
      { status: 403 }
    );
  }

  // Disputes visible only to host and match participants involved
  let disputes: TournamentDisputeRecord[] = [];
  if (viewer) {
    const dSnap = await admin.db
      .collection(COLLECTIONS.tournamentDisputes)
      .where("tournamentId", "==", id)
      .get();
    disputes = dSnap.docs
      .map((d) => ({ id: d.id, ...d.data() }) as TournamentDisputeRecord)
      .filter((d) => isHost || d.matchPlayerIds.includes(viewer.uid))
      .sort((a, b) => b.createdAt - a.createdAt);
  }

  // Invitations visible only to host
  let invitations: TournamentInvitationRecord[] = [];
  if (isHost) {
    const iSnap = await admin.db
      .collection(COLLECTIONS.tournamentInvitations)
      .where("tournamentId", "==", id)
      .get();
    invitations = iSnap.docs
      .map((d) => ({ id: d.id, ...d.data() }) as TournamentInvitationRecord)
      .sort((a, b) => b.createdAt - a.createdAt);
  }

  return NextResponse.json({
    ...snap,
    tournament: {
      ...tournament,
      inviteCode: isHost ? tournament.inviteCode : undefined,
    },
    disputes,
    invitations,
    viewerRole: isHost ? "host" : isParticipant ? "participant" : viewer ? "player" : "guest",
  });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const user = await verifyBearerToken(req.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const admin = getFirebaseAdmin();
  if (!admin) return NextResponse.json({ error: "Database not configured" }, { status: 503 });

  const body = await req.json();
  const parsed = UpdateTournamentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid update" }, { status: 400 });
  }

  const ref = admin.db.collection(COLLECTIONS.tournaments).doc(id);
  const snap = await ref.get();
  if (!snap.exists) return NextResponse.json({ error: "Tournament not found" }, { status: 404 });
  const cur = snap.data() as TournamentRecord;
  if (cur.hostUid !== user.uid) {
    return NextResponse.json({ error: "Only the tournament host can edit settings." }, { status: 403 });
  }
  if (cur.status === "completed" || cur.status === "cancelled") {
    return NextResponse.json({ error: "Completed or cancelled tournaments cannot be edited." }, { status: 400 });
  }

  // Prevent silently changing rules or player caps once live
  const update: Record<string, unknown> = { updatedAt: Date.now(), revision: (cur.revision || 0) + 1 };
  const d = parsed.data;

  if (d.title !== undefined) update.title = d.title;
  if (d.description !== undefined) update.description = d.description;
  if (d.coverUrl !== undefined) update.coverUrl = d.coverUrl;
  if (d.prizeDescription !== undefined) update.prizeDescription = d.prizeDescription;

  if (!cur.rulesLocked) {
    if (d.rules !== undefined) update.rules = d.rules;
    if (d.visibility !== undefined) update.visibility = d.visibility;
    if (d.approvalMode !== undefined) update.approvalMode = d.approvalMode;
    if (d.minPlayers !== undefined) update.minPlayers = d.minPlayers;
    if (d.maxPlayers !== undefined) update.maxPlayers = d.maxPlayers;
    if (d.registrationOpensAt !== undefined) update.registrationOpensAt = d.registrationOpensAt;
    if (d.registrationClosesAt !== undefined) update.registrationClosesAt = d.registrationClosesAt;
    if (d.startsAt !== undefined) update.startsAt = d.startsAt;
    if (d.matchDurationMinutes !== undefined) update.matchDurationMinutes = d.matchDurationMinutes;
    if (d.checkInMinutes !== undefined) update.checkInMinutes = d.checkInMinutes;
  } else if (d.rules !== undefined || d.maxPlayers !== undefined || d.minPlayers !== undefined) {
    return NextResponse.json(
      { error: "Rules and participant limits are locked once the tournament starts." },
      { status: 400 }
    );
  }

  await ref.update(update);
  const { displayName } = await getUserDisplayName(user.uid, "Host");
  await appendAuditLog({
    tournamentId: id,
    actorUid: user.uid,
    actorName: displayName,
    action: "settings_updated",
    summary: `Updated tournament fields: ${Object.keys(d).join(", ")}.`,
  });
  void emitTournamentChanged(id, "updated");
  return NextResponse.json({ ok: true });
}
