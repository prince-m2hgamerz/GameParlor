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

export type ReversiDisc = "B" | "W";

export interface ReversiState {
  board: Array<Array<ReversiDisc | null>>; // 8x8
  players: PlayerSeat[];
  discs: Record<string, ReversiDisc>;
  turn: ReversiDisc;
  lastMove: { row: number; col: number; flipped: Array<[number, number]> } | null;
  lastEvent: string;
  history: Array<{ disc: ReversiDisc; row: number; col: number; flipped: number; pass?: boolean }>;
  counts: { B: number; W: number };
  phase: "playing" | "finished";
  winnerId: string | null;
  isDraw: boolean;
}

export type ReversiMove = { type: "place"; row: number; col: number };

const DIRS: Array<[number, number]> = [
  [-1, -1], [-1, 0], [-1, 1],
  [0, -1],           [0, 1],
  [1, -1],  [1, 0],  [1, 1],
];

const POS_WEIGHTS = [
  [120, -20, 20,  5,  5, 20, -20, 120],
  [-20, -40, -5, -5, -5, -5, -40, -20],
  [ 20,  -5, 15,  3,  3, 15,  -5,  20],
  [  5,  -5,  3,  3,  3,  3,  -5,   5],
  [  5,  -5,  3,  3,  3,  3,  -5,   5],
  [ 20,  -5, 15,  3,  3, 15,  -5,  20],
  [-20, -40, -5, -5, -5, -5, -40, -20],
  [120, -20, 20,  5,  5, 20, -20, 120],
];

export function getFlips(
  board: Array<Array<ReversiDisc | null>>,
  row: number,
  col: number,
  disc: ReversiDisc
): Array<[number, number]> {
  if (row < 0 || row >= 8 || col < 0 || col >= 8 || board[row][col] !== null) return [];
  const opp: ReversiDisc = disc === "B" ? "W" : "B";
  const allFlips: Array<[number, number]> = [];
  for (const [dr, dc] of DIRS) {
    const line: Array<[number, number]> = [];
    let r = row + dr;
    let c = col + dc;
    while (r >= 0 && r < 8 && c >= 0 && c < 8 && board[r][c] === opp) {
      line.push([r, c]);
      r += dr;
      c += dc;
    }
    if (line.length > 0 && r >= 0 && r < 8 && c >= 0 && c < 8 && board[r][c] === disc) {
      allFlips.push(...line);
    }
  }
  return allFlips;
}

export function getLegalReversiMoves(
  board: Array<Array<ReversiDisc | null>>,
  disc: ReversiDisc
): ReversiMove[] {
  const moves: ReversiMove[] = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (getFlips(board, r, c, disc).length > 0) moves.push({ type: "place", row: r, col: c });
    }
  }
  return moves;
}

function countDiscs(board: Array<Array<ReversiDisc | null>>): { B: number; W: number } {
  let B = 0;
  let W = 0;
  for (const row of board) {
    for (const v of row) {
      if (v === "B") B++;
      else if (v === "W") W++;
    }
  }
  return { B, W };
}

function evalReversi(board: Array<Array<ReversiDisc | null>>, ai: ReversiDisc): number {
  const opp: ReversiDisc = ai === "B" ? "W" : "B";
  let score = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (board[r][c] === ai) score += POS_WEIGHTS[r][c];
      else if (board[r][c] === opp) score -= POS_WEIGHTS[r][c];
    }
  }
  const myMob = getLegalReversiMoves(board, ai).length;
  const oppMob = getLegalReversiMoves(board, opp).length;
  score += (myMob - oppMob) * 6;
  return score;
}

function alphabetaReversi(
  board: Array<Array<ReversiDisc | null>>,
  turn: ReversiDisc,
  depth: number,
  alpha: number,
  beta: number,
  ai: ReversiDisc
): number {
  const opp: ReversiDisc = turn === "B" ? "W" : "B";
  const moves = getLegalReversiMoves(board, turn);
  if (depth === 0) return evalReversi(board, ai);
  if (moves.length === 0) {
    const oppMoves = getLegalReversiMoves(board, opp);
    if (oppMoves.length === 0) {
      const c = countDiscs(board);
      const diff = ai === "B" ? c.B - c.W : c.W - c.B;
      return diff === 0 ? 0 : diff > 0 ? 10000 + diff : -10000 + diff;
    }
    return alphabetaReversi(board, opp, depth - 1, alpha, beta, ai);
  }

  if (turn === ai) {
    let best = -Infinity;
    for (const m of moves) {
      const nb = board.map((r) => [...r]);
      nb[m.row][m.col] = turn;
      for (const [fr, fc] of getFlips(board, m.row, m.col, turn)) nb[fr][fc] = turn;
      const val = alphabetaReversi(nb, opp, depth - 1, alpha, beta, ai);
      if (val > best) best = val;
      if (val > alpha) alpha = val;
      if (alpha >= beta) break;
    }
    return best;
  } else {
    let best = Infinity;
    for (const m of moves) {
      const nb = board.map((r) => [...r]);
      nb[m.row][m.col] = turn;
      for (const [fr, fc] of getFlips(board, m.row, m.col, turn)) nb[fr][fc] = turn;
      const val = alphabetaReversi(nb, opp, depth - 1, alpha, beta, ai);
      if (val < best) best = val;
      if (val < beta) beta = val;
      if (alpha >= beta) break;
    }
    return best;
  }
}

