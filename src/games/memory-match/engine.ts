import type {
  AIDifficulty,
  GameMetadata,
  GameModule,
  GameStatus,
  MoveResult,
  MoveValidationResult,
  PlayerSeat,
} from "@/games/types";
import { createSeededRng } from "@/games/types";
import { GAMES_BY_SLUG } from "@/games/registry";

export type MemoryGridSize = "4x4" | "6x4" | "6x6";

export interface MemoryConfig {
  gridSize?: MemoryGridSize;
}

export interface MemoryCard {
  index: number;
  symbolId: number; // 0..17
  matched: boolean;
  matchedBy: string | null;
}

export interface MemoryState {
  gridSize: MemoryGridSize;
  rows: number;
  cols: number;
  cards: MemoryCard[];
  players: PlayerSeat[];
  turnIndex: number;
  scores: Record<string, number>;
  flippedIndices: number[]; // 0, 1, or 2 currently revealed unmatched cards
  pendingMismatch: boolean;
  movesCount: number;
  attemptsCount: number;
  startedAt: number;
  /** Recent memory sightings for fair bounded-window AI */
  recentSightings: Array<{ index: number; symbolId: number }>;
  phase: "playing" | "finished";
  winnerIds: string[];
  isDraw: boolean;
  lastEvent: string;
}

export type MemoryMove =
  | { type: "flip"; index: number }
  | { type: "hide_mismatch" };

export function gridDimensions(size: MemoryGridSize): { rows: number; cols: number; pairs: number } {
  if (size === "6x4") return { rows: 4, cols: 6, pairs: 12 };
  if (size === "6x6") return { rows: 6, cols: 6, pairs: 18 };
  return { rows: 4, cols: 4, pairs: 8 };
}

