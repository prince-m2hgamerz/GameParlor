import { NextResponse } from "next/server";
import { getFirebaseAdmin } from "@/lib/firebase/admin";

export async function GET() {
  const socketUrl = process.env.NEXT_PUBLIC_SOCKET_URL || "http://localhost:3001";
  let realtimeConnected = false;
  let onlinePlayers = 0;
  let activeRooms = 0;
  let storeBackend = "offline";

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1200);
    const res = await fetch(`${socketUrl}/health`, { signal: controller.signal, cache: "no-store" });
    clearTimeout(timer);
    if (res.ok) {
      const data = await res.json();
      realtimeConnected = Boolean(data.ok);
      onlinePlayers = typeof data.onlinePlayers === "number" ? data.onlinePlayers : 0;
      activeRooms = typeof data.activeRooms === "number" ? data.activeRooms : 0;
      storeBackend = data.backend || "memory";
    }
  } catch {
    realtimeConnected = false;
  }

  const firebaseClientConfigured = Boolean(
    process.env.NEXT_PUBLIC_FIREBASE_API_KEY && process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID
  );
  const firebaseAdminConfigured = Boolean(getFirebaseAdmin());

  return NextResponse.json({
    status: "ok",
    realtimeConnected,
    storeBackend,
    onlinePlayers,
    activeRooms,
    firebaseConfigured: firebaseClientConfigured,
    firebaseAdminConfigured,
    timestamp: Date.now(),
  });
}
