import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getFirebaseAdmin, verifyBearerToken } from "@/lib/firebase/admin";
import { COLLECTIONS } from "@/lib/firebase/collections";
import { DisputeEvidenceSchema, OpenDisputeSchema, ResolveDisputeSchema } from "@/lib/tournaments/schemas";
import {
  appendAuditLog,
  applyMatchResultAndAdvance,
  emitTournamentChanged,
  getUserDisplayName,
  notifyMany,
  upsertHostProfileDelta,
} from "@/lib/tournaments/server-service";
import type { TournamentDisputeRecord, TournamentMatchRecord, TournamentRecord } from "@/lib/tournaments/types";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const user = await verifyBearerToken(req.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const admin = getFirebaseAdmin();
  if (!admin) return NextResponse.json({ error: "Database not configured" }, { status: 503 });

  const body = await req.json();
  const action = String(body.action || "open");
  const { displayName } = await getUserDisplayName(user.uid, "Player");
  const now = Date.now();

  const tSnap = await admin.db.collection(COLLECTIONS.tournaments).doc(id).get();
  if (!tSnap.exists) return NextResponse.json({ error: "Tournament not found" }, { status: 404 });
  const tournament = { id: tSnap.id, ...tSnap.data() } as TournamentRecord;

  if (action === "open") {
    const parsed = OpenDisputeSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid dispute" }, { status: 400 });

    const mRef = admin.db.collection(COLLECTIONS.tournamentMatches).doc(parsed.data.matchId);
    const mSnap = await mRef.get();
    if (!mSnap.exists) return NextResponse.json({ error: "Match not found" }, { status: 404 });
    const match = { id: mSnap.id, ...mSnap.data() } as TournamentMatchRecord;
    if (match.tournamentId !== id) return NextResponse.json({ error: "Match mismatch" }, { status: 400 });
    if (!match.playerIds.includes(user.uid)) {
      return NextResponse.json({ error: "Only match participants can open a dispute." }, { status: 403 });
    }
    if (match.verificationSource === "engine") {
      return NextResponse.json(
        { error: "Engine-verified results cannot be disputed via manual review." },
        { status: 400 }
      );
    }

    const involvesHost = match.playerIds.includes(tournament.hostUid);
    const dispId = `dsp_${crypto.randomBytes(5).toString("hex")}`;
    const record: TournamentDisputeRecord = {
      id: dispId,
      tournamentId: id,
      matchId: match.id,
      hostUid: tournament.hostUid,
      matchPlayerIds: match.playerIds,
      involvesHost,
      openedByUid: user.uid,
      openedByName: displayName,
      reason: parsed.data.reason,
      status: "open",
      evidence: [
        {
          uid: user.uid,
          name: displayName,
          text: parsed.data.evidenceText || parsed.data.reason,
          evidenceUrl: parsed.data.evidenceUrl || null,
          createdAt: now,
        },
      ],
      createdAt: now,
    };

    await admin.db.collection(COLLECTIONS.tournamentDisputes).doc(dispId).set(record);
    await mRef.update({ status: "disputed", disputeId: dispId, updatedAt: now });

    await appendAuditLog({
      tournamentId: id,
      actorUid: user.uid,
      actorName: displayName,
      action: "dispute_opened",
      targetId: dispId,
      summary: `${displayName} disputed ${match.label}${involvesHost ? " (host involved — mutual agreement required)" : ""}: ${parsed.data.reason}`,
    });

    await notifyMany([...match.playerIds, tournament.hostUid], {
      type: "dispute",
      title: `Dispute opened — ${match.label}`,
      body: involvesHost
        ? "Host is a match participant and cannot decide this case — players must agree."
        : parsed.data.reason.slice(0, 140),
      tournamentId: id,
      matchId: match.id,
      href: `/tournaments/${id}`,
    });
    void emitTournamentChanged(id, "dispute_opened");
    return NextResponse.json({ ok: true, id: dispId, dispute: record });
  }

  if (action === "add_evidence") {
    const disputeId = String(body.disputeId || "");
    const parsed = DisputeEvidenceSchema.safeParse(body);
    if (!parsed.success || !disputeId) return NextResponse.json({ error: "Invalid evidence" }, { status: 400 });

    const dRef = admin.db.collection(COLLECTIONS.tournamentDisputes).doc(disputeId);
    const dSnap = await dRef.get();
    if (!dSnap.exists) return NextResponse.json({ error: "Dispute not found" }, { status: 404 });
    const disp = dSnap.data() as TournamentDisputeRecord;
    if (disp.status !== "open") return NextResponse.json({ error: "Dispute already closed." }, { status: 400 });
    if (!disp.matchPlayerIds.includes(user.uid) && user.uid !== disp.hostUid) {
      return NextResponse.json({ error: "Not authorized to attach evidence." }, { status: 403 });
    }

    const nextEvidence = [
      ...(disp.evidence || []),
      { uid: user.uid, name: displayName, text: parsed.data.text, evidenceUrl: parsed.data.evidenceUrl || null, createdAt: now },
    ];
    await dRef.update({ evidence: nextEvidence });
    void emitTournamentChanged(id, "dispute_updated");
    return NextResponse.json({ ok: true });
  }

  if (action === "resolve") {
    const disputeId = String(body.disputeId || "");
    const parsed = ResolveDisputeSchema.safeParse({
      ...body,
      action: body.resolveMode || body.mode || "host_decide",
    });
    if (!parsed.success || !disputeId) {
      return NextResponse.json({ error: parsed.error?.issues[0]?.message || "Invalid resolution" }, { status: 400 });
    }

    const dRef = admin.db.collection(COLLECTIONS.tournamentDisputes).doc(disputeId);
    const dSnap = await dRef.get();
    if (!dSnap.exists) return NextResponse.json({ error: "Dispute not found" }, { status: 404 });
    const disp = dSnap.data() as TournamentDisputeRecord;
    if (disp.status !== "open") return NextResponse.json({ error: "Dispute already resolved." }, { status: 400 });

    if (parsed.data.action === "host_decide") {
      if (user.uid !== disp.hostUid) {
        return NextResponse.json({ error: "Only the tournament host can issue a host ruling." }, { status: 403 });
      }
      // CRITICAL SELF-CONFLICT PROTECTION (Prompt Section 8)
      if (disp.involvesHost || disp.matchPlayerIds.includes(user.uid)) {
        return NextResponse.json(
          {
            error:
              "Conflict of interest: a host cannot decide a dispute involving themselves. Use mutual agreement or verified engine match logs.",
          },
          { status: 403 }
        );
      }

      await dRef.update({
        status: "resolved",
        resolutionReason: parsed.data.resolutionReason,
        resolvedByUid: user.uid,
        resolvedWinnerIds: parsed.data.isDraw ? [] : parsed.data.winnerIds,
        resolvedIsDraw: parsed.data.isDraw,
        resolvedAt: now,
      });

      await applyMatchResultAndAdvance({
        tournamentId: id,
        matchId: disp.matchId,
        winnerIds: parsed.data.winnerIds,
        isDraw: parsed.data.isDraw,
        scores: parsed.data.scores,
        verificationSource: "host_ruling",
        endReason: `Host ruling: ${parsed.data.resolutionReason}`,
        actorUid: user.uid,
        actorName: displayName,
        allowOverrideManual: true,
      });

      await upsertHostProfileDelta(tournament.hostUid, tournament.hostName, { disputesResolved: 1 });
      await appendAuditLog({
        tournamentId: id,
        actorUid: user.uid,
        actorName: displayName,
        action: "dispute_resolved_host",
        targetId: disputeId,
        summary: `Host ruled on dispute: ${parsed.data.resolutionReason}`,
      });
      await notifyMany(disp.matchPlayerIds, {
        type: "dispute",
        title: `Dispute resolved — ${tournament.title}`,
        body: parsed.data.resolutionReason.slice(0, 140),
        tournamentId: id,
        matchId: disp.matchId,
        href: `/tournaments/${id}`,
      });
      return NextResponse.json({ ok: true });
    }

    if (parsed.data.action === "mutual_agree") {
      if (!disp.matchPlayerIds.includes(user.uid)) {
        return NextResponse.json({ error: "Only match players can mutually settle." }, { status: 403 });
      }
      // Simple two-step mutual resolution: opposing player concedes or both agree via match submission
      const isOpener = user.uid === disp.openedByUid;
      if (isOpener) {
        await dRef.update({
          status: "mutual_resolved",
          resolutionReason: `Withdrawn / settled by ${displayName}: ${parsed.data.resolutionReason}`,
          resolvedByUid: user.uid,
          resolvedWinnerIds: parsed.data.isDraw ? [] : parsed.data.winnerIds,
          resolvedIsDraw: parsed.data.isDraw,
          resolvedAt: now,
        });
        await applyMatchResultAndAdvance({
          tournamentId: id,
          matchId: disp.matchId,
          winnerIds: parsed.data.winnerIds,
          isDraw: parsed.data.isDraw,
          scores: parsed.data.scores,
          verificationSource: "mutual_agreement",
          endReason: `Mutual agreement: ${parsed.data.resolutionReason}`,
          actorUid: user.uid,
          actorName: displayName,
          allowOverrideManual: true,
        });
        return NextResponse.json({ ok: true });
      }
      // Non-opener proposes settlement back to awaiting_confirmation on match
      await admin.db.collection(COLLECTIONS.tournamentMatches).doc(disp.matchId).update({
        status: "awaiting_confirmation",
        pendingSubmission: {
          submittedByUid: user.uid,
          winnerIds: parsed.data.isDraw ? [] : parsed.data.winnerIds,
          scores: parsed.data.scores,
          isDraw: parsed.data.isDraw,
          notes: parsed.data.resolutionReason,
          submittedAt: now,
          confirmedByUids: [user.uid],
        },
        updatedAt: now,
      });
      await notifyMany(disp.matchPlayerIds.filter((u) => u !== user.uid), {
        type: "dispute",
        title: `Settlement proposed — ${tournament.title}`,
        body: `${displayName} proposed a result. Confirm to close dispute.`,
        tournamentId: id,
        matchId: disp.matchId,
        href: `/tournaments/${id}`,
      });
      void emitTournamentChanged(id, "dispute_settlement_proposed");
      return NextResponse.json({ ok: true, awaitingOtherPlayer: true });
    }
  }

  return NextResponse.json({ error: "Unsupported dispute action" }, { status: 400 });
}
