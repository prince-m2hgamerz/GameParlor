import { NextRequest, NextResponse } from "next/server";
import { getFirebaseAdmin, verifyBearerToken } from "@/lib/firebase/admin";
import { COLLECTIONS } from "@/lib/firebase/collections";
import { SubmitLeaderboardRunSchema } from "@/lib/tournaments/schemas";
import { recomputeStandings } from "@/lib/tournaments/engine";
import {
  appendAuditLog,
  emitTournamentChanged,
  getUserDisplayName,
} from "@/lib/tournaments/server-service";
import type { TournamentParticipantRecord, TournamentRecord, TournamentStandingRecord } from "@/lib/tournaments/types";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const user = await verifyBearerToken(req.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const admin = getFirebaseAdmin();
  if (!admin) return NextResponse.json({ error: "Database not configured" }, { status: 503 });

  const parsed = SubmitLeaderboardRunSchema.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid score/time" }, { status: 400 });

  const tRef = admin.db.collection(COLLECTIONS.tournaments).doc(id);
  const pRef = admin.db.collection(COLLECTIONS.tournamentParticipants).doc(`${id}_${user.uid}`);
  const [tSnap, pSnap] = await Promise.all([tRef.get(), pRef.get()]);
  if (!tSnap.exists) return NextResponse.json({ error: "Tournament not found" }, { status: 404 });
  const t = { id: tSnap.id, ...tSnap.data() } as TournamentRecord;

  if (t.format !== "time_based_leaderboard") {
    return NextResponse.json({ error: "This endpoint is only for leaderboard tournaments." }, { status: 400 });
  }
  if (t.status !== "live") {
    return NextResponse.json({ error: "Leaderboard submissions are only accepted while live." }, { status: 400 });
  }
  if (!pSnap.exists || pSnap.data()?.status !== "approved") {
    return NextResponse.json({ error: "You must be an approved participant to submit runs." }, { status: 403 });
  }

  const p = pSnap.data() as TournamentParticipantRecord;
  const isAsc = (t.scoring.metric || "time_asc") === "time_asc";
  const improved =
    p.bestMetric === null ||
    p.bestMetric === undefined ||
    (isAsc ? parsed.data.metricValue < p.bestMetric : parsed.data.metricValue > p.bestMetric);

  if (improved) {
    await pRef.update({
      bestMetric: parsed.data.metricValue,
      bestTiebreaker: parsed.data.tiebreakerValue ?? 0,
      submissionEvidenceUrl: parsed.data.evidenceUrl || null,
      updatedAt: Date.now(),
    });
  }

  // Recompute rankings immediately
  const [allPartsSnap, existingSnap] = await Promise.all([
    admin.db.collection(COLLECTIONS.tournamentParticipants).where("tournamentId", "==", id).get(),
    admin.db.collection(COLLECTIONS.tournamentStandings).where("tournamentId", "==", id).get(),
  ]);
  const parts = allPartsSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as TournamentParticipantRecord);
  const existing = existingSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as TournamentStandingRecord);

  const standings = recomputeStandings({
    tournamentId: id,
    format: t.format,
    participants: parts,
    matches: [],
    scoring: t.scoring,
    existingStandings: existing,
  });

  const batch = admin.db.batch();
  for (const s of standings) batch.set(admin.db.collection(COLLECTIONS.tournamentStandings).doc(s.id), s);
  batch.update(tRef, { updatedAt: Date.now(), revision: (t.revision || 0) + 1 });
  await batch.commit();

  const { displayName } = await getUserDisplayName(user.uid, p.displayName);
  await appendAuditLog({
    tournamentId: id,
    actorUid: user.uid,
    actorName: displayName,
    action: "leaderboard_run_submitted",
    summary: `${displayName} posted ${parsed.data.metricValue}${isAsc ? "s" : " pts"}${improved ? " (new personal best)" : ""}.`,
  });

  void emitTournamentChanged(id, "leaderboard_updated");
  return NextResponse.json({ ok: true, improved, standings });
}
