import { initializeApp, getApps, type FirebaseApp } from "firebase/app";
import { getAuth, type Auth } from "firebase/auth";
import { initializeFirestore, getFirestore, type Firestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

export const isFirebaseClientConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId
);

let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;
let cachedDb: Firestore | null = null;

function ensureApp(): FirebaseApp | null {
  if (!isFirebaseClientConfigured) return null;
  if (!cachedApp) {
    cachedApp = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
  }
  return cachedApp;
}

export function getFirebaseAuth(): Auth | null {
  const app = ensureApp();
  if (!app) return null;
  if (!cachedAuth) cachedAuth = getAuth(app);
  return cachedAuth;
}

export function getFirebaseDb(): Firestore | null {
  const app = ensureApp();
  if (!app) return null;
  if (!cachedDb) {
    const dbId = process.env.NEXT_PUBLIC_FIRESTORE_DATABASE_ID;
    try {
      cachedDb = initializeFirestore(
        app,
        { experimentalForceLongPolling: false, experimentalAutoDetectLongPolling: true },
        dbId && dbId !== "(default)" ? dbId : undefined
      );
    } catch {
      cachedDb = dbId && dbId !== "(default)" ? getFirestore(app, dbId) : getFirestore(app);
    }
  }
  return cachedDb;
}

/** Backwards-compatible accessor: only spins up Firestore when caller accesses `.db`. */
export function getFirebaseClient(): {
  app: FirebaseApp;
  auth: Auth;
  db: Firestore;
} | null {
  const app = ensureApp();
  const auth = getFirebaseAuth();
  if (!app || !auth) return null;
  return {
    app,
    auth,
    get db() {
      return getFirebaseDb()!;
    },
  };
}
