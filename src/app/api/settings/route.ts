import { NextRequest, NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { z } from "zod";
import { getFirebaseAdmin, verifyBearerToken } from "@/lib/firebase/admin";
import { COLLECTIONS } from "@/lib/firebase/collections";

const SettingsSchema = z.object({
  soundMuted: z.boolean(),
  theme: z.enum(["light", "dark"]),
  highContrast: z.boolean(),
  reducedMotion: z.boolean(),
  language: z.string().min(2).max(10),
  showLegalHints: z.boolean(),
  notificationsEnabled: z.boolean(),
  privacyProfilePublic: z.boolean(),
  privacyAllowInvites: z.boolean(),
});

export async function PUT(req: NextRequest) {
  const user = await verifyBearerToken(req.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const admin = getFirebaseAdmin();
  if (!admin) return NextResponse.json({ error: "Database not configured" }, { status: 503 });

  const body = await req.json();
  const parsed = SettingsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid settings" }, { status: 400 });
  }

  await admin.db
    .collection(COLLECTIONS.users)
    .doc(user.uid)
    .set(
      {
        uid: user.uid,
        settings: parsed.data,
        privacyProfilePublic: parsed.data.privacyProfilePublic,
        privacyAllowInvites: parsed.data.privacyAllowInvites,
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );
  await admin.db
    .collection(COLLECTIONS.userProfiles)
    .doc(user.uid)
    .set(
      {
        privacyProfilePublic: parsed.data.privacyProfilePublic,
        privacyAllowInvites: parsed.data.privacyAllowInvites,
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );

  return NextResponse.json({ ok: true });
}