export const memoryMatchModule: GameModule<MemoryState, MemoryMove, MemoryConfig> = {
  meta: GAMES_BY_SLUG["memory-match"] as GameMetadata,

  createInitialState(players: PlayerSeat[], config: MemoryConfig = {}, seed = 42) {
    if (players.length < 1 || players.length > 2) {
      throw new Error("Memory Match supports 1 or 2 players.");
    }
    const gridSize: MemoryGridSize = config.gridSize ?? "4x4";
    const { rows, cols, pairs } = gridDimensions(gridSize);
    const rng = createSeededRng(seed);
    const pool: number[] = [];
    for (let s = 0; s < pairs; s++) {
      pool.push(s, s);
    }
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const scores: Record<string, number> = {};
    for (const p of players) scores[p.id] = 0;

    return {
      gridSize,
      rows,
      cols,
      cards: pool.map((symbolId, index) => ({
        index,
        symbolId,
        matched: false,
        matchedBy: null,
      })),
      players,
      turnIndex: 0,
      scores,
      flippedIndices: [],
      pendingMismatch: false,
      movesCount: 0,
      attemptsCount: 0,
      startedAt: Date.now(),
      recentSightings: [],
      phase: "playing",
      winnerIds: [],
      isDraw: false,
      lastEvent: `${players[0].name} — flip two cards to find a pair.`,
    };
  },

  getCurrentPlayerId(state) {
    return state.phase === "finished" ? null : state.players[state.turnIndex]?.id ?? null;
  },

  getLegalMoves(state, playerId) {
    if (state.phase === "finished") return [];
    if (state.players[state.turnIndex]?.id !== playerId) return [];
    if (state.pendingMismatch) return [{ type: "hide_mismatch" }];
    return state.cards
      .filter((c) => !c.matched && !state.flippedIndices.includes(c.index))
      .map((c) => ({ type: "flip" as const, index: c.index }));
  },

  validateMove(state, playerId, move): MoveValidationResult {
    if (state.phase === "finished") return { valid: false, reason: "Game is already over." };
    if (state.players[state.turnIndex]?.id !== playerId) return { valid: false, reason: "Not your turn." };
    if (!move || typeof move !== "object") return { valid: false, reason: "Malformed move." };

    if (move.type === "hide_mismatch") {
      if (!state.pendingMismatch) return { valid: false, reason: "No mismatched pair to hide." };
      return { valid: true };
    }
    if (move.type !== "flip") return { valid: false, reason: "Unknown action." };
    if (state.pendingMismatch) return { valid: false, reason: "Resolve the previous mismatch first." };
    const card = state.cards[move.index];
    if (!card) return { valid: false, reason: "Card index out of range." };
    if (card.matched) return { valid: false, reason: "Card is already matched." };
    if (state.flippedIndices.includes(move.index)) return { valid: false, reason: "Card is already revealed." };
    return { valid: true };
  },

  applyMove(state, playerId, move): MoveResult<MemoryState> {
    const check = memoryMatchModule.validateMove(state, playerId, move);
    if (!check.valid) throw new Error(check.reason || "Invalid Memory Match move");

    if (move.type === "hide_mismatch") {
      const nextTurn = state.players.length > 1 ? (state.turnIndex + 1) % state.players.length : 0;
      const next: MemoryState = {
        ...state,
        flippedIndices: [],
        pendingMismatch: false,
        turnIndex: nextTurn,
        lastEvent: `${state.players[nextTurn].name} to flip.`,
      };
      return { state: next, events: [{ type: "hide", message: "Cards turned back over." }], status: memoryMatchModule.getStatus(next) };
    }

    const cards = state.cards.map((c) => ({ ...c }));
    const flipped = [...state.flippedIndices, move.index];
    const sightings = [
      ...state.recentSightings.filter((s) => s.index !== move.index),
      { index: move.index, symbolId: cards[move.index].symbolId },
    ].slice(-24);

    if (flipped.length === 1) {
      const next: MemoryState = {
        ...state,
        cards,
        flippedIndices: flipped,
        movesCount: state.movesCount + 1,
        recentSightings: sightings,
        lastEvent: `${state.players[state.turnIndex].name} revealed a card — pick a second.`,
      };
      return { state: next, events: [{ type: "flip", message: "Flipped card" }], status: memoryMatchModule.getStatus(next) };
    }

    // Two cards revealed — compare!
    const [a, b] = flipped;
    const isMatch = cards[a].symbolId === cards[b].symbolId;
    const scores = { ...state.scores };
    const events: MoveResult<MemoryState>["events"] = [];

    if (isMatch) {
      cards[a].matched = true;
      cards[a].matchedBy = playerId;
      cards[b].matched = true;
      cards[b].matchedBy = playerId;
      scores[playerId] = (scores[playerId] || 0) + 1;

      const allDone = cards.every((c) => c.matched);
      let phase: "playing" | "finished" = "playing";
      let winnerIds: string[] = [];
      let isDraw = false;
      let lastEvent = `${state.players[state.turnIndex].name} found a pair! Go again.`;

      if (allDone) {
        phase = "finished";
        if (state.players.length === 1) {
          winnerIds = [state.players[0].id];
          lastEvent = `All pairs matched in ${state.attemptsCount + 1} attempts!`;
        } else {
          const [p0, p1] = state.players;
          if (scores[p0.id] > scores[p1.id]) {
            winnerIds = [p0.id];
            lastEvent = `${p0.name} wins ${scores[p0.id]}–${scores[p1.id]}!`;
          } else if (scores[p1.id] > scores[p0.id]) {
            winnerIds = [p1.id];
            lastEvent = `${p1.name} wins ${scores[p1.id]}–${scores[p0.id]}!`;
          } else {
            isDraw = true;
            lastEvent = `Match tied ${scores[p0.id]}–${scores[p1.id]}!`;
          }
        }
        events.push({ type: "win", message: lastEvent });
      } else {
        events.push({ type: "match", message: lastEvent });
      }

      const next: MemoryState = {
        ...state,
        cards,
        scores,
        flippedIndices: [],
        pendingMismatch: false,
        movesCount: state.movesCount + 1,
        attemptsCount: state.attemptsCount + 1,
        recentSightings: sightings.filter((s) => !cards[s.index].matched),
        phase,
        winnerIds,
        isDraw,
        lastEvent,
      };
      return { state: next, events, status: memoryMatchModule.getStatus(next), notation: "MATCH" };
    }

    const next: MemoryState = {
      ...state,
      cards,
      flippedIndices: flipped,
      pendingMismatch: true,
      movesCount: state.movesCount + 1,
      attemptsCount: state.attemptsCount + 1,
      recentSightings: sightings,
      lastEvent: "No match — turning back over.",
    };
    return { state: next, events: [{ type: "mismatch", message: "No match" }], status: memoryMatchModule.getStatus(next) };
  },

  getStatus(state): GameStatus {
    if (state.phase === "finished") {
      return {
        phase: "finished",
        winnerIds: state.winnerIds,
        isDraw: state.isDraw,
        reason: state.lastEvent,
      };
    }
    return { phase: "playing", winnerIds: [], isDraw: false };
  },

  serializePublicState(state) {
    // Mask symbolIds of hidden unmatched cards so online players cannot cheat via DevTools!
    return {
      ...state,
      cards: state.cards.map((c) => {
        const visible = c.matched || state.flippedIndices.includes(c.index);
        return visible ? c : { ...c, symbolId: -1 };
      }),
      recentSightings: [],
    };
  },

  getAiMove(state, playerId, difficulty: AIDifficulty, rng = Math.random) {
    if (state.phase === "finished" || state.players[state.turnIndex]?.id !== playerId) return null;
    if (state.pendingMismatch) return { type: "hide_mismatch" };

    const hidden = state.cards.filter((c) => !c.matched && !state.flippedIndices.includes(c.index));
    if (hidden.length === 0) return null;

    const windowSize = difficulty === "easy" || difficulty === "beginner" ? 2 : difficulty === "medium" ? 6 : 16;
    const memory = state.recentSightings
      .slice(-windowSize)
      .filter((s) => !state.cards[s.index].matched);

    if (state.flippedIndices.length === 1) {
      const firstIdx = state.flippedIndices[0];
      const firstSymbol = state.cards[firstIdx].symbolId;
      const match = memory.find((s) => s.symbolId === firstSymbol && s.index !== firstIdx);
      if (match) return { type: "flip", index: match.index };
      const unseen = hidden.filter((c) => !memory.some((m) => m.index === c.index));
      const pool = unseen.length > 0 ? unseen : hidden;
      return { type: "flip", index: pool[Math.floor(rng() * pool.length)].index };
    }

    // Look for a known pair inside AI's memory window
    const bySym = new Map<number, number[]>();
    for (const s of memory) {
      const arr = bySym.get(s.symbolId) || [];
      if (!arr.includes(s.index)) arr.push(s.index);
      bySym.set(s.symbolId, arr);
    }
    for (const indices of bySym.values()) {
      if (indices.length >= 2) return { type: "flip", index: indices[0] };
    }

    const unseen = hidden.filter((c) => !memory.some((m) => m.index === c.index));
    const pool = unseen.length > 0 ? unseen : hidden;
    return { type: "flip", index: pool[Math.floor(rng() * pool.length)].index };
  },
};
