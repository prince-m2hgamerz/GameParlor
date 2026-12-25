import { NextRequest, NextResponse } from "next/server";
import { getFirebaseAdmin, verifyBearerToken } from "@/lib/firebase/admin";
import { COLLECTIONS } from "@/lib/firebase/collections";
import { JoinTournamentSchema } from "@/lib/tournaments/schemas";
import {
  appendAuditLog,
  emitTournamentChanged,
  getUserDisplayName,
  sendNotification,
} from "@/lib/tournaments/server-service";
import type { TournamentInvitationRecord, TournamentParticipantRecord, TournamentRecord } from "@/lib/tournaments/types";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const user = await verifyBearerToken(req.headers.get("authorization"));
  if (!user || user.isAnonymous) {
    return NextResponse.json(
      { error: "Sign in with a registered player account to join tournaments." },
      { status: 401 }
    );
  }
  const admin = getFirebaseAdmin();
  if (!admin) return NextResponse.json({ error: "Server database not configured" }, { status: 503 });

  let rawBody = {};
  try {
    rawBody = await req.json();
  } catch {
    rawBody = {};
  }
  const parsed = JoinTournamentSchema.safeParse(rawBody);
  const inviteCode = parsed.success ? (parsed.data.inviteCode?.toUpperCase() || "") : "";
  const teamName = parsed.success ? (parsed.data.teamName || null) : null;

  const { displayName, username } = await getUserDisplayName(user.uid, user.email?.split("@")[0] || "Player");
  const tRef = admin.db.collection(COLLECTIONS.tournaments).doc(id);
  const partRef = admin.db.collection(COLLECTIONS.tournamentParticipants).doc(`${id}_${user.uid}`);

  try {
    const out: { status: "approved" | "pending"; title: string; hostUid: string } = {
      status: "approved",
      title: "",
      hostUid: "",
    };

    await admin.db.runTransaction(async (tx) => {
      const snap = await tx.get(tRef);
      if (!snap.exists) throw new Error("Tournament not found");
      const data = snap.data() as TournamentRecord;
      out.title = data.title;
      out.hostUid = data.hostUid;

      if (data.status !== "open") throw new Error("Registration is not currently open.");
      const now = Date.now();
      if (data.registrationClosesAt && now > data.registrationClosesAt && data.status === "open") {
        throw new Error("Registration deadline has passed.");
      }

      const list = Array.isArray(data.participantUids) ? [...data.participantUids] : [];
      if (list.includes(user.uid)) {
        const existingPart = await tx.get(partRef);
        if (existingPart.exists && existingPart.data()?.status !== "withdrawn") {
          return;
        }
      }
      if (list.length >= data.maxPlayers) throw new Error("Tournament is full.");

      // Verify invitation code for private tournaments
      if (data.visibility === "private" && data.hostUid !== user.uid) {
        if (!inviteCode) throw new Error("An invitation code is required to join this private tournament.");
        if (data.inviteCode && inviteCode === data.inviteCode.toUpperCase()) {
          // Matches master tournament code
        } else {
          const invSnap = await admin.db
            .collection(COLLECTIONS.tournamentInvitations)
            .where("tournamentId", "==", id)
            .where("code", "==", inviteCode)
            .limit(1)
            .get();
          if (invSnap.empty) throw new Error("Invalid invitation code.");
          const inv = invSnap.docs[0].data() as TournamentInvitationRecord;
          if (!inv.active) throw new Error("Invitation code has been deactivated.");
          if (inv.expiresAt && now > inv.expiresAt) throw new Error("Invitation code has expired.");
          if (inv.maxUses && inv.usesCount >= inv.maxUses) throw new Error("Invitation code usage limit reached.");
          tx.update(invSnap.docs[0].ref, { usesCount: inv.usesCount + 1 });
        }
      }

      out.status = data.approvalMode === "host" && data.hostUid !== user.uid ? "pending" : "approved";
      if (!list.includes(user.uid)) list.push(user.uid);

      const partDoc: TournamentParticipantRecord = {
        id: `${id}_${user.uid}`,
        tournamentId: id,
        uid: user.uid,
        displayName,
        username,
        teamName,
        status: out.status,
        seed: list.length,
        checkedIn: false,
        lossesCount: 0,
        joinedAt: now,
        updatedAt: now,
      };
      tx.set(partRef, partDoc);
      tx.update(tRef, {
        participantUids: list,
        participantsCount: list.length,
        approvedCount: (data.approvedCount || 0) + (out.status === "approved" ? 1 : 0),
        updatedAt: now,
        revision: (data.revision || 0) + 1,
      });
    });

    await appendAuditLog({
      tournamentId: id,
      actorUid: user.uid,
      actorName: displayName,
      action: out.status === "approved" ? "player_joined" : "player_requested_join",
      summary: `${displayName} ${out.status === "approved" ? "registered" : "requested to join"}.`,
    });

    await sendNotification(user.uid, {
      type: "registration",
      title: out.status === "approved" ? `Registered for ${out.title}` : `Pending approval — ${out.title}`,
      body: out.status === "approved" ? "You're in! Watch for bracket release." : "The host will review your registration shortly.",
      tournamentId: id,
      href: `/tournaments/${id}`,
    });

    if (out.hostUid && out.hostUid !== user.uid) {
      await sendNotification(out.hostUid, {
        type: "registration",
        title: `${displayName} joined ${out.title}`,
        body: out.status === "pending" ? "Approval needed in Host Dashboard." : "New player registered.",
        tournamentId: id,
        href: `/tournaments/${id}/host`,
      });
    }

    void emitTournamentChanged(id, "participant_joined");
    return NextResponse.json({ ok: true, status: out.status });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not register" },
      { status: 400 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const user = await verifyBearerToken(req.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const admin = getFirebaseAdmin();
  if (!admin) return NextResponse.json({ error: "Database not configured" }, { status: 503 });

  const tRef = admin.db.collection(COLLECTIONS.tournaments).doc(id);
  const partRef = admin.db.collection(COLLECTIONS.tournamentParticipants).doc(`${id}_${user.uid}`);

  try {
    await admin.db.runTransaction(async (tx) => {
      const [tSnap, pSnap] = await Promise.all([tx.get(tRef), tx.get(partRef)]);
      if (!tSnap.exists) throw new Error("Tournament not found");
      const data = tSnap.data() as TournamentRecord;
      if (data.status === "live" || data.status === "completed") {
        throw new Error("Cannot withdraw after tournament has started. Ask the host to forfeit.");
      }
      if (!pSnap.exists) return;
      const pData = pSnap.data() as TournamentParticipantRecord;
      const nextList = (data.participantUids || []).filter((u) => u !== user.uid);
      tx.delete(partRef);
      tx.update(tRef, {
        participantUids: nextList,
        participantsCount: nextList.length,
        approvedCount: Math.max(0, (data.approvedCount || 0) - (pData.status === "approved" ? 1 : 0)),
        updatedAt: Date.now(),
        revision: (data.revision || 0) + 1,
      });
    });
    const { displayName } = await getUserDisplayName(user.uid, "Player");
    await appendAuditLog({
      tournamentId: id,
      actorUid: user.uid,
      actorName: displayName,
      action: "player_withdrew",
      summary: `${displayName} withdrew from registration.`,
    });
    void emitTournamentChanged(id, "participant_left");
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Could not leave tournament" }, { status: 400 });
  }
}
