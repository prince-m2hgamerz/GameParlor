import { NextRequest, NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getFirebaseAdmin, verifyBearerToken } from "@/lib/firebase/admin";
import { COLLECTIONS } from "@/lib/firebase/collections";
import { FriendActionSchema } from "@/lib/validation/schemas";

export async function GET(req: NextRequest) {
  const user = await verifyBearerToken(req.headers.get("authorization"));
  const admin = getFirebaseAdmin();
  if (!admin) {
    return NextResponse.json({ configured: false, friends: [], requests: [] });
  }
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [friendSnap, reqSnap] = await Promise.all([
    admin.db.collection(COLLECTIONS.friendships).where("uids", "array-contains", user.uid).get(),
    admin.db
      .collection(COLLECTIONS.friendRequests)
      .where("toUid", "==", user.uid)
      .where("status", "==", "pending")
      .get(),
  ]);

  const friendUids = friendSnap.docs
    .map((d) => (d.data().uids as string[]).find((u) => u !== user.uid))
    .filter(Boolean) as string[];

  const friends = await Promise.all(
    friendUids.map(async (uid) => {
      const p = await admin.db.collection(COLLECTIONS.userProfiles).doc(uid).get();
      return p.exists ? { uid, ...p.data() } : { uid, displayName: "Player", username: uid.slice(0, 8) };
    })
  );

  return NextResponse.json({
    configured: true,
    friends,
    requests: reqSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
  });
}

export async function POST(req: NextRequest) {
  const user = await verifyBearerToken(req.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const admin = getFirebaseAdmin();
  if (!admin) return NextResponse.json({ error: "Server database not configured" }, { status: 503 });

  const body = await req.json();
  const parsed = FriendActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid request" }, { status: 400 });
  }

  const { action, targetUid, targetUsername, requestId, reason } = parsed.data;

  if (action === "request") {
    let resolvedUid = targetUid;
    if (!resolvedUid && targetUsername) {
      const q = await admin.db
        .collection(COLLECTIONS.userProfiles)
        .where("username", "==", targetUsername.toLowerCase())
        .limit(1)
        .get();
      if (!q.empty) resolvedUid = q.docs[0].id;
    }
    if (!resolvedUid || resolvedUid === user.uid) {
      return NextResponse.json({ error: "Valid target user required." }, { status: 400 });
    }
    const me = await admin.db.collection(COLLECTIONS.userProfiles).doc(user.uid).get();
    await admin.db.collection(COLLECTIONS.friendRequests).add({
      fromUid: user.uid,
      fromName: me.data()?.displayName || "Player",
      toUid: resolvedUid,
      status: "pending",
      createdAt: FieldValue.serverTimestamp(),
    });
    return NextResponse.json({ ok: true });
  }

  if (action === "accept" && requestId) {
    const ref = admin.db.collection(COLLECTIONS.friendRequests).doc(requestId);
    const snap = await ref.get();
    if (!snap.exists || snap.data()?.toUid !== user.uid) {
      return NextResponse.json({ error: "Request not found" }, { status: 404 });
    }
    const fromUid = snap.data()!.fromUid as string;
    const pair = [user.uid, fromUid].sort();
    await admin.db.collection(COLLECTIONS.friendships).doc(pair.join("_")).set({
      uids: pair,
      createdAt: FieldValue.serverTimestamp(),
    });
    await ref.update({ status: "accepted" });
    return NextResponse.json({ ok: true });
  }

  if (action === "reject" && requestId) {
    const ref = admin.db.collection(COLLECTIONS.friendRequests).doc(requestId);
    const snap = await ref.get();
    if (!snap.exists || snap.data()?.toUid !== user.uid) {
      return NextResponse.json({ error: "Request not found" }, { status: 404 });
    }
    await ref.update({ status: "rejected" });
    return NextResponse.json({ ok: true });
  }

  if (action === "block" && targetUid) {
    await admin.db
      .collection(COLLECTIONS.blockedUsers)
      .doc(user.uid)
      .collection("blocked")
      .doc(targetUid)
      .set({ blockedUid: targetUid, reason: reason || "", createdAt: FieldValue.serverTimestamp() });
    const pair = [user.uid, targetUid].sort().join("_");
    await admin.db.collection(COLLECTIONS.friendships).doc(pair).delete().catch(() => undefined);
    return NextResponse.json({ ok: true });
  }

  if (action === "report" && targetUid) {
    await admin.db.collection(COLLECTIONS.reports).add({
      reporterUid: user.uid,
      reportedUid: targetUid,
      reason: (reason || "Reported by user").slice(0, 500),
      status: "open",
      createdAt: FieldValue.serverTimestamp(),
    });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
}
