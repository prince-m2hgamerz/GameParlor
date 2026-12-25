import fs from "node:fs";
import path from "node:path";

// Load .env.local before initializing Firebase Admin
const envFile = path.resolve(process.cwd(), ".env.local");
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim();
    if (process.env[key] === undefined) process.env[key] = val;
  }
}

import { getFirebaseAdmin } from "../src/lib/firebase/admin";
import { ACHIEVEMENTS_CATALOG, COLLECTIONS } from "../src/lib/firebase/collections";
import { CATEGORIES, GAMES_LIST } from "../src/games/registry";

async function main() {
  const admin = getFirebaseAdmin();
  if (!admin) {
    throw new Error("Firebase Admin failed to initialize. Check GOOGLE_APPLICATION_CREDENTIALS in .env.local.");
  }

  console.log("1) Connected to Firebase Admin project:", admin.app.options.projectId);

  // Seed game_categories
  const catBatch = admin.db.batch();
  const realCats = CATEGORIES.filter((c) => c.value !== "all");
  for (const cat of realCats) {
    catBatch.set(
      admin.db.collection(COLLECTIONS.gameCategories).doc(cat.value),
      {
        id: cat.value,
        name: cat.label,
        updatedAt: Date.now(),
      },
      { merge: true }
    );
  }
  await catBatch.commit();
  console.log(`2) Seeded ${realCats.length} game_categories`);

  // Seed all 10 games
  const gameBatch = admin.db.batch();
  for (const g of GAMES_LIST) {
    gameBatch.set(
      admin.db.collection(COLLECTIONS.games).doc(g.id),
      {
        id: g.id,
        slug: g.slug,
        name: g.name,
        shortName: g.shortName,
        category: g.category,
        categoryLabel: g.categoryLabel,
        tagline: g.tagline,
        description: g.description,
        playerCounts: g.playerCounts,
        modes: g.modes,
        aiDifficulties: g.aiDifficulties,
        estimatedMinutes: g.estimatedMinutes,
        difficultyLabel: g.difficultyLabel,
        playable: g.playable,
        featured: g.featured,
        popular: g.popular,
        recentlyAdded: g.recentlyAdded,
        supportsReplay: g.supportsReplay,
        supportsSpectate: g.supportsSpectate,
        updatedAt: Date.now(),
      },
      { merge: true }
    );
  }
  await gameBatch.commit();
  console.log(`3) Seeded ${GAMES_LIST.length} games`);

  // Seed achievements catalog
  const achBatch = admin.db.batch();
  for (const a of ACHIEVEMENTS_CATALOG) {
    achBatch.set(
      admin.db.collection(COLLECTIONS.achievements).doc(a.id),
      {
        ...a,
        updatedAt: Date.now(),
      },
      { merge: true }
    );
  }
  await achBatch.commit();
  console.log(`4) Seeded ${ACHIEVEMENTS_CATALOG.length} achievements`);

  // Verify real Admin SDK read/write/delete on protected server-only collections
  const testRef = admin.db.collection(COLLECTIONS.gameSessions).doc("_admin_smoke_test");
  await testRef.set({
    sessionId: "_admin_smoke_test",
    gameId: "chess",
    status: "finished",
    isPrivate: true,
    allowSpectate: false,
    playerIds: [],
    createdAt: Date.now(),
  });
  const testSnap = await testRef.get();
  if (!testSnap.exists || testSnap.data()?.gameId !== "chess") {
    throw new Error("Admin read verification failed on game_sessions");
  }
  await testRef.delete();
  console.log("5) Verified Admin R/W/Delete on server-only game_sessions");

  // Also verify collection counts
  const [gamesSnap, catsSnap, achSnap, tourSnap, resSnap] = await Promise.all([
    admin.db.collection(COLLECTIONS.games).get(),
    admin.db.collection(COLLECTIONS.gameCategories).get(),
    admin.db.collection(COLLECTIONS.achievements).get(),
    admin.db.collection(COLLECTIONS.tournaments).get(),
    admin.db.collection(COLLECTIONS.gameResults).get(),
  ]);

  console.log("\nFirestore Live Status (parlor-boardgames-2026):");
  console.log(`  - games: ${gamesSnap.size}`);
  console.log(`  - game_categories: ${catsSnap.size}`);
  console.log(`  - achievements: ${achSnap.size}`);
  console.log(`  - tournaments: ${tourSnap.size}`);
  console.log(`  - game_results: ${resSnap.size}`);
}

main()
  .then(() => {
    console.log("\nFIREBASE ADMIN SEED & VERIFICATION COMPLETE!");
    process.exit(0);
  })
  .catch((err) => {
    console.error("\nFAILED:", err);
    process.exit(1);
  });
