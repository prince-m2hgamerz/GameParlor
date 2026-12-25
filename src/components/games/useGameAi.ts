"use client";

import { useEffect, useRef } from "react";
import type { AIDifficulty, GameSlug } from "@/games/types";
import type { AiWorkerResponse } from "@/games/worker/ai.worker";
import { getGameModule } from "@/games/all-engines";

/**
 * Off-main-thread AI move hook using a Web Worker when available,
 * with a clean async fallback so AI play never blocks the UI thread.
 */
export function useAiRunner<TState, TMove>(params: {
  enabled: boolean;
  gameId: GameSlug;
  state: TState;
  aiPlayerId: string | null;
  difficulty: AIDifficulty;
  delayMs?: number;
  onMove: (move: TMove) => void;
}) {
  const { enabled, gameId, state, aiPlayerId, difficulty, delayMs = 360, onMove } = params;
  const workerRef = useRef<Worker | null>(null);
  const reqIdRef = useRef(0);
  const onMoveRef = useRef(onMove);
  onMoveRef.current = onMove;

  useEffect(() => {
    try {
      workerRef.current = new Worker(
        new URL("../../games/worker/ai.worker.ts", import.meta.url),
        { type: "module" }
      );
    } catch {
      workerRef.current = null;
    }
    return () => {
      workerRef.current?.terminate();
      workerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!enabled || !aiPlayerId) return;
    let cancelled = false;
    const reqId = ++reqIdRef.current;

    const timer = setTimeout(() => {
      if (cancelled) return;
      const worker = workerRef.current;
      if (worker) {
        const handleMsg = (e: MessageEvent<AiWorkerResponse>) => {
          if (e.data.requestId !== reqId) return;
          worker.removeEventListener("message", handleMsg);
          if (!cancelled && e.data.move) {
            onMoveRef.current(e.data.move as TMove);
          } else if (!cancelled && e.data.error) {
            // Fallback local async execution if worker failed
            const mod = getGameModule(gameId);
            const fallbackMove = mod?.getAiMove?.(state, aiPlayerId, difficulty);
            if (fallbackMove) onMoveRef.current(fallbackMove as TMove);
          }
        };
        const handleErr = () => {
          worker.removeEventListener("message", handleMsg);
          worker.removeEventListener("error", handleErr);
          if (cancelled) return;
          const mod = getGameModule(gameId);
          const fallbackMove = mod?.getAiMove?.(state, aiPlayerId, difficulty);
          if (fallbackMove) onMoveRef.current(fallbackMove as TMove);
        };
        worker.addEventListener("message", handleMsg);
        worker.addEventListener("error", handleErr);
        worker.postMessage({ requestId: reqId, gameId, state, playerId: aiPlayerId, difficulty });
      } else {
        const mod = getGameModule(gameId);
        const move = mod?.getAiMove?.(state, aiPlayerId, difficulty);
        if (!cancelled && move) onMoveRef.current(move as TMove);
      }
    }, delayMs);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [enabled, gameId, state, aiPlayerId, difficulty, delayMs]);
}
