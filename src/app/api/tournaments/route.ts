import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getFirebaseAdmin, verifyBearerToken } from "@/lib/firebase/admin";
import { COLLECTIONS } from "@/lib/firebase/collections";
import { CreateTournamentV2Schema } from "@/lib/tournaments/schemas";
import { getGameTournamentProfile } from "@/lib/tournaments/game-profiles";
import {
  appendAuditLog,
  emitTournamentChanged,
  generateInviteCode,
  getUserDisplayName,
  upsertHostProfileDelta,
} from "@/lib/tournaments/server-service";
import type { TournamentRecord } from "@/lib/tournaments/types";

export async function GET(req: NextRequest) {
  const admin = getFirebaseAdmin();
  if (!admin) {
    return NextResponse.json({ configured: false, tournaments: [] });
  }

  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q")?.trim().toLowerCase() || "";
  const gameId = searchParams.get("gameId") || "all";
  const format = searchParams.get("format") || "all";
  const status = searchParams.get("status") || "all";
  const visibility = searchParams.get("visibility") || "all";
  const minPlayers = Number(searchParams.get("minPlayers") || "0");
  const maxPlayers = Number(searchParams.get("maxPlayers") || "0");
  const sort = searchParams.get("sort") || "starts_asc";
  const scope = searchParams.get("scope") || "all"; // all | hosted | joined

  const viewer = await verifyBearerToken(req.headers.get("authorization"));

  try {
    const snap = await admin.db
      .collection(COLLECTIONS.tournaments)
      .orderBy("createdAt", "desc")
      .limit(120)
      .get();

    const all = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as TournamentRecord);

    const filtered = all.filter((t) => {
      // Scope checks
      if (scope === "hosted") {
        if (!viewer || t.hostUid !== viewer.uid) return false;
      } else if (scope === "joined") {
        if (!viewer || !t.participantUids?.includes(viewer.uid)) return false;
      } else {
        // Hide drafts from anyone except host
        if (t.status === "draft" && (!viewer || t.hostUid !== viewer.uid)) return false;
        // Private tournaments visible only to host, participants, or when explicitly searching by scope=all? Hide from general public feed
        if (
          t.visibility === "private" &&
          (!viewer || (t.hostUid !== viewer.uid && !t.participantUids?.includes(viewer.uid)))
        ) {
          return false;
        }
      }

      if (gameId !== "all" && t.gameId !== gameId) return false;
      if (format !== "all" && t.format !== format) return false;
      if (status !== "all") {
        if (status === "upcoming" && !["open", "paused", "check_in"].includes(t.status)) return false;
        else if (status !== "upcoming" && t.status !== status) return false;
      }
      if (visibility !== "all" && t.visibility !== visibility) return false;
      if (minPlayers > 0 && t.maxPlayers < minPlayers) return false;
      if (maxPlayers > 0 && t.maxPlayers > maxPlayers) return false;
      if (q) {
        const hay = `${t.title} ${t.description} ${t.hostName} ${t.gameId} ${t.format}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    // Redact invite codes from list responses unless viewer is the host
    const safeList = filtered.map((t) => ({
      ...t,
      inviteCode: viewer && t.hostUid === viewer.uid ? t.inviteCode : undefined,
    }));

    if (sort === "starts_asc") {
      safeList.sort((a, b) => a.startsAt - b.startsAt);
    } else if (sort === "popular") {
      safeList.sort((a, b) => (b.approvedCount || b.participantsCount || 0) - (a.approvedCount || a.participantsCount || 0));
    } else if (sort === "newest") {
      safeList.sort((a, b) => b.createdAt - a.createdAt);
    }

    return NextResponse.json({ configured: true, tournaments: safeList });
  } catch (err) {
    return NextResponse.json(
      { configured: true, tournaments: [], error: err instanceof Error ? err.message : "Could not load tournaments" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const user = await verifyBearerToken(req.headers.get("authorization"));
  if (!user || user.isAnonymous) {
    return NextResponse.json(
      { error: "Please sign in with a registered account to host a tournament." },
      { status: 401 }
    );
  }
  const admin = getFirebaseAdmin();
  if (!admin) return NextResponse.json({ error: "Server database not configured" }, { status: 503 });

  const body = await req.json();
  const parsed = CreateTournamentV2Schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid tournament settings" }, { status: 400 });
  }

  const data = parsed.data;
  if (data.minPlayers > data.maxPlayers) {
    return NextResponse.json({ error: "Minimum players cannot exceed maximum players." }, { status: 400 });
  }

  const profile = getGameTournamentProfile(data.gameId);
  const { displayName: hostName } = await getUserDisplayName(user.uid, user.email?.split("@")[0] || "Host");

  const now = Date.now();
  const id = `trn_${crypto.randomBytes(6).toString("hex")}`;
  const inviteCode = data.visibility === "private" ? generateInviteCode(7) : null;

  const record: TournamentRecord = {
    id,
    title: data.title,
    description: data.description,
    gameId: data.gameId,
    coverUrl: data.coverUrl || "",
    format: data.format,
    matchType: data.matchType || profile.matchType,
    status: data.publishNow ? "open" : "draft",
    visibility: data.visibility,
    approvalMode: data.approvalMode,
    hostUid: user.uid,
    hostName,
    minPlayers: data.format === "time_based_leaderboard" ? 1 : Math.max(2, data.minPlayers),
    maxPlayers: data.maxPlayers,
    playersPerMatch: data.playersPerMatch || profile.playersPerMatch,
    participantsCount: 0,
    approvedCount: 0,
    participantUids: [],
    registrationOpensAt: data.registrationOpensAt || now,
    registrationClosesAt: data.registrationClosesAt || data.startsAt,
    startsAt: data.startsAt,
    matchDurationMinutes: data.matchDurationMinutes,
    checkInMinutes: data.checkInMinutes,
    rules: data.rules,
    rulesLocked: false,
    prizeDescription: data.prizeDescription,
    entryType: "free",
    inviteCode,
    scoring: data.scoring || profile.scoringDefaults,
    currentRound: 0,
    totalRounds: 1,
    championUid: null,
    championName: null,
    runnerUpUid: null,
    runnerUpName: null,
    cancellationReason: null,
    revision: 1,
    featured: false,
    createdAt: now,
    updatedAt: now,
  };

  await admin.db.collection(COLLECTIONS.tournaments).doc(id).set(record);

  if (inviteCode) {
    const invId = `inv_${crypto.randomBytes(5).toString("hex")}`;
    await admin.db.collection(COLLECTIONS.tournamentInvitations).doc(invId).set({
      id: invId,
      tournamentId: id,
      code: inviteCode,
      createdByUid: user.uid,
      expiresAt: null,
      maxUses: data.maxPlayers * 2,
      usesCount: 0,
      active: true,
      createdAt: now,
    });
  }

  await upsertHostProfileDelta(user.uid, hostName, { tournamentsHosted: 1 });
  await appendAuditLog({
    tournamentId: id,
    actorUid: user.uid,
    actorName: hostName,
    action: data.publishNow ? "tournament_published" : "tournament_draft_created",
    summary: `${data.publishNow ? "Published" : "Saved draft"} "${data.title}" (${data.format.replace(/_/g, " ")}, ${data.visibility}).`,
  });

  if (data.publishNow) void emitTournamentChanged(id, "created");
  return NextResponse.json({ ok: true, id, tournament: record });
}
