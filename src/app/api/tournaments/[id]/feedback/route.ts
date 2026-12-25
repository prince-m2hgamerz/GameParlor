import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getFirebaseAdmin, verifyBearerToken } from "@/lib/firebase/admin";
import { COLLECTIONS } from "@/lib/firebase/collections";
import { HostFeedbackSchema, ReportHostSchema } from "@/lib/tournaments/schemas";
import {
  appendAuditLog,
  getUserDisplayName,
  upsertHostProfileDelta,
} from "@/lib/tournaments/server-service";
import type { TournamentRecord } from "@/lib/tournaments/types";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const user = await verifyBearerToken(req.headers.get("authorization"));
  if (!user || user.isAnonymous) {
    return NextResponse.json({ error: "Sign in with a registered account." }, { status: 401 });
  }
  const admin = getFirebaseAdmin();
  if (!admin) return NextResponse.json({ error: "Database not configured" }, { status: 503 });

  const body = await req.json();
  const mode = String(body.mode || "feedback"); // feedback | report_host
  const tSnap = await admin.db.collection(COLLECTIONS.tournaments).doc(id).get();
  if (!tSnap.exists) return NextResponse.json({ error: "Tournament not found" }, { status: 404 });
  const t = { id: tSnap.id, ...tSnap.data() } as TournamentRecord;
  const { displayName } = await getUserDisplayName(user.uid, "Player");

  if (mode === "report_host") {
    if (user.uid === t.hostUid) {
      return NextResponse.json({ error: "Cannot report yourself." }, { status: 400 });
    }
    const parsed = ReportHostSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid report" }, { status: 400 });

    await admin.db.collection(COLLECTIONS.reports).add({
      reporterUid: user.uid,
      reportedUid: t.hostUid,
      sessionId: id,
      category: parsed.data.category,
      reason: `[Tournament: ${t.title}] ${parsed.data.reason}`,
      status: "open",
      createdAt: FieldValue.serverTimestamp(),
    });
    await upsertHostProfileDelta(t.hostUid, t.hostName, { abuseReportsCount: 1 });
    await appendAuditLog({
      tournamentId: id,
      actorUid: user.uid,
      actorName: displayName,
      action: "host_reported",
      summary: `${displayName} submitted a host-conduct report (${parsed.data.category}).`,
    });
    return NextResponse.json({ ok: true });
  }

  // Participant feedback after completion
  if (!t.participantUids?.includes(user.uid)) {
    return NextResponse.json({ error: "Only tournament participants can rate the host." }, { status: 403 });
  }
  if (user.uid === t.hostUid) {
    return NextResponse.json({ error: "Hosts cannot rate themselves." }, { status: 400 });
  }
  if (t.status !== "completed" && t.status !== "cancelled") {
    return NextResponse.json({ error: "Feedback opens once the tournament completes." }, { status: 400 });
  }

  const parsed = HostFeedbackSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid feedback" }, { status: 400 });

  const fbId = `${id}_${user.uid}`;
  const fbRef = admin.db.collection(COLLECTIONS.hostFeedback).doc(fbId);
  const existing = await fbRef.get();
  if (existing.exists) {
    return NextResponse.json({ error: "You have already submitted feedback for this tournament." }, { status: 400 });
  }

  await fbRef.set({
    id: fbId,
    tournamentId: id,
    hostUid: t.hostUid,
    fromUid: user.uid,
    fromName: displayName,
    rating: parsed.data.rating,
    comment: parsed.data.comment,
    createdAt: Date.now(),
  });
  await upsertHostProfileDelta(t.hostUid, t.hostName, {
    feedbackCount: 1,
    ratingSum: parsed.data.rating,
  });
  void crypto.randomBytes(1);
  return NextResponse.json({ ok: true });
}
