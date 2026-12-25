import { NextRequest, NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getFirebaseAdmin, verifyBearerToken } from "@/lib/firebase/admin";
import { COLLECTIONS } from "@/lib/firebase/collections";
import { generateGuestName, isGenericGuestName } from "@/lib/guest-names";
import type { GameSlug } from "@/games/types";

function sanitizeUsername(raw: string): string {
  const cleaned = raw.toLowerCase().replace(/[^a-z0-9_]/g, "_").slice(0, 18);
  return cleaned.length >= 3 ? cleaned : `player_${Math.random().toString(36).slice(2, 6)}`;
}

/**
 * Same-origin profile bootstrap/fetch endpoint using Firebase Admin SDK.
 * Avoids opening direct browser Firestore WebChannel Listen connections that
 * ad blockers / privacy shields terminate with ERR_BLOCKED_BY_CLIENT.
 */
export async function POST(req: NextRequest) {
  const decoded = await verifyBearerToken(req.headers.get("authorization"));
  if (!decoded) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const admin = getFirebaseAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Database not configured" }, { status: 503 });
  }

  let body: { displayName?: string; username?: string; photoURL?: string | null } = {};
  try {
    body = await req.json();
  } catch {
    body = {};
  }

  const profileRef = admin.db.collection(COLLECTIONS.userProfiles).doc(decoded.uid);
  const userRef = admin.db.collection(COLLECTIONS.users).doc(decoded.uid);
  const snap = await profileRef.get();

  if (snap.exists) {
    const data = snap.data()!;
    let storedName = String(data.displayName || "");
    if (decoded.isAnonymous && isGenericGuestName(storedName)) {
      storedName = generateGuestName(decoded.uid);
      void profileRef.update({ displayName: storedName }).catch(() => undefined);
    }
    return NextResponse.json({
      profile: {
        uid: decoded.uid,
        username: data.username || sanitizeUsername(storedName || decoded.uid.slice(0, 8)),
        displayName: storedName || generateGuestName(decoded.uid),
        bio: data.bio || "",
        avatarUrl: data.avatarUrl || "",
        xp: typeof data.xp === "number" ? data.xp : 0,
        level: typeof data.level === "number" ? data.level : 1,
        favoriteGames: Array.isArray(data.favoriteGames) ? (data.favoriteGames as GameSlug[]) : [],
        privacyProfilePublic: data.privacyProfilePublic !== false,
        privacyAllowInvites: data.privacyAllowInvites !== false,
        isAnonymous: Boolean(decoded.isAnonymous),
      },
    });
  }

  const fallbackName = decoded.isAnonymous ? generateGuestName(decoded.uid) : "Player";
  const rawName = (!isGenericGuestName(body.displayName) ? body.displayName! : fallbackName).trim();
  const displayName = (rawName.length >= 2 ? rawName : `${rawName}_`).slice(0, 32);
  const username = sanitizeUsername(body.username || `${displayName}_${decoded.uid.slice(0, 4)}`);
  const safeAvatarUrl =
    body.photoURL && body.photoURL.startsWith("https://") ? body.photoURL : null;

  await userRef.set(
    {
      uid: decoded.uid,
      email: decoded.email || null,
      role: "player",
      displayName,
      photoURL: safeAvatarUrl,
      isAnonymous: Boolean(decoded.isAnonymous),
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true }
  );

  await profileRef.set({
    uid: decoded.uid,
    username,
    displayName,
    bio: "",
    avatarUrl: safeAvatarUrl,
    favoriteGames: [],
    privacyProfilePublic: true,
    privacyAllowInvites: true,
    xp: 0,
    level: 1,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });

  return NextResponse.json({
    profile: {
      uid: decoded.uid,
      username,
      displayName,
      bio: "",
      avatarUrl: safeAvatarUrl || "",
      xp: 0,
      level: 1,
      favoriteGames: [],
      privacyProfilePublic: true,
      privacyAllowInvites: true,
      isAnonymous: Boolean(decoded.isAnonymous),
    },
  });
}
