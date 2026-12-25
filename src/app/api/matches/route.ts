import { NextRequest, NextResponse } from "next/server";
import { getFirebaseAdmin } from "@/lib/firebase/admin";
import { COLLECTIONS } from "@/lib/firebase/collections";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const uid = searchParams.get("uid");
  const gameId = searchParams.get("gameId");
  const admin = getFirebaseAdmin();
  if (!admin) {
    return NextResponse.json({ matches: [], configured: false });
  }
  try {
    let ref: FirebaseFirestore.Query = admin.db
      .collection(COLLECTIONS.gameResults)
      .orderBy("endedAt", "desc")
      .limit(25);
    if (uid) {
      ref = admin.db
        .collection(COLLECTIONS.gameResults)
        .where("playerIds", "array-contains", uid)
        .orderBy("endedAt", "desc")
        .limit(25);
    } else if (gameId) {
      ref = admin.db
        .collection(COLLECTIONS.gameResults)
        .where("gameId", "==", gameId)
        .orderBy("endedAt", "desc")
        .limit(25);
    }
    const snap = await ref.get();
    return NextResponse.json({
      configured: true,
      matches: snap.docs.map((d) => ({ id: d.id, ...d.data() })),
    });
  } catch (err) {
    return NextResponse.json({
      configured: true,
      matches: [],
      error: err instanceof Error ? err.message : "Failed to load matches",
    });
  }
}
