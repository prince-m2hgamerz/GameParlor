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

export const C4_ROWS = 6;
export const C4_COLS = 7;

export type C4Disc = "R" | "Y";

export interface C4State {
  board: Array<Array<C4Disc | null>>; // 6 rows (0 top..5 bottom) x 7 cols
  players: PlayerSeat[];
  discs: Record<string, C4Disc>;
  turnPlayerId: string;
  winningCells: Array<[number, number]> | null;
  lastMove: { row: number; col: number; disc: C4Disc } | null;
  history: Array<{ playerId: string; col: number; row: number; disc: C4Disc }>;
  phase: "playing" | "finished";
  winnerId: string | null;
  isDraw: boolean;
}

export type C4Move = { type: "drop"; col: number };

function findDropRow(board: Array<Array<C4Disc | null>>, col: number): number {
  for (let r = C4_ROWS - 1; r >= 0; r--) {
    if (board[r][col] === null) return r;
  }
  return -1;
}

export function findC4Win(
  board: Array<Array<C4Disc | null>>
): { disc: C4Disc; cells: Array<[number, number]> } | null {
  const dirs: Array<[number, number]> = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
  ];
  for (let r = 0; r < C4_ROWS; r++) {
    for (let c = 0; c < C4_COLS; c++) {
      const d = board[r][c];
      if (!d) continue;
      for (const [dr, dc] of dirs) {
        const er = r + dr * 3;
        const ec = c + dc * 3;
        if (er < 0 || er >= C4_ROWS || ec < 0 || ec >= C4_COLS) continue;
        if (
          board[r + dr][c + dc] === d &&
          board[r + dr * 2][c + dc * 2] === d &&
          board[er][ec] === d
        ) {
          return {
            disc: d,
            cells: [
              [r, c],
              [r + dr, c + dc],
              [r + dr * 2, c + dc * 2],
              [er, ec],
            ],
          };
        }
      }
    }
  }
  return null;
}

function scoreWindow(window: Array<C4Disc | null>, ai: C4Disc): number {
  const opp: C4Disc = ai === "R" ? "Y" : "R";
  let aiCount = 0;
  let oppCount = 0;
  let empty = 0;
  for (const v of window) {
    if (v === ai) aiCount++;
    else if (v === opp) oppCount++;
    else empty++;
  }
  if (aiCount === 4) return 1000;
  if (aiCount === 3 && empty === 1) return 12;
  if (aiCount === 2 && empty === 2) return 3;
  if (oppCount === 3 && empty === 1) return -18;
  return 0;
}

function evaluateC4(board: Array<Array<C4Disc | null>>, ai: C4Disc): number {
  let score = 0;
  // Center column preference
  for (let r = 0; r < C4_ROWS; r++) {
    if (board[r][3] === ai) score += 6;
  }
  // Horizontal
  for (let r = 0; r < C4_ROWS; r++) {
    for (let c = 0; c <= C4_COLS - 4; c++) {
      score += scoreWindow([board[r][c], board[r][c + 1], board[r][c + 2], board[r][c + 3]], ai);
    }
  }
  // Vertical
  for (let c = 0; c < C4_COLS; c++) {
    for (let r = 0; r <= C4_ROWS - 4; r++) {
      score += scoreWindow([board[r][c], board[r + 1][c], board[r + 2][c], board[r + 3][c]], ai);
    }
  }
  // Diagonal \
  for (let r = 0; r <= C4_ROWS - 4; r++) {
    for (let c = 0; c <= C4_COLS - 4; c++) {
      score += scoreWindow(
        [board[r][c], board[r + 1][c + 1], board[r + 2][c + 2], board[r + 3][c + 3]],
        ai
      );
    }
  }
  // Diagonal /
  for (let r = 3; r < C4_ROWS; r++) {
    for (let c = 0; c <= C4_COLS - 4; c++) {
      score += scoreWindow(
        [board[r][c], board[r - 1][c + 1], board[r - 2][c + 2], board[r - 3][c + 3]],
        ai
      );
    }
  }
  return score;
}

const COL_ORDER = [3, 2, 4, 1, 5, 0, 6];

function minimaxC4(
  board: Array<Array<C4Disc | null>>,
  depth: number,
  alpha: number,
  beta: number,
  maximizing: boolean,
  ai: C4Disc
): number {
  const win = findC4Win(board);
  if (win) return win.disc === ai ? 100000 + depth : -100000 - depth;
  const validCols = COL_ORDER.filter((c) => board[0][c] === null);
  if (validCols.length === 0) return 0;
  if (depth === 0) return evaluateC4(board, ai);

  const opp: C4Disc = ai === "R" ? "Y" : "R";
  if (maximizing) {
    let best = -Infinity;
    for (const c of validCols) {
      const r = findDropRow(board, c);
      board[r][c] = ai;
      const val = minimaxC4(board, depth - 1, alpha, beta, false, ai);
      board[r][c] = null;
      if (val > best) best = val;
      if (val > alpha) alpha = val;
      if (alpha >= beta) break;
    }
    return best;
  } else {
    let best = Infinity;
    for (const c of validCols) {
      const r = findDropRow(board, c);
      board[r][c] = opp;
      const val = minimaxC4(board, depth - 1, alpha, beta, true, ai);
      board[r][c] = null;
      if (val < best) best = val;
      if (val < beta) beta = val;
      if (alpha >= beta) break;
    }
    return best;
  }
}

