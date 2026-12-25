import type {
  AIDifficulty,
  GameMetadata,
  GameModule,
  GameStatus,
  MoveResult,
  MoveValidationResult,
  PlayerSeat,
} from "@/games/types";
import { GAMES_BY_SLUG } from "@/games/registry";

export type LudoColor = "red" | "green" | "yellow" | "blue";

export const LUDO_COLORS: LudoColor[] = ["red", "green", "yellow", "blue"];

export const LUDO_COLOR_HEX: Record<LudoColor, string> = {
  red: "#b94a3e",
  green: "#4f7c58",
  yellow: "#d4a63a",
  blue: "#3d6b99",
};

// Starting outer loop index (0..51) clockwise for each corner
export const START_INDEX: Record<LudoColor, number> = {
  red: 0,
  green: 13,
  yellow: 26,
  blue: 39,
};

// Safe cells on the 52-cell outer track: 4 starting squares + 4 star squares
export const SAFE_TRACK_INDICES = new Set<number>([0, 8, 13, 21, 26, 34, 39, 47]);
export const STAR_TRACK_INDICES = new Set<number>([8, 21, 34, 47]);

export interface LudoConfig {
  threeSixesForfeit?: boolean;
  bonusOnCapture?: boolean;
  bonusOnFinish?: boolean;
  safePairsBlock?: boolean;
}

export interface LudoPlayerState {
  id: string;
  name: string;
  color: LudoColor;
  /** Progress per token (4 tokens): -1 = base, 0..50 = outer loop, 51..55 = home column, 56 = finished */
  tokens: [number, number, number, number];
  finishedCount: number;
  captures: number;
}

export interface LudoMoveLog {
  playerId: string;
  color: LudoColor;
  action: "roll" | "move" | "skip" | "forfeit_sixes";
  dice?: number;
  tokenIndex?: number;
  fromProgress?: number;
  toProgress?: number;
  captured?: { color: LudoColor; tokenIndex: number };
}

export interface LudoState {
  players: LudoPlayerState[];
  turnIndex: number;
  dice: number | null;
  phaseStep: "roll" | "move";
  consecutiveSixes: number;
  config: Required<LudoConfig>;
  winnerIds: string[];
  phase: "playing" | "finished";
  lastEvent: string;
  moveHistory: LudoMoveLog[];
  lastCapture: { color: LudoColor; tokenIndex: number; trackIndex: number } | null;
}

export type LudoMove =
  | { type: "roll"; value?: number }
  | { type: "move"; tokenIndex: number };

export function toGlobalTrackIndex(color: LudoColor, progress: number): number | null {
  if (progress < 0 || progress > 50) return null;
  return (START_INDEX[color] + progress) % 52;
}

function defaultColorsForCount(count: number): LudoColor[] {
  if (count === 2) return ["red", "yellow"];
  if (count === 3) return ["red", "green", "yellow"];
  return ["red", "green", "yellow", "blue"];
}

function isTrackBlockedByEnemyPair(
  state: LudoState,
  targetTrack: number,
  movingColor: LudoColor
): boolean {
  if (!state.config.safePairsBlock) return false;
  for (const p of state.players) {
    if (p.color === movingColor) continue;
    let count = 0;
    for (const prog of p.tokens) {
      if (toGlobalTrackIndex(p.color, prog) === targetTrack) count++;
    }
    if (count >= 2) return true;
  }
  return false;
}

export function getMovableTokens(state: LudoState, player: LudoPlayerState, die: number): number[] {
  const movable: number[] = [];
  for (let i = 0; i < 4; i++) {
    const prog = player.tokens[i];
    if (prog === 56) continue;
    if (prog === -1) {
      if (die === 6) {
        const startTrack = START_INDEX[player.color];
        if (!isTrackBlockedByEnemyPair(state, startTrack, player.color)) {
          movable.push(i);
        }
      }
      continue;
    }
    const nextProg = prog + die;
    if (nextProg > 56) continue; // Exact roll required
    // Check blockades on outer loop
    if (state.config.safePairsBlock && nextProg <= 50) {
      let blocked = false;
      for (let step = 1; step <= die; step++) {
        const interim = prog + step;
        if (interim <= 50) {
          const t = toGlobalTrackIndex(player.color, interim)!;
          if (isTrackBlockedByEnemyPair(state, t, player.color)) {
            blocked = true;
            break;
          }
        }
      }
      if (blocked) continue;
    }
    movable.push(i);
  }
  return movable;
}

