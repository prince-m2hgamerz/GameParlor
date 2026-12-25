/// <reference lib="webworker" />
import { getGameModule } from "@/games/all-engines";
import { createSeededRng, type AIDifficulty, type GameSlug } from "@/games/types";

export interface AiWorkerRequest {
  requestId: number;
  gameId: GameSlug;
  state: unknown;
  playerId: string;
  difficulty: AIDifficulty;
  seed?: number;
}

export interface AiWorkerResponse {
  requestId: number;
  move: unknown | null;
  error?: string;
}

self.onmessage = (event: MessageEvent<AiWorkerRequest>) => {
  const { requestId, gameId, state, playerId, difficulty, seed } = event.data;
  try {
    const mod = getGameModule(gameId);
    if (!mod || !mod.getAiMove) {
      self.postMessage({ requestId, move: null, error: `No AI available for ${gameId}` } satisfies AiWorkerResponse);
      return;
    }
    const rng = seed !== undefined ? createSeededRng(seed) : Math.random;
    const move = mod.getAiMove(state, playerId, difficulty, rng);
    self.postMessage({ requestId, move } satisfies AiWorkerResponse);
  } catch (err) {
    self.postMessage({
      requestId,
      move: null,
      error: err instanceof Error ? err.message : "AI calculation failed",
    } satisfies AiWorkerResponse);
  }
};