export const reversiModule: GameModule<ReversiState, ReversiMove> = {
  meta: GAMES_BY_SLUG.reversi as GameMetadata,

  createInitialState(players: PlayerSeat[]) {
    if (players.length !== 2) throw new Error("Reversi requires exactly 2 players.");
    const board: Array<Array<ReversiDisc | null>> = Array.from({ length: 8 }, () =>
      Array(8).fill(null)
    );
    board[3][3] = "W";
    board[3][4] = "B";
    board[4][3] = "B";
    board[4][4] = "W";
    return {
      board,
      players,
      discs: { [players[0].id]: "B", [players[1].id]: "W" },
      turn: "B",
      lastMove: null,
      lastEvent: "Black moves first",
      history: [],
      counts: { B: 2, W: 2 },
      phase: "playing",
      winnerId: null,
      isDraw: false,
    };
  },

  getCurrentPlayerId(state) {
    if (state.phase === "finished") return null;
    return state.players.find((p) => state.discs[p.id] === state.turn)?.id ?? null;
  },

  getLegalMoves(state, playerId) {
    if (state.phase === "finished") return [];
    if (reversiModule.getCurrentPlayerId(state) !== playerId) return [];
    return getLegalReversiMoves(state.board, state.turn);
  },

  validateMove(state, playerId, move): MoveValidationResult {
    if (state.phase === "finished") return { valid: false, reason: "Game is already over." };
    if (reversiModule.getCurrentPlayerId(state) !== playerId) {
      return { valid: false, reason: "Not your turn." };
    }
    if (!move || move.type !== "place") return { valid: false, reason: "Invalid move." };
    if (getFlips(state.board, move.row, move.col, state.turn).length === 0) {
      return { valid: false, reason: "Placement must flip at least one opponent disc." };
    }
    return { valid: true };
  },

  applyMove(state, playerId, move): MoveResult<ReversiState> {
    const check = reversiModule.validateMove(state, playerId, move);
    if (!check.valid) throw new Error(check.reason || "Invalid Reversi move");

    const board = state.board.map((r) => [...r]);
    const flipped = getFlips(state.board, move.row, move.col, state.turn);
    board[move.row][move.col] = state.turn;
    for (const [fr, fc] of flipped) board[fr][fc] = state.turn;

    const counts = countDiscs(board);
    const opp: ReversiDisc = state.turn === "B" ? "W" : "B";
    const oppMoves = getLegalReversiMoves(board, opp);
    const myMoves = getLegalReversiMoves(board, state.turn);
    const history = [...state.history, { disc: state.turn, row: move.row, col: move.col, flipped: flipped.length }];
    const events: MoveResult<ReversiState>["events"] = [
      { type: "flip", message: `Flipped ${flipped.length} disc${flipped.length === 1 ? "" : "s"}` },
    ];

    let nextTurn: ReversiDisc = opp;
    let phase: "playing" | "finished" = "playing";
    let winnerId: string | null = null;
    let isDraw = false;
    let lastEvent = `${opp === "B" ? "Black" : "White"} to move`;

    if (oppMoves.length === 0 && myMoves.length === 0) {
      phase = "finished";
      if (counts.B > counts.W) {
        winnerId = state.players.find((p) => state.discs[p.id] === "B")!.id;
        lastEvent = `Game over — Black wins ${counts.B}–${counts.W}`;
      } else if (counts.W > counts.B) {
        winnerId = state.players.find((p) => state.discs[p.id] === "W")!.id;
        lastEvent = `Game over — White wins ${counts.W}–${counts.B}`;
      } else {
        isDraw = true;
        lastEvent = `Game over — Draw ${counts.B}–${counts.W}`;
      }
      events.push({ type: "win", message: lastEvent });
    } else if (oppMoves.length === 0) {
      nextTurn = state.turn;
      history.push({ disc: opp, row: -1, col: -1, flipped: 0, pass: true });
      lastEvent = `${opp === "B" ? "Black" : "White"} has no legal moves — turn passes!`;
      events.push({ type: "pass", message: lastEvent });
    }

    const nextState: ReversiState = {
      ...state,
      board,
      turn: nextTurn,
      lastMove: { row: move.row, col: move.col, flipped },
      lastEvent,
      history,
      counts,
      phase,
      winnerId,
      isDraw,
    };

    const colL = String.fromCharCode(65 + move.col);
    return {
      state: nextState,
      events,
      status: reversiModule.getStatus(nextState),
      notation: `${state.turn}:${colL}${move.row + 1}`,
    };
  },

  getStatus(state): GameStatus {
    if (state.phase === "finished") {
      return {
        phase: "finished",
        winnerIds: state.winnerId ? [state.winnerId] : [],
        isDraw: state.isDraw,
        reason: state.lastEvent,
      };
    }
    return { phase: "playing", winnerIds: [], isDraw: false };
  },

  serializePublicState(state) {
    return state;
  },

  getAiMove(state, playerId, difficulty: AIDifficulty, rng = Math.random) {
    if (state.phase === "finished" || reversiModule.getCurrentPlayerId(state) !== playerId) return null;
    const moves = getLegalReversiMoves(state.board, state.turn);
    if (moves.length === 0) return null;
    if (difficulty === "easy" || difficulty === "beginner") {
      return moves[Math.floor(rng() * moves.length)];
    }
    const ai = state.discs[playerId];
    const opp: ReversiDisc = ai === "B" ? "W" : "B";
    const depth = difficulty === "medium" ? 2 : 3;
    let best = -Infinity;
    let choice = moves[0];
    for (const m of moves) {
      const nb = state.board.map((r) => [...r]);
      nb[m.row][m.col] = ai;
      for (const [fr, fc] of getFlips(state.board, m.row, m.col, ai)) nb[fr][fc] = ai;
      const val =
        alphabetaReversi(nb, opp, depth - 1, -Infinity, Infinity, ai) +
        (difficulty === "medium" ? (rng() - 0.5) * 20 : 0);
      if (val > best) {
        best = val;
        choice = m;
      }
    }
    return choice;
  },
};