function advanceTurn(state: LudoState): number {
  const n = state.players.length;
  for (let offset = 1; offset <= n; offset++) {
    const idx = (state.turnIndex + offset) % n;
    if (state.players[idx].finishedCount < 4) return idx;
  }
  return state.turnIndex;
}

function scoreLudoTokenMove(
  state: LudoState,
  player: LudoPlayerState,
  tokenIndex: number,
  die: number
): number {
  const prog = player.tokens[tokenIndex];
  const nextProg = prog === -1 ? 0 : prog + die;
  let score = 0;

  // Finishing a token is highest priority
  if (nextProg === 56) score += 120;
  // Leaving base is very valuable
  if (prog === -1) score += 75;
  // Entering home column protects token
  if (prog <= 50 && nextProg > 50) score += 55;
  // Advance further tokens proportionally
  score += Math.max(0, nextProg) * 0.8;

  if (nextProg >= 0 && nextProg <= 50) {
    const nextTrack = toGlobalTrackIndex(player.color, nextTrackOrZero(nextProg))!;
    // Check capture opportunity
    if (!SAFE_TRACK_INDICES.has(nextTrack)) {
      for (const opp of state.players) {
        if (opp.color === player.color) continue;
        for (const op of opp.tokens) {
          if (toGlobalTrackIndex(opp.color, op) === nextTrack) {
            score += 95 + op * 0.6;
          }
        }
      }
    } else {
      // Landing on safe star/start square reduces danger
      score += 24;
    }

    // Penalize moving into enemy strike range (1..6 behind) unless safe
    if (!SAFE_TRACK_INDICES.has(nextTrack)) {
      let threatCount = 0;
      for (const opp of state.players) {
        if (opp.color === player.color) continue;
        for (const op of opp.tokens) {
          const ot = toGlobalTrackIndex(opp.color, op);
          if (ot === null) continue;
          const dist = (nextTrack - ot + 52) % 52;
          if (dist >= 1 && dist <= 6) threatCount++;
        }
      }
      score -= threatCount * 18;
    }
  }

  // Reward escaping danger from current square
  if (prog >= 0 && prog <= 50) {
    const curTrack = toGlobalTrackIndex(player.color, prog)!;
    if (!SAFE_TRACK_INDICES.has(curTrack)) {
      for (const opp of state.players) {
        if (opp.color === player.color) continue;
        for (const op of opp.tokens) {
          const ot = toGlobalTrackIndex(opp.color, op);
          if (ot === null) continue;
          const dist = (curTrack - ot + 52) % 52;
          if (dist >= 1 && dist <= 6) score += 16;
        }
      }
    }
  }

  return score;
}

function nextTrackOrZero(p: number): number {
  return p < 0 ? 0 : p;
}

