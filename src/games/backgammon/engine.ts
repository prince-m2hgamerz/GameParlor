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

export type BgSide = "w" | "b";

export interface BgConfig {
  doublingCube?: boolean;
}

export interface BgSingleStep {
  from: number | "bar"; // 0..23
  to: number | "off";   // 0..23
  die: number;
}

export interface BgState {
  /** Positive counts = White (moves 23 -> 0 -> off); negative counts = Black (moves 0 -> 23 -> off) */
  points: number[];
  bar: { w: number; b: number };
  off: { w: number; b: number };
  players: PlayerSeat[];
  sides: Record<string, BgSide>;
  turn: BgSide;
  dice: number[];        // remaining unused dice values this turn
  rolledDice: [number, number] | null;
  phaseStep: "roll" | "move" | "cube_response";
  cubeEnabled: boolean;
  cubeValue: number;
  cubeOwner: BgSide | null;
  pendingDoubleFrom: BgSide | null;
  history: Array<{ side: BgSide; text: string }>;
  lastStep?: { side: BgSide; from: number | "bar"; to: number | "off"; hit?: boolean; seq: number } | null;
  lastEvent: string;
  phase: "playing" | "finished";
  winnerId: string | null;
  winMultiplier: number;
}

export type BgMove =
  | { type: "roll"; values?: [number, number] }
  | { type: "step"; from: number | "bar"; to: number | "off"; die: number }
  | { type: "double_offer" }
  | { type: "double_accept" }
  | { type: "double_drop" };

export function initialBgPoints(): number[] {
  const pts = Array(24).fill(0);
  // White (+): 2 on 24pt (23), 5 on 13pt (12), 3 on 8pt (7), 5 on 6pt (5)
  pts[23] = 2;
  pts[12] = 5;
  pts[7] = 3;
  pts[5] = 5;
  // Black (-): mirror
  pts[0] = -2;
  pts[11] = -5;
  pts[16] = -3;
  pts[18] = -5;
  return pts;
}

function sign(side: BgSide) {
  return side === "w" ? 1 : -1;
}

function canBearOff(points: number[], bar: { w: number; b: number }, side: BgSide): boolean {
  if (bar[side] > 0) return false;
  if (side === "w") {
    for (let i = 6; i < 24; i++) if (points[i] > 0) return false;
    return true;
  } else {
    for (let i = 0; i < 18; i++) if (points[i] < 0) return false;
    return true;
  }
}

function isFarthestHomeChecker(points: number[], side: BgSide, idx: number): boolean {
  if (side === "w") {
    for (let i = idx + 1; i <= 5; i++) if (points[i] > 0) return false;
    return true;
  } else {
    for (let i = idx - 1; i >= 18; i--) if (points[i] < 0) return false;
    return true;
  }
}

function singleDieMoves(
  points: number[],
  bar: { w: number; b: number },
  side: BgSide,
  die: number
): BgSingleStep[] {
  const moves: BgSingleStep[] = [];
  const s = sign(side);

  // Mandatory bar re-entry first
  if (bar[side] > 0) {
    const dest = side === "w" ? 24 - die : die - 1;
    if (points[dest] * s >= -1) {
      moves.push({ from: "bar", to: dest, die });
    }
    return moves;
  }

  const bearOff = canBearOff(points, bar, side);
  for (let i = 0; i < 24; i++) {
    if (points[i] * s <= 0) continue;
    const dest = side === "w" ? i - die : i + die;
    if (dest >= 0 && dest <= 23) {
      if (points[dest] * s >= -1) {
        moves.push({ from: i, to: dest, die });
      }
    } else if (bearOff) {
      const exact = side === "w" ? i + 1 === die : 24 - i === die;
      const overshoot = side === "w" ? i + 1 < die : 24 - i < die;
      if (exact || (overshoot && isFarthestHomeChecker(points, side, i))) {
        moves.push({ from: i, to: "off", die });
      }
    }
  }
  return moves;
}

