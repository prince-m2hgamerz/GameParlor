import { NextRequest, NextResponse } from "next/server";
import { getFirebaseAdmin } from "@/lib/firebase/admin";
import { COLLECTIONS } from "@/lib/firebase/collections";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const admin = getFirebaseAdmin();
  if (!admin) {
    return NextResponse.json({ configured: false, match: null, moves: [] }, { status: 404 });
  }
  try {
    const resultSnap = await admin.db.collection(COLLECTIONS.gameResults).doc(id).get();
    if (!resultSnap.exists) {
      return NextResponse.json({ error: "Match not found" }, { status: 404 });
    }
    const movesSnap = await admin.db
      .collection(COLLECTIONS.gameMoves)
      .doc(id)
      .collection("moves")
      .orderBy("seq", "asc")
      .get();

    return NextResponse.json({
      configured: true,
      match: { id: resultSnap.id, ...resultSnap.data() },
      moves: movesSnap.docs.map((d) => d.data()),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load match" },
      { status: 500 }
    );
  }
}