export const ludoModule: GameModule<LudoState, LudoMove, LudoConfig> = {
  meta: GAMES_BY_SLUG.ludo as GameMetadata,

  createInitialState(players: PlayerSeat[], config: LudoConfig = {}) {
    if (players.length < 2 || players.length > 4) {
      throw new Error("Ludo supports 2 to 4 players.");
    }
    const assignedColors = defaultColorsForCount(players.length);
    const ludoPlayers: LudoPlayerState[] = players.map((p, idx) => ({
      id: p.id,
      name: p.name,
      color: assignedColors[idx],
      tokens: [-1, -1, -1, -1],
      finishedCount: 0,
      captures: 0,
    }));

    return {
      players: ludoPlayers,
      turnIndex: 0,
      dice: null,
      phaseStep: "roll",
      consecutiveSixes: 0,
      config: {
        threeSixesForfeit: config.threeSixesForfeit ?? true,
        bonusOnCapture: config.bonusOnCapture ?? true,
        bonusOnFinish: config.bonusOnFinish ?? true,
        safePairsBlock: config.safePairsBlock ?? false,
      },
      winnerIds: [],
      phase: "playing",
      lastEvent: `${ludoPlayers[0].name} (${ludoPlayers[0].color}) to roll`,
      moveHistory: [],
      lastCapture: null,
    };
  },

  getCurrentPlayerId(state) {
    if (state.phase === "finished") return null;
    return state.players[state.turnIndex]?.id ?? null;
  },

  getLegalMoves(state, playerId) {
    if (state.phase === "finished") return [];
    const active = state.players[state.turnIndex];
    if (!active || active.id !== playerId) return [];
    if (state.phaseStep === "roll") return [{ type: "roll" }];
    if (state.dice === null) return [];
    return getMovableTokens(state, active, state.dice).map((tokenIndex) => ({
      type: "move",
      tokenIndex,
    }));
  },

  validateMove(state, playerId, move): MoveValidationResult {
    if (state.phase === "finished") return { valid: false, reason: "Game is already finished." };
    const active = state.players[state.turnIndex];
    if (!active || active.id !== playerId) return { valid: false, reason: "Not your turn." };
    if (!move || typeof move !== "object") return { valid: false, reason: "Invalid move payload." };

    if (move.type === "roll") {
      if (state.phaseStep !== "roll") return { valid: false, reason: "You must move a token first." };
      return { valid: true };
    }
    if (move.type === "move") {
      if (state.phaseStep !== "move" || state.dice === null) {
        return { valid: false, reason: "Roll the die first." };
      }
      if (!Number.isInteger(move.tokenIndex) || move.tokenIndex < 0 || move.tokenIndex > 3) {
        return { valid: false, reason: "Token index must be 0–3." };
      }
      const movable = getMovableTokens(state, active, state.dice);
      if (!movable.includes(move.tokenIndex)) {
        return { valid: false, reason: "Selected token cannot legally move with this roll." };
      }
      return { valid: true };
    }
    return { valid: false, reason: "Unknown Ludo action." };
  },

  applyMove(state, playerId, move, rng = Math.random): MoveResult<LudoState> {
    const check = ludoModule.validateMove(state, playerId, move);
    if (!check.valid) throw new Error(check.reason || "Invalid Ludo move");

    const players = state.players.map((p) => ({
      ...p,
      tokens: [...p.tokens] as [number, number, number, number],
    }));
    const active = players[state.turnIndex];
    const events: MoveResult<LudoState>["events"] = [];

    if (move.type === "roll") {
      const die =
        move.value && Number.isInteger(move.value) && move.value >= 1 && move.value <= 6
          ? move.value
          : Math.floor(rng() * 6) + 1;
      const nextSixes = die === 6 ? state.consecutiveSixes + 1 : 0;

      // Three consecutive sixes forfeit
      if (state.config.threeSixesForfeit && nextSixes >= 3) {
        const nextTurn = advanceTurn(state);
        const msg = `${active.name} rolled three 6s in a row — turn forfeited.`;
        events.push({ type: "forfeit", message: msg, payload: { dice: die } });
        const nextState: LudoState = {
          ...state,
          players,
          dice: die,
          phaseStep: "roll",
          turnIndex: nextTurn,
          consecutiveSixes: 0,
          lastEvent: msg,
          lastCapture: null,
          moveHistory: [
            ...state.moveHistory,
            { playerId, color: active.color, action: "forfeit_sixes", dice: die },
          ],
        };
        return { state: nextState, events, status: ludoModule.getStatus(nextState), notation: `${active.color[0].toUpperCase()}:6×3` };
      }

      const movable = getMovableTokens({ ...state, players }, active, die);
      events.push({ type: "roll", message: `${active.name} rolled ${die}`, payload: { dice: die } });

      if (movable.length === 0) {
        const nextTurn = advanceTurn(state);
        const msg = `${active.name} rolled ${die} — no legal moves.`;
        const nextState: LudoState = {
          ...state,
          players,
          dice: die,
          phaseStep: "roll",
          turnIndex: nextTurn,
          consecutiveSixes: 0,
          lastEvent: msg,
          lastCapture: null,
          moveHistory: [
            ...state.moveHistory,
            { playerId, color: active.color, action: "skip", dice: die },
          ],
        };
        return { state: nextState, events, status: ludoModule.getStatus(nextState), notation: `${active.color[0].toUpperCase()}:${die}(pass)` };
      }

      const nextState: LudoState = {
        ...state,
        players,
        dice: die,
        phaseStep: "move",
        consecutiveSixes: nextSixes,
        lastEvent: `${active.name} rolled ${die} — select a token`,
        lastCapture: null,
        moveHistory: [
          ...state.moveHistory,
          { playerId, color: active.color, action: "roll", dice: die },
        ],
      };
      return { state: nextState, events, status: ludoModule.getStatus(nextState), notation: `${active.color[0].toUpperCase()}:${die}` };
    }

    // Token movement
    const die = state.dice!;
    const fromProg = active.tokens[move.tokenIndex];
    const toProg = fromProg === -1 ? 0 : fromProg + die;
    active.tokens[move.tokenIndex] = toProg;

    let capturedInfo: { color: LudoColor; tokenIndex: number; trackIndex: number } | null = null;
    let finishedNow = false;

    if (toProg === 56) {
      active.finishedCount += 1;
      finishedNow = true;
      events.push({ type: "finish", message: `${active.name}'s token #${move.tokenIndex + 1} reached home!` });
    } else if (toProg >= 0 && toProg <= 50) {
      const targetTrack = toGlobalTrackIndex(active.color, toProg)!;
      if (!SAFE_TRACK_INDICES.has(targetTrack)) {
        for (const opp of players) {
          if (opp.color === active.color) continue;
          for (let i = 0; i < 4; i++) {
            if (toGlobalTrackIndex(opp.color, opp.tokens[i]) === targetTrack) {
              opp.tokens[i] = -1;
              active.captures += 1;
              capturedInfo = { color: opp.color, tokenIndex: i, trackIndex: targetTrack };
              events.push({
                type: "capture",
                message: `${active.name} captured ${opp.name}'s token!`,
              });
              break;
            }
          }
          if (capturedInfo) break;
        }
      }
    }

    const winnerIds = [...state.winnerIds];
    let phase: "playing" | "finished" = "playing";
    if (active.finishedCount === 4 && !winnerIds.includes(active.id)) {
      winnerIds.push(active.id);
      phase = "finished";
      events.push({ type: "win", message: `${active.name} wins the Ludo match!` });
    }

    const grantBonus =
      phase === "playing" &&
      (die === 6 ||
        (capturedInfo !== null && state.config.bonusOnCapture) ||
        (finishedNow && state.config.bonusOnFinish));

    const nextTurn = grantBonus ? state.turnIndex : advanceTurn({ ...state, players });
    const msg = finishedNow
      ? `${active.name} brought a token home${grantBonus ? " — bonus roll!" : ""}`
      : capturedInfo
        ? `${active.name} captured a rival token${grantBonus ? " — bonus roll!" : ""}`
        : fromProg === -1
          ? `${active.name} launched token #${move.tokenIndex + 1}${grantBonus ? " — roll again!" : ""}`
          : `${active.name} moved token #${move.tokenIndex + 1} by ${die}${grantBonus ? " — roll again!" : ""}`;

    const nextState: LudoState = {
      ...state,
      players,
      turnIndex: nextTurn,
      dice: grantBonus ? null : die,
      phaseStep: "roll",
      consecutiveSixes: die === 6 ? state.consecutiveSixes : 0,
      winnerIds,
      phase,
      lastEvent: msg,
      lastCapture: capturedInfo,
      moveHistory: [
        ...state.moveHistory,
        {
          playerId,
          color: active.color,
          action: "move",
          dice: die,
          tokenIndex: move.tokenIndex,
          fromProgress: fromProg,
          toProgress: toProg,
          captured: capturedInfo
            ? { color: capturedInfo.color, tokenIndex: capturedInfo.tokenIndex }
            : undefined,
        },
      ],
    };

    return {
      state: nextState,
      events,
      status: ludoModule.getStatus(nextState),
      notation: `${active.color[0].toUpperCase()}#${move.tokenIndex + 1}:${fromProg === -1 ? "OUT" : fromProg}->${toProg}${capturedInfo ? "x" : ""}`,
    };
  },

  getStatus(state): GameStatus {
    if (state.phase === "finished") {
      return {
        phase: "finished",
        winnerIds: state.winnerIds,
        isDraw: false,
        reason: "All four tokens reached home",
      };
    }
    return { phase: "playing", winnerIds: [], isDraw: false };
  },

  serializePublicState(state) {
    return state;
  },

  getAiMove(state, playerId, difficulty: AIDifficulty, rng = Math.random) {
    if (state.phase === "finished") return null;
    const active = state.players[state.turnIndex];
    if (!active || active.id !== playerId) return null;
    if (state.phaseStep === "roll") return { type: "roll" };
    if (state.dice === null) return null;
    const movable = getMovableTokens(state, active, state.dice);
    if (movable.length === 0) return null;
    if (movable.length === 1 || difficulty === "easy" || difficulty === "beginner") {
      return { type: "move", tokenIndex: movable[Math.floor(rng() * movable.length)] };
    }
    const scored = movable.map((tokenIndex) => ({
      tokenIndex,
      score:
        scoreLudoTokenMove(state, active, tokenIndex, state.dice!) +
        (difficulty === "medium" ? (rng() - 0.5) * 28 : (rng() - 0.5) * 4),
    }));
    scored.sort((a, b) => b.score - a.score);
    return { type: "move", tokenIndex: scored[0].tokenIndex };
  },
};

