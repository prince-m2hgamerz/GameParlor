import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getFirebaseAdmin, verifyBearerToken } from "@/lib/firebase/admin";
import { COLLECTIONS } from "@/lib/firebase/collections";
import { AnnouncementSchema } from "@/lib/tournaments/schemas";
import {
  appendAuditLog,
  emitTournamentChanged,
  getUserDisplayName,
  notifyMany,
} from "@/lib/tournaments/server-service";
import type { TournamentRecord } from "@/lib/tournaments/types";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const user = await verifyBearerToken(req.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const admin = getFirebaseAdmin();
  if (!admin) return NextResponse.json({ error: "Database not configured" }, { status: 503 });

  const parsed = AnnouncementSchema.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid announcement" }, { status: 400 });

  const tSnap = await admin.db.collection(COLLECTIONS.tournaments).doc(id).get();
  if (!tSnap.exists) return NextResponse.json({ error: "Tournament not found" }, { status: 404 });
  const t = tSnap.data() as TournamentRecord;
  if (t.hostUid !== user.uid) return NextResponse.json({ error: "Only the host can post announcements." }, { status: 403 });

  const { displayName } = await getUserDisplayName(user.uid, t.hostName);
  const annId = `ann_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;
  await admin.db.collection(COLLECTIONS.tournamentAnnouncements).doc(annId).set({
    id: annId,
    tournamentId: id,
    authorUid: user.uid,
    authorName: displayName,
    ...parsed.data,
    createdAt: Date.now(),
  });

  await notifyMany(t.participantUids || [], {
    type: "announcement",
    title: `${t.title}: ${parsed.data.title}`,
    body: parsed.data.message.slice(0, 140),
    tournamentId: id,
    href: `/tournaments/${id}`,
  });

  await appendAuditLog({
    tournamentId: id,
    actorUid: user.uid,
    actorName: displayName,
    action: "announcement_posted",
    summary: parsed.data.title,
  });

  void emitTournamentChanged(id, "announcement");
  return NextResponse.json({ ok: true, id: annId });
}
