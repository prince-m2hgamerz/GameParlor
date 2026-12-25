import type {
  GameMetadata,
  GameModule,
  GameStatus,
  MoveResult,
  MoveValidationResult,
  PlayerSeat,
} from "@/games/types";
import { GAMES_BY_SLUG } from "@/games/registry";

export const CLASSIC_LADDERS: Record<number, number> = {
  2: 23,
  6: 45,
  20: 59,
  28: 76,
  52: 72,
  57: 96,
  71: 92,
};

export const CLASSIC_SNAKES: Record<number, number> = {
  43: 17,
  50: 5,
  56: 8,
  73: 15,
  84: 58,
  87: 49,
  98: 40,
};

export type StartRule = "square_1" | "enter_on_1_or_6";
export type FinishRule = "exact_stay" | "bounce_back" | "overshoot_wins";

export interface SnakesConfig {
  startRule?: StartRule;
  finishRule?: FinishRule;
  bonusOnSix?: boolean;
}

export interface SnakesPlayer {
  id: string;
  name: string;
  color: string;
  position: number; // 0 = off-board (waiting to enter), 1..100
}

export interface SnakesLogEntry {
  playerId: string;
  name: string;
  dice: number;
  from: number;
  landed: number;
  to: number;
  trigger?: "snake" | "ladder" | "bounce" | "stay" | "enter" | "waiting";
}

export interface SnakesState {
  players: SnakesPlayer[];
  turnIndex: number;
  dice: number | null;
  config: Required<SnakesConfig>;
  winnerIds: string[];
  phase: "playing" | "finished";
  lastEvent: string;
  history: SnakesLogEntry[];
}

export type SnakesMove = { type: "roll"; value?: number };

export function squareToGrid(sq: number): { row: number; col: number } {
  const clamped = Math.max(1, Math.min(100, sq));
  const zero = clamped - 1;
  const rowFromBottom = Math.floor(zero / 10);
  const posInRow = zero % 10;
  const col = rowFromBottom % 2 === 0 ? posInRow : 9 - posInRow;
  const row = 9 - rowFromBottom;
  return { row, col };
}

