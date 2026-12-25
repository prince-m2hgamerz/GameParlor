import { NextRequest, NextResponse } from "next/server";
import { getFirebaseAdmin } from "@/lib/firebase/admin";
import { COLLECTIONS } from "@/lib/firebase/collections";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const gameId = searchParams.get("gameId") || "chess";
  const period = searchParams.get("period") || "all";
  const orderField =
    period === "weekly" ? "weeklyRating" : period === "monthly" ? "monthlyRating" : "rating";

  const admin = getFirebaseAdmin();
  if (!admin) {
    return NextResponse.json({ configured: false, gameId, period, entries: [] });
  }
  try {
    const snap = await admin.db
      .collection(COLLECTIONS.gameRatings)
      .doc(gameId)
      .collection("entries")
      .orderBy(orderField, "desc")
      .limit(50)
      .get();

    return NextResponse.json({
      configured: true,
      gameId,
      period,
      entries: snap.docs.map((d, idx) => ({ rank: idx + 1, ...d.data() })),
    });
  } catch (err) {
    return NextResponse.json({
      configured: true,
      gameId,
      period,
      entries: [],
      error: err instanceof Error ? err.message : "Could not load leaderboard",
    });
  }
}