function applyRawStep(
  points: number[],
  bar: { w: number; b: number },
  off: { w: number; b: number },
  side: BgSide,
  step: BgSingleStep
) {
  const nextPts = [...points];
  const nextBar = { ...bar };
  const nextOff = { ...off };
  const s = sign(side);
  const opp: BgSide = side === "w" ? "b" : "w";

  if (step.from === "bar") nextBar[side]--;
  else nextPts[step.from] -= s;

  if (step.to === "off") {
    nextOff[side]++;
  } else {
    if (nextPts[step.to] === -s) {
      // Hit blot!
      nextPts[step.to] = 0;
      nextBar[opp]++;
    }
    nextPts[step.to] += s;
  }

  return { points: nextPts, bar: nextBar, off: nextOff };
}

/** Computes all legal first steps obeying Backgammon's max-dice & higher-die rules. */
export function getLegalBgSteps(
  points: number[],
  bar: { w: number; b: number },
  off: { w: number; b: number },
  side: BgSide,
  dice: number[]
): BgSingleStep[] {
  if (dice.length === 0) return [];
  const uniqueDice = Array.from(new Set(dice)).sort((a, b) => b - a);

  function maxPlayable(
    p: number[],
    b: { w: number; b: number },
    o: { w: number; b: number },
    rem: number[]
  ): { count: number; maxSingleDie: number } {
    if (rem.length === 0) return { count: 0, maxSingleDie: 0 };
    const uniq = Array.from(new Set(rem));
    let bestCount = 0;
    let bestSingle = 0;
    for (const d of uniq) {
      const mvs = singleDieMoves(p, b, side, d);
      if (mvs.length === 0) continue;
      const idx = rem.indexOf(d);
      const nextRem = rem.filter((_, i) => i !== idx);
      for (const mv of mvs) {
        const applied = applyRawStep(p, b, o, side, mv);
        const sub = maxPlayable(applied.points, applied.bar, applied.off, nextRem);
        const total = 1 + sub.count;
        if (total > bestCount) {
          bestCount = total;
          bestSingle = d;
        } else if (total === bestCount && total === 1 && d > bestSingle) {
          bestSingle = d;
        }
        // Short-circuit if we already achieved full dice usage
        if (bestCount === rem.length) return { count: bestCount, maxSingleDie: bestSingle };
      }
    }
    return { count: bestCount, maxSingleDie: bestSingle };
  }

  const target = maxPlayable(points, bar, off, dice);
  if (target.count === 0) return [];

  const valid: BgSingleStep[] = [];
  for (const d of uniqueDice) {
    const mvs = singleDieMoves(points, bar, side, d);
    const idx = dice.indexOf(d);
    const nextRem = dice.filter((_, i) => i !== idx);
    for (const mv of mvs) {
      const applied = applyRawStep(points, bar, off, side, mv);
      const sub = maxPlayable(applied.points, applied.bar, applied.off, nextRem);
      if (1 + sub.count === target.count) {
        if (target.count === 1 && dice.length === 2 && uniqueDice.length === 2) {
          if (d !== target.maxSingleDie) continue;
        }
        valid.push(mv);
      }
    }
  }
  return valid;
}

export function computePipCount(points: number[], bar: { w: number; b: number }, side: BgSide): number {
  let pips = bar[side] * 25;
  for (let i = 0; i < 24; i++) {
    if (side === "w" && points[i] > 0) pips += points[i] * (i + 1);
    if (side === "b" && points[i] < 0) pips += Math.abs(points[i]) * (24 - i);
  }
  return pips;
}