export const snakesLaddersModule: GameModule<SnakesState, SnakesMove, SnakesConfig> = {
  meta: GAMES_BY_SLUG["snakes-ladders"] as GameMetadata,

  createInitialState(players: PlayerSeat[], config: SnakesConfig = {}) {
    if (players.length < 2 || players.length > 4) {
      throw new Error("Snakes and Ladders requires 2 to 4 players.");
    }
    const startRule = config.startRule ?? "square_1";
    const startPos = startRule === "square_1" ? 1 : 0;
    return {
      players: players.map((p) => ({
        id: p.id,
        name: p.name,
        color: p.color,
        position: startPos,
      })),
      turnIndex: 0,
      dice: null,
      config: {
        startRule,
        finishRule: config.finishRule ?? "exact_stay",
        bonusOnSix: config.bonusOnSix ?? true,
      },
      winnerIds: [],
      phase: "playing",
      lastEvent: `${players[0].name} to roll`,
      history: [],
    };
  },

  getCurrentPlayerId(state) {
    return state.phase === "finished" ? null : state.players[state.turnIndex]?.id ?? null;
  },

  getLegalMoves(state, playerId) {
    if (state.phase === "finished") return [];
    const active = state.players[state.turnIndex];
    if (!active || active.id !== playerId) return [];
    return [{ type: "roll" }];
  },

  validateMove(state, playerId, move): MoveValidationResult {
    if (state.phase === "finished") return { valid: false, reason: "Game is already over." };
    const active = state.players[state.turnIndex];
    if (!active || active.id !== playerId) return { valid: false, reason: "Not your turn." };
    if (!move || move.type !== "roll") return { valid: false, reason: "Expected a dice roll." };
    return { valid: true };
  },

  applyMove(state, playerId, move, rng = Math.random): MoveResult<SnakesState> {
    const check = snakesLaddersModule.validateMove(state, playerId, move);
    if (!check.valid) throw new Error(check.reason || "Invalid move");

    const die =
      move.value && Number.isInteger(move.value) && move.value >= 1 && move.value <= 6
        ? move.value
        : Math.floor(rng() * 6) + 1;

    const players = state.players.map((p) => ({ ...p }));
    const active = players[state.turnIndex];
    const from = active.position;
    let landed = from;
    let to = from;
    let trigger: SnakesLogEntry["trigger"];
    let msg = "";
    const events: MoveResult<SnakesState>["events"] = [];

    if (from === 0 && state.config.startRule === "enter_on_1_or_6") {
      if (die === 1 || die === 6) {
        landed = 1;
        to = 1;
        trigger = "enter";
        msg = `${active.name} rolled ${die} and entered the board at 1.`;
      } else {
        trigger = "waiting";
        msg = `${active.name} rolled ${die} — needs 1 or 6 to enter.`;
      }
    } else {
      const target = from + die;
      if (target > 100) {
        if (state.config.finishRule === "overshoot_wins") {
          landed = 100;
          to = 100;
        } else if (state.config.finishRule === "bounce_back") {
          landed = 100 - (target - 100);
          to = landed;
          trigger = "bounce";
          msg = `${active.name} rolled ${die} and bounced back to ${to}.`;
        } else {
          landed = from;
          to = from;
          trigger = "stay";
          msg = `${active.name} rolled ${die} — needs exact roll to reach 100.`;
        }
      } else {
        landed = target;
        to = target;
      }

      if (CLASSIC_LADDERS[to]) {
        const dest = CLASSIC_LADDERS[to];
        msg = `${active.name} rolled ${die}, climbed ladder ${to} → ${dest}!`;
        to = dest;
        trigger = "ladder";
        events.push({ type: "ladder", message: msg });
      } else if (CLASSIC_SNAKES[to]) {
        const dest = CLASSIC_SNAKES[to];
        msg = `${active.name} rolled ${die}, slid down snake ${to} → ${dest}.`;
        to = dest;
        trigger = "snake";
        events.push({ type: "snake", message: msg });
      } else if (!msg) {
        msg = `${active.name} rolled ${die} and moved to ${to}.`;
      }
    }

    active.position = to;
    let phase: "playing" | "finished" = "playing";
    const winnerIds = [...state.winnerIds];

    if (to === 100) {
      phase = "finished";
      winnerIds.push(active.id);
      msg = `${active.name} reached square 100 and won!`;
      events.push({ type: "win", message: msg });
    }

    const bonusRoll = phase === "playing" && state.config.bonusOnSix && die === 6;
    const nextTurn = bonusRoll ? state.turnIndex : (state.turnIndex + 1) % players.length;

    const nextState: SnakesState = {
      ...state,
      players,
      turnIndex: nextTurn,
      dice: die,
      winnerIds,
      phase,
      lastEvent: bonusRoll ? `${msg} Bonus roll!` : msg,
      history: [
        ...state.history,
        { playerId, name: active.name, dice: die, from, landed, to, trigger },
      ],
    };

    return {
      state: nextState,
      events,
      status: snakesLaddersModule.getStatus(nextState),
      notation: `${die}:${from}->${to}`,
    };
  },

  getStatus(state): GameStatus {
    if (state.phase === "finished") {
      return {
        phase: "finished",
        winnerIds: state.winnerIds,
        isDraw: false,
        reason: "Reached square 100",
      };
    }
    return { phase: "playing", winnerIds: [], isDraw: false };
  },

  serializePublicState(state) {
    return state;
  },

  getAiMove(state, playerId) {
    if (state.phase === "finished") return null;
    if (snakesLaddersModule.getCurrentPlayerId(state) !== playerId) return null;
    return { type: "roll" };
  },
};
