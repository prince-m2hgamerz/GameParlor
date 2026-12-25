import { NextRequest, NextResponse } from "next/server";
import { getFirebaseAdmin, verifyBearerToken } from "@/lib/firebase/admin";
import { COLLECTIONS } from "@/lib/firebase/collections";
import type { NotificationItem } from "@/lib/tournaments/types";

export async function GET(req: NextRequest) {
  const user = await verifyBearerToken(req.headers.get("authorization"));
  if (!user) return NextResponse.json({ notifications: [], unreadCount: 0 });
  const admin = getFirebaseAdmin();
  if (!admin) return NextResponse.json({ notifications: [], unreadCount: 0 });

  try {
    const snap = await admin.db
      .collection(COLLECTIONS.notifications)
      .doc(user.uid)
      .collection("items")
      .orderBy("createdAt", "desc")
      .limit(40)
      .get();

    const notifications = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as NotificationItem);
    const unreadCount = notifications.filter((n) => !n.read).length;
    return NextResponse.json({ notifications, unreadCount });
  } catch {
    return NextResponse.json({ notifications: [], unreadCount: 0 });
  }
}

export async function PATCH(req: NextRequest) {
  const user = await verifyBearerToken(req.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const admin = getFirebaseAdmin();
  if (!admin) return NextResponse.json({ error: "Database not configured" }, { status: 503 });

  const body = await req.json();
  const col = admin.db.collection(COLLECTIONS.notifications).doc(user.uid).collection("items");

  if (body.markAll) {
    const snap = await col.where("read", "==", false).limit(50).get();
    const batch = admin.db.batch();
    snap.docs.forEach((d) => batch.update(d.ref, { read: true }));
    await batch.commit();
    return NextResponse.json({ ok: true });
  }

  if (body.id) {
    await col.doc(String(body.id)).update({ read: true });
    return NextResponse.json({ ok: true });
  }
  return NextResponse.json({ error: "Specify id or markAll" }, { status: 400 });
}
