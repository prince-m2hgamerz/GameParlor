"use client";

import { useEffect } from "react";
import { getSocket } from "@/lib/socket/client";

/**
 * Subscribes to live tournament updates over Socket.IO (`tour:<id>`) plus a
 * visibility-aware polling fallback so ad-blockers never stall live brackets.
 */
export function useTournamentLive(
  tournamentId: string | null,
  onUpdate: () => void,
  pollIntervalMs = 8000
) {
  useEffect(() => {
    if (!tournamentId) return;

    let socket: ReturnType<typeof getSocket> | null = null;
    const handleChanged = (payload: { tournamentId?: string }) => {
      if (!payload?.tournamentId || payload.tournamentId === tournamentId) {
        onUpdate();
      }
    };

    try {
      socket = getSocket();
      socket.emit("tournament:watch", { tournamentId });
      socket.on("tournament:changed", handleChanged);
    } catch {
      // Fallback polling below keeps UI fresh
    }

    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        onUpdate();
      }
    }, pollIntervalMs);

    return () => {
      window.clearInterval(interval);
      if (socket) {
        socket.emit("tournament:unwatch", { tournamentId });
        socket.off("tournament:changed", handleChanged);
      }
    };
  }, [tournamentId, onUpdate, pollIntervalMs]);
}
