import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getFirebaseAdmin, verifyBearerToken } from "@/lib/firebase/admin";
import { COLLECTIONS } from "@/lib/firebase/collections";
import { CreateInviteSchema } from "@/lib/tournaments/schemas";
import { appendAuditLog, generateInviteCode, getUserDisplayName } from "@/lib/tournaments/server-service";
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

  const tSnap = await admin.db.collection(COLLECTIONS.tournaments).doc(id).get();
  if (!tSnap.exists) return NextResponse.json({ error: "Tournament not found" }, { status: 404 });
  const t = tSnap.data() as TournamentRecord;
  if (t.hostUid !== user.uid) return NextResponse.json({ error: "Only the host can manage invitations." }, { status: 403 });

  const body = await req.json();
  if (body.action === "revoke" && body.invitationId) {
    await admin.db.collection(COLLECTIONS.tournamentInvitations).doc(String(body.invitationId)).update({ active: false });
    return NextResponse.json({ ok: true });
  }

  const parsed = CreateInviteSchema.safeParse(body);
  const code = generateInviteCode(7);
  const now = Date.now();
  const invId = `inv_${crypto.randomBytes(5).toString("hex")}`;
  const doc = {
    id: invId,
    tournamentId: id,
    code,
    createdByUid: user.uid,
    expiresAt: parsed.success && parsed.data.expiresInHours ? now + parsed.data.expiresInHours * 3_600_000 : null,
    maxUses: parsed.success && parsed.data.maxUses ? parsed.data.maxUses : null,
    usesCount: 0,
    active: true,
    createdAt: now,
  };
  await admin.db.collection(COLLECTIONS.tournamentInvitations).doc(invId).set(doc);
  const { displayName } = await getUserDisplayName(user.uid, t.hostName);
  await appendAuditLog({
    tournamentId: id,
    actorUid: user.uid,
    actorName: displayName,
    action: "invite_created",
    summary: `Generated new invitation link/code (${code}).`,
  });
  return NextResponse.json({ ok: true, invitation: doc });
}
