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

export type TTTMark = "X" | "O";

export interface TTTConfig {
  bestOf?: 1 | 3;
}

export interface TTTState {
  board: Array<TTTMark | null>;
  players: PlayerSeat[];
  marks: Record<string, TTTMark>;
  turnPlayerId: string;
  startingPlayerId: string;
  bestOf: 1 | 3;
  scores: Record<string, number>;
  draws: number;
  roundNumber: number;
  roundWinnerId: string | null;
  roundIsDraw: boolean;
  winningLine: number[] | null;
  moveHistory: Array<{ playerId: string; mark: TTTMark; cell: number; round: number }>;
  matchWinnerId: string | null;
  matchIsDraw: boolean;
  phase: "playing" | "finished";
}

export type TTTMove =
  | { type: "place"; cell: number }
  | { type: "next_round" };

export const WIN_LINES: number[][] = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

export function findWinningLine(board: Array<TTTMark | null>): { mark: TTTMark; line: number[] } | null {
  for (const line of WIN_LINES) {
    const [a, b, c] = line;
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return { mark: board[a]!, line };
    }
  }
  return null;
}

function minimax(
  board: Array<TTTMark | null>,
  isMaximizing: boolean,
  aiMark: TTTMark,
  oppMark: TTTMark,
  depth: number
): number {
  const win = findWinningLine(board);
  if (win) {
    return win.mark === aiMark ? 10 - depth : depth - 10;
  }
  if (board.every((c) => c !== null)) return 0;

  if (isMaximizing) {
    let best = -Infinity;
    for (let i = 0; i < 9; i++) {
      if (board[i] === null) {
        board[i] = aiMark;
        best = Math.max(best, minimax(board, false, aiMark, oppMark, depth + 1));
        board[i] = null;
      }
    }
    return best;
  } else {
    let best = Infinity;
    for (let i = 0; i < 9; i++) {
      if (board[i] === null) {
        board[i] = oppMark;
        best = Math.min(best, minimax(board, true, aiMark, oppMark, depth + 1));
        board[i] = null;
      }
    }
    return best;
  }
}

export function getBestTTTCell(
  board: Array<TTTMark | null>,
  aiMark: TTTMark,
  difficulty: AIDifficulty,
  rng: () => number = Math.random
): number | null {
  const open = board.map((v, i) => (v === null ? i : -1)).filter((i) => i >= 0);
  if (open.length === 0) return null;
  const oppMark: TTTMark = aiMark === "X" ? "O" : "X";

  if (difficulty === "easy" || difficulty === "beginner") {
    return open[Math.floor(rng() * open.length)];
  }

  // Medium: take immediate win or block, else 55% optimal / 45% random
  if (difficulty === "medium") {
    for (const c of open) {
      const copy = [...board];
      copy[c] = aiMark;
      if (findWinningLine(copy)?.mark === aiMark) return c;
    }
    for (const c of open) {
      const copy = [...board];
      copy[c] = oppMark;
      if (findWinningLine(copy)?.mark === oppMark) return c;
    }
    if (rng() < 0.45) {
      return open[Math.floor(rng() * open.length)];
    }
  }

  // Optimal Minimax (with slight tie randomization among equally optimal cells)
  let bestScore = -Infinity;
  let bestCells: number[] = [];
  for (const c of open) {
    const copy = [...board];
    copy[c] = aiMark;
    const score = minimax(copy, false, aiMark, oppMark, 0);
    if (score > bestScore) {
      bestScore = score;
      bestCells = [c];
    } else if (score === bestScore) {
      bestCells.push(c);
    }
  }
  return bestCells[Math.floor(rng() * bestCells.length)];
}

