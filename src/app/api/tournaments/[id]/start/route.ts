import { NextRequest, NextResponse } from "next/server";
import { verifyBearerToken } from "@/lib/firebase/admin";
import { getUserDisplayName, startTournamentLifecycle } from "@/lib/tournaments/server-service";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const user = await verifyBearerToken(req.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { displayName } = await getUserDisplayName(user.uid, "Host");

  try {
    const result = await startTournamentLifecycle(id, user.uid, displayName);
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not start tournament" },
      { status: 400 }
    );
  }
}
