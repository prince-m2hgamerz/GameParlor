import { NextRequest, NextResponse } from "next/server";
import { getFirebaseAdmin } from "@/lib/firebase/admin";
import { COLLECTIONS } from "@/lib/firebase/collections";
import type { TournamentInvitationRecord } from "@/lib/tournaments/types";

export async function GET(req: NextRequest) {
  const code = new URL(req.url).searchParams.get("code")?.trim().toUpperCase() || "";
  if (!/^[A-Z0-9]{4,16}$/.test(code)) {
    return NextResponse.json({ error: "Enter a valid invite code." }, { status: 400 });
  }
  const admin = getFirebaseAdmin();
  if (!admin) return NextResponse.json({ error: "Database not configured" }, { status: 503 });

  const invSnap = await admin.db
    .collection(COLLECTIONS.tournamentInvitations)
    .where("code", "==", code)
    .limit(1)
    .get();
  if (!invSnap.empty) {
    const inv = invSnap.docs[0].data() as TournamentInvitationRecord;
    if (!inv.active) return NextResponse.json({ error: "Invite code is inactive." }, { status: 404 });
    return NextResponse.json({ ok: true, tournamentId: inv.tournamentId, code });
  }

  const tSnap = await admin.db
    .collection(COLLECTIONS.tournaments)
    .where("inviteCode", "==", code)
    .limit(1)
    .get();
  if (!tSnap.empty) {
    return NextResponse.json({ ok: true, tournamentId: tSnap.docs[0].id, code });
  }

  return NextResponse.json({ error: "No tournament found for that code." }, { status: 404 });
}
