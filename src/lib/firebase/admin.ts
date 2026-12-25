import { initializeApp, getApps, cert, applicationDefault, type App } from "firebase-admin/app";
import { getFirestore, type Firestore } from "firebase-admin/firestore";
import { getAuth, type Auth } from "firebase-admin/auth";
import fs from "node:fs";
import path from "node:path";

let adminApp: App | null = null;
let adminDb: Firestore | null = null;
let adminAuth: Auth | null = null;
let initAttempted = false;

function resolveCredPath(rawPath: string | undefined): string | null {
  if (!rawPath) return null;
  const resolved = path.isAbsolute(rawPath)
    ? rawPath
    : path.resolve(/*turbopackIgnore: true*/ process.cwd(), rawPath);
  return fs.existsSync(/*turbopackIgnore: true*/ resolved) ? resolved : null;
}

export function getFirebaseAdmin(): {
  app: App;
  db: Firestore;
  auth: Auth;
} | null {
  if (adminApp && adminDb && adminAuth) {
    return { app: adminApp, db: adminDb, auth: adminAuth };
  }
  if (initAttempted) return null;
  initAttempted = true;

  try {
    const existing = getApps();
    const projectId = process.env.FIREBASE_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
    const credPath = resolveCredPath(process.env.GOOGLE_APPLICATION_CREDENTIALS);

    if (existing.length > 0) {
      adminApp = existing[0];
    } else if (process.env.FIREBASE_PRIVATE_KEY && process.env.FIREBASE_CLIENT_EMAIL) {
      adminApp = initializeApp({
        credential: cert({
          projectId,
          clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
          privateKey: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, "\n"),
        }),
        projectId,
      });
    } else if (credPath) {
      // Explicitly parse the service account JSON (never traced into client/output bundles)
      const serviceAccount = JSON.parse(fs.readFileSync(/*turbopackIgnore: true*/ credPath, "utf8"));
      adminApp = initializeApp({
        credential: cert(serviceAccount),
        projectId: serviceAccount.project_id || projectId,
      });
    } else if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
      adminApp = initializeApp({
        credential: applicationDefault(),
        projectId,
      });
    } else {
      return null;
    }

    const dbId = process.env.NEXT_PUBLIC_FIRESTORE_DATABASE_ID;
    adminDb = dbId && dbId !== "(default)" ? getFirestore(adminApp, dbId) : getFirestore(adminApp);
    adminAuth = getAuth(adminApp);
    return { app: adminApp, db: adminDb, auth: adminAuth };
  } catch (err) {
    console.warn("[firebase-admin] Not initialized:", err instanceof Error ? err.message : err);
    return null;
  }
}

export async function verifyBearerToken(
  authHeader: string | null | undefined
): Promise<{ uid: string; email?: string; isAnonymous?: boolean } | null> {
  if (!authHeader || !authHeader.startsWith("Bearer ")) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;
  const admin = getFirebaseAdmin();
  if (!admin) return null;
  try {
    const decoded = await admin.auth.verifyIdToken(token);
    return {
      uid: decoded.uid,
      email: decoded.email,
      isAnonymous: decoded.firebase?.sign_in_provider === "anonymous",
    };
  } catch {
    return null;
  }
}