export const connectFourModule: GameModule<C4State, C4Move> = {
  meta: GAMES_BY_SLUG["connect-four"] as GameMetadata,

  createInitialState(players: PlayerSeat[]) {
    if (players.length !== 2) throw new Error("Connect Four requires exactly 2 players.");
    return {
      board: Array.from({ length: C4_ROWS }, () => Array(C4_COLS).fill(null)),
      players,
      discs: { [players[0].id]: "R", [players[1].id]: "Y" },
      turnPlayerId: players[0].id,
      winningCells: null,
      lastMove: null,
      history: [],
      phase: "playing",
      winnerId: null,
      isDraw: false,
    };
  },

  getCurrentPlayerId(state) {
    return state.phase === "finished" ? null : state.turnPlayerId;
  },

  getLegalMoves(state, playerId) {
    if (state.phase === "finished" || state.turnPlayerId !== playerId) return [];
    const moves: C4Move[] = [];
    for (let c = 0; c < C4_COLS; c++) {
      if (state.board[0][c] === null) moves.push({ type: "drop", col: c });
    }
    return moves;
  },

  validateMove(state, playerId, move): MoveValidationResult {
    if (state.phase === "finished") return { valid: false, reason: "Game is already over." };
    if (state.turnPlayerId !== playerId) return { valid: false, reason: "Not your turn." };
    if (!move || move.type !== "drop" || !Number.isInteger(move.col) || move.col < 0 || move.col >= C4_COLS) {
      return { valid: false, reason: "Column must be between 0 and 6." };
    }
    if (findDropRow(state.board, move.col) === -1) {
      return { valid: false, reason: "Column is full." };
    }
    return { valid: true };
  },

  applyMove(state, playerId, move): MoveResult<C4State> {
    const check = connectFourModule.validateMove(state, playerId, move);
    if (!check.valid) throw new Error(check.reason || "Invalid Connect Four move");

    const board = state.board.map((row) => [...row]);
    const row = findDropRow(board, move.col);
    const disc = state.discs[playerId];
    board[row][move.col] = disc;

    const win = findC4Win(board);
    const isFull = board[0].every((c) => c !== null);
    const other = state.players.find((p) => p.id !== playerId)!;

    const nextState: C4State = {
      ...state,
      board,
      turnPlayerId: other.id,
      winningCells: win ? win.cells : null,
      lastMove: { row, col: move.col, disc },
      history: [...state.history, { playerId, col: move.col, row, disc }],
      phase: win || isFull ? "finished" : "playing",
      winnerId: win ? playerId : null,
      isDraw: !win && isFull,
    };

    return {
      state: nextState,
      events: [
        { type: "drop", message: `Dropped in column ${move.col + 1}` },
        ...(win ? [{ type: "win", message: "Four in a row!" }] : []),
      ],
      status: connectFourModule.getStatus(nextState),
      notation: `${disc}:C${move.col + 1}`,
    };
  },

  getStatus(state): GameStatus {
    if (state.phase === "finished") {
      return {
        phase: "finished",
        winnerIds: state.winnerId ? [state.winnerId] : [],
        isDraw: state.isDraw,
        reason: state.isDraw ? "Board full" : "Connected four",
      };
    }
    return { phase: "playing", winnerIds: [], isDraw: false };
  },

  serializePublicState(state) {
    return state;
  },

  getAiMove(state, playerId, difficulty: AIDifficulty, rng = Math.random) {
    if (state.phase === "finished" || state.turnPlayerId !== playerId) return null;
    const valid = COL_ORDER.filter((c) => state.board[0][c] === null);
    if (valid.length === 0) return null;
    const ai = state.discs[playerId];
    const opp: C4Disc = ai === "R" ? "Y" : "R";

    if (difficulty === "easy" || difficulty === "beginner") {
      // Take immediate win, otherwise random
      for (const c of valid) {
        const b = state.board.map((row) => [...row]);
        const r = findDropRow(b, c);
        b[r][c] = ai;
        if (findC4Win(b)?.disc === ai) return { type: "drop", col: c };
      }
      return { type: "drop", col: valid[Math.floor(rng() * valid.length)] };
    }

    const depth = difficulty === "medium" ? 2 : difficulty === "hard" ? 4 : 5;
    let bestScore = -Infinity;
    let bestCol = valid[0];

    for (const c of valid) {
      const b = state.board.map((row) => [...row]);
      const r = findDropRow(b, c);
      b[r][c] = ai;
      const immediate = findC4Win(b);
      if (immediate?.disc === ai) return { type: "drop", col: c };
      // Check immediate opponent win block at depth >= 2
      let score = minimaxC4(b, depth - 1, -Infinity, Infinity, false, ai);
      if (difficulty === "medium") score += (rng() - 0.5) * 8;
      void opp;
      if (score > bestScore) {
        bestScore = score;
        bestCol = c;
      }
    }
    return { type: "drop", col: bestCol };
  },
};
