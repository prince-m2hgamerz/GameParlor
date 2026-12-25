import { NextRequest, NextResponse } from "next/server";
import { getFirebaseAdmin, verifyBearerToken } from "@/lib/firebase/admin";
import { COLLECTIONS } from "@/lib/firebase/collections";
import { ProfileUpdateSchema } from "@/lib/validation/schemas";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const admin = getFirebaseAdmin();
  if (!admin) {
    return NextResponse.json({ configured: false, profile: null, stats: [] });
  }
  try {
    // Allow lookup by uid or username
    let docSnap = await admin.db.collection(COLLECTIONS.userProfiles).doc(id).get();
    if (!docSnap.exists) {
      const q = await admin.db
        .collection(COLLECTIONS.userProfiles)
        .where("username", "==", id.toLowerCase())
        .limit(1)
        .get();
      if (!q.empty) docSnap = q.docs[0];
    }
    if (!docSnap.exists) {
      return NextResponse.json({ configured: true, profile: null, stats: [] }, { status: 404 });
    }
    const profile = docSnap.data()!;
    const statsSnap = await admin.db
      .collection(COLLECTIONS.playerStatistics)
      .doc(docSnap.id)
      .collection("games")
      .get();
    const achSnap = await admin.db
      .collection(COLLECTIONS.userAchievements)
      .doc(docSnap.id)
      .collection("earned")
      .get();

    return NextResponse.json({
      configured: true,
      profile,
      stats: statsSnap.docs.map((d) => d.data()),
      achievements: achSnap.docs.map((d) => d.data()),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lookup failed" },
      { status: 500 }
    );
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const user = await verifyBearerToken(req.headers.get("authorization"));
  if (!user || user.uid !== id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const admin = getFirebaseAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Server database not configured" }, { status: 503 });
  }
  const body = await req.json();
  const parsed = ProfileUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid input" }, { status: 400 });
  }
  await admin.db
    .collection(COLLECTIONS.userProfiles)
    .doc(id)
    .set({ ...parsed.data, updatedAt: new Date() }, { merge: true });
  return NextResponse.json({ ok: true });
}