/**
 * Maps a Ludo outer-track index (0..51) or home-column cell to 15x15 SVG grid coordinates (row, col).
 * Standard classic cross-shaped layout:
 * - Red yard top-left (0..5, 0..5), start at (6, 1) heading right
 * - Green yard top-right (0..5, 9..14), start at (1, 8) heading down
 * - Yellow yard bottom-right (9..14, 9..14), start at (8, 13) heading left
 * - Blue yard bottom-left (9..14, 0..5), start at (13, 6) heading up
 */
export const OUTER_TRACK_COORDS: Array<[number, number]> = [
  // 0..4 Red straight right
  [6, 1], [6, 2], [6, 3], [6, 4], [6, 5],
  // 5..10 up left side of top arm
  [5, 6], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6],
  // 11 top middle
  [0, 7],
  // 12..17 down right side of top arm (13 is Green start)
  [0, 8], [1, 8], [2, 8], [3, 8], [4, 8], [5, 8],
  // 18..23 right top side of right arm
  [6, 9], [6, 10], [6, 11], [6, 12], [6, 13], [6, 14],
  // 24 right middle
  [7, 14],
  // 25..30 left bottom side of right arm (26 is Yellow start)
  [8, 14], [8, 13], [8, 12], [8, 11], [8, 10], [8, 9],
  // 31..36 down right side of bottom arm
  [9, 8], [10, 8], [11, 8], [12, 8], [13, 8], [14, 8],
  // 37 bottom middle
  [14, 7],
  // 38..43 up left side of bottom arm (39 is Blue start)
  [14, 6], [13, 6], [12, 6], [11, 6], [10, 6], [9, 6],
  // 44..49 left bottom side of left arm
  [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0],
  // 50 left middle
  [7, 0],
  // 51 corner back to red
  [6, 0],
];