export const ticTacToeModule: GameModule<TTTState, TTTMove, TTTConfig> = {
  meta: GAMES_BY_SLUG["tic-tac-toe"] as GameMetadata,

  createInitialState(players, config = {}) {
    if (players.length !== 2) {
      throw new Error("Tic-Tac-Toe requires exactly 2 players.");
    }
    const bestOf: 1 | 3 = config.bestOf === 3 ? 3 : 1;
    return {
      board: Array(9).fill(null),
      players,
      marks: {
        [players[0].id]: "X",
        [players[1].id]: "O",
      },
      turnPlayerId: players[0].id,
      startingPlayerId: players[0].id,
      bestOf,
      scores: {
        [players[0].id]: 0,
        [players[1].id]: 0,
      },
      draws: 0,
      roundNumber: 1,
      roundWinnerId: null,
      roundIsDraw: false,
      winningLine: null,
      moveHistory: [],
      matchWinnerId: null,
      matchIsDraw: false,
      phase: "playing",
    };
  },

  getCurrentPlayerId(state) {
    return state.phase === "finished" ? null : state.turnPlayerId;
  },

  getLegalMoves(state, playerId) {
    if (state.phase === "finished") return [];
    if (state.roundWinnerId || state.roundIsDraw) {
      return state.bestOf === 3 ? [{ type: "next_round" }] : [];
    }
    if (state.turnPlayerId !== playerId) return [];
    const moves: TTTMove[] = [];
    for (let i = 0; i < 9; i++) {
      if (state.board[i] === null) moves.push({ type: "place", cell: i });
    }
    return moves;
  },

  validateMove(state, playerId, move): MoveValidationResult {
    if (state.phase === "finished") {
      return { valid: false, reason: "Match is already finished." };
    }
    if (!move || typeof move !== "object") {
      return { valid: false, reason: "Malformed move payload." };
    }
    if (move.type === "next_round") {
      if (state.bestOf !== 3 || (!state.roundWinnerId && !state.roundIsDraw)) {
        return { valid: false, reason: "Current round has not ended." };
      }
      if (!state.players.some((p) => p.id === playerId)) {
        return { valid: false, reason: "Not a participant in this match." };
      }
      return { valid: true };
    }
    if (move.type !== "place") {
      return { valid: false, reason: "Unknown move type." };
    }
    if (state.roundWinnerId || state.roundIsDraw) {
      return { valid: false, reason: "Round has ended." };
    }
    if (state.turnPlayerId !== playerId) {
      return { valid: false, reason: "It is not your turn." };
    }
    if (!Number.isInteger(move.cell) || move.cell < 0 || move.cell > 8) {
      return { valid: false, reason: "Cell must be between 0 and 8." };
    }
    if (state.board[move.cell] !== null) {
      return { valid: false, reason: "Cell is already occupied." };
    }
    return { valid: true };
  },

  applyMove(state, playerId, move): MoveResult<TTTState> {
    const check = ticTacToeModule.validateMove(state, playerId, move);
    if (!check.valid) {
      throw new Error(check.reason || "Invalid Tic-Tac-Toe move");
    }

    if (move.type === "next_round") {
      const nextStarter =
        state.startingPlayerId === state.players[0].id
          ? state.players[1].id
          : state.players[0].id;
      const nextState: TTTState = {
        ...state,
        board: Array(9).fill(null),
        turnPlayerId: nextStarter,
        startingPlayerId: nextStarter,
        roundNumber: state.roundNumber + 1,
        roundWinnerId: null,
        roundIsDraw: false,
        winningLine: null,
      };
      return {
        state: nextState,
        events: [{ type: "round_start", message: `Round ${nextState.roundNumber} started` }],
        status: ticTacToeModule.getStatus(nextState),
        notation: `R${nextState.roundNumber}`,
      };
    }

    const board = [...state.board];
    const mark = state.marks[playerId];
    board[move.cell] = mark;
    const otherPlayer = state.players.find((p) => p.id !== playerId)!;
    const win = findWinningLine(board);
    const isBoardFull = board.every((c) => c !== null);

    const scores = { ...state.scores };
    let draws = state.draws;
    let roundWinnerId: string | null = null;
    let roundIsDraw = false;
    let winningLine: number[] | null = null;
    let matchWinnerId: string | null = null;
    let matchIsDraw = false;
    let phase: "playing" | "finished" = "playing";
    const events = [{ type: "place", message: `${mark} placed at cell ${move.cell + 1}` }];

    if (win) {
      roundWinnerId = playerId;
      winningLine = win.line;
      scores[playerId] = (scores[playerId] || 0) + 1;
      events.push({ type: "round_win", message: `${mark} wins round ${state.roundNumber}` });
      const targetWins = state.bestOf === 3 ? 2 : 1;
      if (scores[playerId] >= targetWins) {
        matchWinnerId = playerId;
        phase = "finished";
        events.push({ type: "match_win", message: `${mark} wins the match` });
      }
    } else if (isBoardFull) {
      roundIsDraw = true;
      draws += 1;
      events.push({ type: "round_draw", message: `Round ${state.roundNumber} ended in a draw` });
      if (state.bestOf === 1) {
        matchIsDraw = true;
        phase = "finished";
      } else if (state.roundNumber >= 3) {
        const p0 = state.players[0].id;
        const p1 = state.players[1].id;
        if (scores[p0] > scores[p1]) matchWinnerId = p0;
        else if (scores[p1] > scores[p0]) matchWinnerId = p1;
        else matchIsDraw = true;
        phase = "finished";
      }
    }

    const nextState: TTTState = {
      ...state,
      board,
      scores,
      draws,
      turnPlayerId: otherPlayer.id,
      roundWinnerId,
      roundIsDraw,
      winningLine,
      moveHistory: [
        ...state.moveHistory,
        { playerId, mark, cell: move.cell, round: state.roundNumber },
      ],
      matchWinnerId,
      matchIsDraw,
      phase,
    };

    const row = Math.floor(move.cell / 3) + 1;
    const col = String.fromCharCode(65 + (move.cell % 3));
    return {
      state: nextState,
      events,
      status: ticTacToeModule.getStatus(nextState),
      notation: `${mark}:${col}${row}`,
    };
  },

  getStatus(state): GameStatus {
    if (state.phase === "finished") {
      return {
        phase: "finished",
        winnerIds: state.matchWinnerId ? [state.matchWinnerId] : [],
        isDraw: state.matchIsDraw,
        reason: state.matchIsDraw
          ? "Draw"
          : state.bestOf === 3
            ? "Won best-of-three series"
            : "Three in a row",
      };
    }
    return { phase: "playing", winnerIds: [], isDraw: false };
  },

  serializePublicState(state) {
    return state;
  },

  getAiMove(state, playerId, difficulty, rng = Math.random) {
    if (state.phase === "finished") return null;
    if (state.roundWinnerId || state.roundIsDraw) {
      return null;
    }
    if (state.turnPlayerId !== playerId) return null;
    const mark = state.marks[playerId];
    const cell = getBestTTTCell(state.board, mark, difficulty, rng);
    return cell === null ? null : { type: "place", cell };
  },
};
