import { readFileSync } from "node:fs";
import { initializeApp } from "firebase/app";
import { getAuth, signInAnonymously, deleteUser } from "firebase/auth";
import {
  doc,
  getDoc,
  setDoc,
  deleteDoc,
  serverTimestamp,
  getFirestore,
  collection,
  getDocs,
  limit,
  query,
  where,
} from "firebase/firestore";

// Minimal .env.local loader
const envRaw = readFileSync(".env.local", "utf8");
const env: Record<string, string> = {};
for (const line of envRaw.split(/\r?\n/)) {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith("#")) continue;
  const idx = trimmed.indexOf("=");
  if (idx === -1) continue;
  env[trimmed.slice(0, idx)] = trimmed.slice(idx + 1);
}

async function run() {
  const app = initializeApp({
    apiKey: env.NEXT_PUBLIC_FIREBASE_API_KEY,
    authDomain: env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
    projectId: env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    storageBucket: env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
    appId: env.NEXT_PUBLIC_FIREBASE_APP_ID,
  });

  const auth = getAuth(app);
  const db = getFirestore(app);

  console.log("1) Signing in anonymously to parlor-boardgames-2026...");
  const cred = await signInAnonymously(auth);
  const uid = cred.user.uid;
  console.log("   OK uid:", uid);

  console.log("2) Writing & reading users/{uid} (with settings)...");
  const userRef = doc(db, "users", uid);
  await setDoc(userRef, {
    uid,
    email: null,
    role: "player",
    displayName: "Smoke Test",
    isAnonymous: true,
    settings: {
      soundMuted: false,
      theme: "light",
      highContrast: false,
      reducedMotion: false,
      language: "en",
      showLegalHints: true,
      notificationsEnabled: true,
      privacyProfilePublic: true,
      privacyAllowInvites: true,
    },
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  const uSnap = await getDoc(userRef);
  if (!uSnap.exists() || uSnap.data()?.role !== "player") {
    throw new Error("users/{uid} read verification failed");
  }
  console.log("   OK users/{uid} verified");

  console.log("3) Writing & reading user_profiles/{uid}...");
  const profRef = doc(db, "user_profiles", uid);
  await setDoc(profRef, {
    uid,
    username: `smoke_${uid.slice(0, 6).toLowerCase()}`,
    displayName: "Smoke Test",
    bio: "Temporary verification profile",
    avatarUrl: null,
    favoriteGames: ["chess", "ludo"],
    privacyProfilePublic: true,
    privacyAllowInvites: true,
    xp: 0,
    level: 1,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  const pSnap = await getDoc(profRef);
  if (!pSnap.exists() || pSnap.data()?.xp !== 0) {
    throw new Error("user_profiles/{uid} read verification failed");
  }
  console.log("   OK user_profiles/{uid} verified");

  console.log("4) Verifying security rules block forged XP update...");
  let forgedBlocked = false;
  try {
    await setDoc(profRef, { xp: 999999, updatedAt: serverTimestamp() }, { merge: true });
  } catch {
    forgedBlocked = true;
  }
  if (!forgedBlocked) throw new Error("SECURITY FAILURE: forged XP write succeeded!");
  console.log("   OK forged XP write properly denied by firestore.rules");

  console.log("5) Verifying security rules block client game_sessions write...");
  let sessionWriteBlocked = false;
  try {
    await setDoc(doc(db, "game_sessions", "forged_session"), { fake: true });
  } catch {
    sessionWriteBlocked = true;
  }
  if (!sessionWriteBlocked) throw new Error("SECURITY FAILURE: client game_sessions write succeeded!");
  console.log("   OK client game_sessions write properly denied");

  console.log("6) Verifying public read queries (leaderboards, public tournaments, results)...");
  await getDocs(query(collection(db, "game_ratings", "chess", "entries"), limit(5)));
  await getDocs(query(collection(db, "tournaments"), where("visibility", "==", "public"), limit(5)));
  await getDocs(query(collection(db, "game_results"), limit(5)));

  let unfilteredTournamentsBlocked = false;
  try {
    await getDocs(query(collection(db, "tournaments"), limit(5)));
  } catch {
    unfilteredTournamentsBlocked = true;
  }
  if (!unfilteredTournamentsBlocked) {
    throw new Error("SECURITY FAILURE: unfiltered tournaments list succeeded without visibility filter!");
  }
  console.log("   OK public collection queries & private tournament protection verified");

  console.log("7) Cleaning up temporary smoke user doc...");
  await deleteDoc(userRef);
  await deleteUser(cred.user);
  console.log("   OK cleanup complete");
}

run()
  .then(() => {
    console.log("\nALL LIVE FIRESTORE VERIFICATION CHECKS PASSED!");
    process.exit(0);
  })
  .catch((err) => {
    console.error("\nFIRESTORE VERIFICATION FAILED:", err);
    process.exit(1);
  });