export const HOME_COLUMN_COORDS: Record<LudoColor, Array<[number, number]>> = {
  red: [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]],
  green: [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7]],
  yellow: [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]],
  blue: [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7]],
};

export const BASE_YARD_SPOTS: Record<LudoColor, Array<[number, number]>> = {
  red: [[1.6, 1.6], [1.6, 3.4], [3.4, 1.6], [3.4, 3.4]],
  green: [[1.6, 10.6], [1.6, 12.4], [3.4, 10.6], [3.4, 12.4]],
  yellow: [[10.6, 10.6], [10.6, 12.4], [12.4, 10.6], [12.4, 12.4]],
  blue: [[10.6, 1.6], [10.6, 3.4], [12.4, 1.6], [12.4, 3.4]],
};

export const FINISH_SPOTS: Record<LudoColor, [number, number]> = {
  red: [7, 6.2],
  green: [6.2, 7],
  yellow: [7, 7.8],
  blue: [7.8, 7],
};

export function getTokenGridCoord(
  color: LudoColor,
  progress: number,
  tokenIndex: number
): [number, number] {
  if (progress === -1) return BASE_YARD_SPOTS[color][tokenIndex];
  if (progress === 56) return FINISH_SPOTS[color];
  if (progress >= 51) return HOME_COLUMN_COORDS[color][progress - 51];
  return OUTER_TRACK_COORDS[toGlobalTrackIndex(color, progress)!];
}