function evalBg(points: number[], bar: { w: number; b: number }, off: { w: number; b: number }, ai: BgSide): number {
  const opp: BgSide = ai === "w" ? "b" : "w";
  const s = sign(ai);
  let score = 0;
  score += off[ai] * 140 - off[opp] * 140;
  score += bar[opp] * 55 - bar[ai] * 65;
  score += (computePipCount(points, bar, opp) - computePipCount(points, bar, ai)) * 1.4;

  for (let i = 0; i < 24; i++) {
    const v = points[i] * s;
    if (v === 1) score -= 18; // blot penalty
    else if (v >= 2) score += 16; // made point
  }
  return score;
}

export const backgammonModule: GameModule<BgState, BgMove, BgConfig> = {
  meta: GAMES_BY_SLUG.backgammon as GameMetadata,

  createInitialState(players: PlayerSeat[], config: BgConfig = {}) {
    if (players.length !== 2) throw new Error("Backgammon requires exactly 2 players.");
    return {
      points: initialBgPoints(),
      bar: { w: 0, b: 0 },
      off: { w: 0, b: 0 },
      players,
      sides: { [players[0].id]: "w", [players[1].id]: "b" },
      turn: "w",
      dice: [],
      rolledDice: null,
      phaseStep: "roll",
      cubeEnabled: config.doublingCube ?? true,
      cubeValue: 1,
      cubeOwner: null,
      pendingDoubleFrom: null,
      history: [],
      lastStep: null,
      lastEvent: `${players[0].name} (White) to roll`,
      phase: "playing",
      winnerId: null,
      winMultiplier: 1,
    };
  },

  getCurrentPlayerId(state) {
    if (state.phase === "finished") return null;
    if (state.phaseStep === "cube_response" && state.pendingDoubleFrom) {
      const oppSide: BgSide = state.pendingDoubleFrom === "w" ? "b" : "w";
      return state.players.find((p) => state.sides[p.id] === oppSide)?.id ?? null;
    }
    return state.players.find((p) => state.sides[p.id] === state.turn)?.id ?? null;
  },

  getLegalMoves(state, playerId) {
    if (state.phase === "finished") return [];
    if (backgammonModule.getCurrentPlayerId(state) !== playerId) return [];
    if (state.phaseStep === "cube_response") {
      return [{ type: "double_accept" }, { type: "double_drop" }];
    }
    if (state.phaseStep === "roll") {
      const moves: BgMove[] = [{ type: "roll" }];
      const side = state.sides[playerId];
      if (state.cubeEnabled && state.cubeValue < 64 && (state.cubeOwner === null || state.cubeOwner === side)) {
        moves.push({ type: "double_offer" });
      }
      return moves;
    }
    return getLegalBgSteps(state.points, state.bar, state.off, state.turn, state.dice).map((s) => ({
      type: "step" as const,
      ...s,
    }));
  },

  validateMove(state, playerId, move): MoveValidationResult {
    if (state.phase === "finished") return { valid: false, reason: "Game is already over." };
    if (backgammonModule.getCurrentPlayerId(state) !== playerId) {
      return { valid: false, reason: "Not your turn." };
    }
    if (!move || typeof move !== "object") return { valid: false, reason: "Malformed move." };

    if (move.type === "double_offer") {
      const side = state.sides[playerId];
      if (state.phaseStep !== "roll" || !state.cubeEnabled || state.cubeValue >= 64 || (state.cubeOwner && state.cubeOwner !== side)) {
        return { valid: false, reason: "Cannot double right now." };
      }
      return { valid: true };
    }
    if (move.type === "double_accept" || move.type === "double_drop") {
      if (state.phaseStep !== "cube_response") return { valid: false, reason: "No pending double offer." };
      return { valid: true };
    }
    if (move.type === "roll") {
      if (state.phaseStep !== "roll") return { valid: false, reason: "Finish moving your dice first." };
      return { valid: true };
    }
    if (move.type === "step") {
      if (state.phaseStep !== "move") return { valid: false, reason: "Roll the dice first." };
      const legal = getLegalBgSteps(state.points, state.bar, state.off, state.turn, state.dice);
      if (!legal.some((s) => s.from === move.from && s.to === move.to && s.die === move.die)) {
        return { valid: false, reason: "Illegal backgammon step (obey bar, blocks, max-dice, and higher-die rules)." };
      }
      return { valid: true };
    }
    return { valid: false, reason: "Unknown action." };
  },

  applyMove(state, playerId, move, rng = Math.random): MoveResult<BgState> {
    const check = backgammonModule.validateMove(state, playerId, move);
    if (!check.valid) throw new Error(check.reason || "Invalid Backgammon move");

    const side = state.sides[playerId];
    const opp: BgSide = side === "w" ? "b" : "w";

    if (move.type === "double_offer") {
      const next: BgState = {
        ...state,
        phaseStep: "cube_response",
        pendingDoubleFrom: side,
        lastEvent: `${side === "w" ? "White" : "Black"} offered to double to ${state.cubeValue * 2}`,
        history: [...state.history, { side, text: `Doubles to ${state.cubeValue * 2}` }],
      };
      return { state: next, events: [{ type: "double", message: next.lastEvent }], status: backgammonModule.getStatus(next) };
    }

    if (move.type === "double_accept") {
      const nextVal = state.cubeValue * 2;
      const next: BgState = {
        ...state,
        cubeValue: nextVal,
        cubeOwner: side,
        pendingDoubleFrom: null,
        phaseStep: "roll",
        lastEvent: `${side === "w" ? "White" : "Black"} accepted the ${nextVal}-cube.`,
        history: [...state.history, { side, text: `Takes ${nextVal}-cube` }],
      };
      return { state: next, events: [{ type: "cube_accept", message: next.lastEvent }], status: backgammonModule.getStatus(next) };
    }

    if (move.type === "double_drop") {
      const winner = state.players.find((p) => state.sides[p.id] === state.pendingDoubleFrom)!;
      const next: BgState = {
        ...state,
        pendingDoubleFrom: null,
        phase: "finished",
        winnerId: winner.id,
        winMultiplier: state.cubeValue,
        lastEvent: `${side === "w" ? "White" : "Black"} dropped the double — ${winner.name} wins (${state.cubeValue}×).`,
        history: [...state.history, { side, text: "Drops double" }],
      };
      return { state: next, events: [{ type: "win", message: next.lastEvent }], status: backgammonModule.getStatus(next) };
    }

    if (move.type === "roll") {
      const d1 = move.values?.[0] ?? Math.floor(rng() * 6) + 1;
      const d2 = move.values?.[1] ?? Math.floor(rng() * 6) + 1;
      const dice = d1 === d2 ? [d1, d1, d1, d1] : [d1, d2];
      const legal = getLegalBgSteps(state.points, state.bar, state.off, state.turn, dice);
      if (legal.length === 0) {
        const next: BgState = {
          ...state,
          rolledDice: [d1, d2],
          dice: [],
          turn: opp,
          phaseStep: "roll",
          lastEvent: `${side === "w" ? "White" : "Black"} rolled ${d1}-${d2} — blocked, turn passes.`,
          history: [...state.history, { side, text: `${d1}-${d2} (blocked)` }],
        };
        return { state: next, events: [{ type: "blocked", message: next.lastEvent }], status: backgammonModule.getStatus(next) };
      }
      const next: BgState = {
        ...state,
        rolledDice: [d1, d2],
        dice,
        phaseStep: "move",
        lastEvent: `${side === "w" ? "White" : "Black"} rolled ${d1}-${d2}${d1 === d2 ? " (doubles!)" : ""}`,
        history: [...state.history, { side, text: `Rolled ${d1}-${d2}` }],
      };
      return { state: next, events: [{ type: "roll", message: next.lastEvent }], status: backgammonModule.getStatus(next) };
    }

    // Apply single checker step
    const applied = applyRawStep(state.points, state.bar, state.off, side, move);
    const dieIdx = state.dice.indexOf(move.die);
    const remDice = state.dice.filter((_, i) => i !== dieIdx);
    const hitOpponent = applied.bar[opp] > state.bar[opp];

    if (applied.off[side] === 15) {
      const gammon = applied.off[opp] === 0;
      const mult = state.cubeValue * (gammon ? 2 : 1);
      const next: BgState = {
        ...state,
        ...applied,
        dice: [],
        phase: "finished",
        winnerId: playerId,
        winMultiplier: mult,
        lastEvent: `${side === "w" ? "White" : "Black"} bore off all 15 checkers${gammon ? " (Gammon!)" : ""}!`,
        history: [...state.history, { side, text: `${move.from === "bar" ? "bar" : move.from + 1}→off (${move.die})` }],
      };
      return { state: next, events: [{ type: "win", message: next.lastEvent }], status: backgammonModule.getStatus(next) };
    }

    const nextLegal = getLegalBgSteps(applied.points, applied.bar, applied.off, side, remDice);
    const turnDone = remDice.length === 0 || nextLegal.length === 0;
    const notation = `${move.from === "bar" ? "bar" : move.from + 1}/${move.to === "off" ? "off" : move.to + 1}${hitOpponent ? "*" : ""}`;

    const next: BgState = {
      ...state,
      ...applied,
      dice: turnDone ? [] : remDice,
      turn: turnDone ? opp : side,
      phaseStep: turnDone ? "roll" : "move",
      lastEvent: turnDone
        ? remDice.length > 0
          ? `${notation} — remaining dice blocked, turn passes.`
          : `${notation} — ${opp === "w" ? "White" : "Black"} to roll.`
        : `${notation} — ${remDice.length} move${remDice.length > 1 ? "s" : ""} left.`,
      lastStep: {
        side,
        from: move.from,
        to: move.to,
        hit: hitOpponent,
        seq: state.history.length + 1,
      },
      history: [...state.history, { side, text: notation }],
    };

    return {
      state: next,
      events: [{ type: hitOpponent ? "capture" : "move", message: next.lastEvent }],
      status: backgammonModule.getStatus(next),
      notation,
    };
  },

  getStatus(state): GameStatus {
    if (state.phase === "finished") {
      return {
        phase: "finished",
        winnerIds: state.winnerId ? [state.winnerId] : [],
        isDraw: false,
        reason: state.lastEvent,
      };
    }
    return { phase: "playing", winnerIds: [], isDraw: false };
  },

  serializePublicState(state) {
    return state;
  },

  getAiMove(state, playerId, difficulty: AIDifficulty, rng = Math.random) {
    if (state.phase === "finished" || backgammonModule.getCurrentPlayerId(state) !== playerId) return null;
    if (state.phaseStep === "cube_response") {
      const side = state.sides[playerId];
      const opp: BgSide = side === "w" ? "b" : "w";
      const diff = computePipCount(state.points, state.bar, opp) - computePipCount(state.points, state.bar, side);
      return diff >= -18 ? { type: "double_accept" } : { type: "double_drop" };
    }
    if (state.phaseStep === "roll") return { type: "roll" };

    const steps = getLegalBgSteps(state.points, state.bar, state.off, state.turn, state.dice);
    if (steps.length === 0) return null;
    if (difficulty === "easy" || difficulty === "beginner") {
      const pick = steps[Math.floor(rng() * steps.length)];
      return { type: "step", ...pick };
    }

    let bestScore = -Infinity;
    let best = steps[0];
    for (const s of steps) {
      const applied = applyRawStep(state.points, state.bar, state.off, state.turn, s);
      const val =
        evalBg(applied.points, applied.bar, applied.off, state.turn) +
        (difficulty === "medium" ? (rng() - 0.5) * 18 : 0);
      if (val > bestScore) {
        bestScore = val;
        best = s;
      }
    }
    return { type: "step", ...best };
  },
};
