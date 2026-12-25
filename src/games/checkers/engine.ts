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

export type CheckersVariant = "american" | "international";
export type CheckersSide = "r" | "b"; // r = bottom/player 0 (moves up -1), b = top/player 1 (moves down +1)

export interface CheckersPiece {
  side: CheckersSide;
  king: boolean;
}

export interface Coord {
  r: number;
  c: number;
}

export interface CheckersMove {
  path: Coord[]; // [start, ...destinations]
  captures: Coord[];
}

export interface CheckersConfig {
  variant?: CheckersVariant;
}

export interface CheckersState {
  variant: CheckersVariant;
  size: 8 | 10;
  board: Array<Array<CheckersPiece | null>>;
  players: PlayerSeat[];
  sides: Record<string, CheckersSide>;
  turn: CheckersSide;
  moveCountNoCapture: number;
  history: Array<{ side: CheckersSide; path: Coord[]; captures: number; crowned: boolean }>;
  lastMove: { from: Coord; to: Coord } | null;
  phase: "playing" | "finished";
  winnerId: string | null;
  isDraw: boolean;
  endReason: string | null;
}

function inBounds(size: number, r: number, c: number) {
  return r >= 0 && r < size && c >= 0 && c < size;
}

function cloneBoard(board: Array<Array<CheckersPiece | null>>) {
  return board.map((row) => row.map((cell) => (cell ? { ...cell } : null)));
}

function createInitialBoard(variant: CheckersVariant): Array<Array<CheckersPiece | null>> {
  const size = variant === "international" ? 10 : 8;
  const rowsPerSide = variant === "international" ? 4 : 3;
  const board: Array<Array<CheckersPiece | null>> = Array.from({ length: size }, () =>
    Array(size).fill(null)
  );
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if ((r + c) % 2 === 1) {
        if (r < rowsPerSide) board[r][c] = { side: "b", king: false };
        else if (r >= size - rowsPerSide) board[r][c] = { side: "r", king: false };
      }
    }
  }
  return board;
}

function findCaptureSequences(
  board: Array<Array<CheckersPiece | null>>,
  size: number,
  variant: CheckersVariant,
  r: number,
  c: number,
  piece: CheckersPiece,
  capturedKeys: Set<string>,
  path: Coord[],
  captures: Coord[]
): CheckersMove[] {
  const results: CheckersMove[] = [];
  const allDirs: Array<[number, number]> = [
    [-1, -1], [-1, 1], [1, -1], [1, 1],
  ];
  const forwardDirs: Array<[number, number]> =
    piece.side === "r" ? [[-1, -1], [-1, 1]] : [[1, -1], [1, 1]];

  const dirs =
    variant === "international" || piece.king ? allDirs : forwardDirs;
  const isFlying = variant === "international" && piece.king;

  if (!isFlying) {
    for (const [dr, dc] of dirs) {
      const mr = r + dr;
      const mc = c + dc;
      const lr = r + dr * 2;
      const lc = c + dc * 2;
      if (!inBounds(size, lr, lc)) continue;
      const mid = board[mr][mc];
      const key = `${mr},${mc}`;
      if (!mid || mid.side === piece.side || capturedKeys.has(key)) continue;
      // Landing square must be empty (or original starting square in multi-jump loops)
      const isOrigin = path[0].r === lr && path[0].c === lc;
      if (board[lr][lc] !== null && !isOrigin) continue;

      const nextCaptured = new Set(capturedKeys);
      nextCaptured.add(key);
      const nextPath = [...path, { r: lr, c: lc }];
      const nextCaptures = [...captures, { r: mr, c: mc }];

      // In American Checkers, reaching back rank crowns immediately and ends the turn.
      const reachesBackRank =
        variant === "american" &&
        !piece.king &&
        ((piece.side === "r" && lr === 0) || (piece.side === "b" && lr === size - 1));

      if (reachesBackRank) {
        results.push({ path: nextPath, captures: nextCaptures });
      } else {
        const continuations = findCaptureSequences(
          board,
          size,
          variant,
          lr,
          lc,
          piece,
          nextCaptured,
          nextPath,
          nextCaptures
        );
        if (continuations.length > 0) results.push(...continuations);
        else results.push({ path: nextPath, captures: nextCaptures });
      }
    }
  } else {
    // International Draughts flying king capture
    for (const [dr, dc] of allDirs) {
      let step = 1;
      let enemyPos: Coord | null = null;
      while (inBounds(size, r + dr * step, c + dc * step)) {
        const cr = r + dr * step;
        const cc = c + dc * step;
        const cell = board[cr][cc];
        const key = `${cr},${cc}`;
        const isOrigin = path[0].r === cr && path[0].c === cc;

        if (!enemyPos) {
          if (cell && !isOrigin) {
            if (cell.side === piece.side || capturedKeys.has(key)) break;
            enemyPos = { r: cr, c: cc };
          }
        } else {
          if (cell && !isOrigin) break;
          // Empty square beyond the enemy piece — legal landing!
          const nextCaptured = new Set(capturedKeys);
          nextCaptured.add(`${enemyPos.r},${enemyPos.c}`);
          const nextPath = [...path, { r: cr, c: cc }];
          const nextCaptures = [...captures, enemyPos];
          const continuations = findCaptureSequences(
            board,
            size,
            variant,
            cr,
            cc,
            piece,
            nextCaptured,
            nextPath,
            nextCaptures
          );
          if (continuations.length > 0) results.push(...continuations);
          else results.push({ path: nextPath, captures: nextCaptures });
        }
        step++;
      }
    }
  }

  return results;
}

export function getLegalCheckersMoves(
  state: Pick<CheckersState, "board" | "size" | "variant" | "turn">
): CheckersMove[] {
  const { board, size, variant, turn } = state;
  const captures: CheckersMove[] = [];
  const quiets: CheckersMove[] = [];

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const piece = board[r][c];
      if (!piece || piece.side !== turn) continue;

      const capSeqs = findCaptureSequences(
        board,
        size,
        variant,
        r,
        c,
        piece,
        new Set(),
        [{ r, c }],
        []
      );
      if (capSeqs.length > 0) {
        captures.push(...capSeqs);
      }

      // Quiet moves (only used if no captures exist)
      const isFlying = variant === "international" && piece.king;
      const dirs: Array<[number, number]> = piece.king
        ? [[-1, -1], [-1, 1], [1, -1], [1, 1]]
        : piece.side === "r"
          ? [[-1, -1], [-1, 1]]
          : [[1, -1], [1, 1]];

      for (const [dr, dc] of dirs) {
        let step = 1;
        while (inBounds(size, r + dr * step, c + dc * step)) {
          const nr = r + dr * step;
          const nc = c + dc * step;
          if (board[nr][nc] !== null) break;
          quiets.push({ path: [{ r, c }, { r: nr, c: nc }], captures: [] });
          if (!isFlying) break;
          step++;
        }
      }
    }
  }

  if (captures.length > 0) {
    if (variant === "international") {
      // Majority rule: only moves capturing the maximum number of pieces are legal
      const maxCap = Math.max(...captures.map((m) => m.captures.length));
      return captures.filter((m) => m.captures.length === maxCap);
    }
    return captures;
  }
  return quiets;
}

function sameMove(a: CheckersMove, b: CheckersMove): boolean {
  if (a.path.length !== b.path.length) return false;
  for (let i = 0; i < a.path.length; i++) {
    if (a.path[i].r !== b.path[i].r || a.path[i].c !== b.path[i].c) return false;
  }
  return true;
}

function applyRawMove(
  board: Array<Array<CheckersPiece | null>>,
  size: number,
  move: CheckersMove
): { board: Array<Array<CheckersPiece | null>>; crowned: boolean } {
  const next = cloneBoard(board);
  const start = move.path[0];
  const end = move.path[move.path.length - 1];
  const piece = next[start.r][start.c]!;
  next[start.r][start.c] = null;
  for (const cap of move.captures) {
    next[cap.r][cap.c] = null;
  }
  let crowned = false;
  if (!piece.king && ((piece.side === "r" && end.r === 0) || (piece.side === "b" && end.r === size - 1))) {
    piece.king = true;
    crowned = true;
  }
  next[end.r][end.c] = piece;
  return { board: next, crowned };
}

function evalBoard(state: Pick<CheckersState, "board" | "size">, aiSide: CheckersSide): number {
  let score = 0;
  for (let r = 0; r < state.size; r++) {
    for (let c = 0; c < state.size; c++) {
      const p = state.board[r][c];
      if (!p) continue;
      const base = p.king ? 320 : 100;
      const advance = p.king ? 0 : p.side === "r" ? (state.size - 1 - r) * 6 : r * 6;
      const center = Math.max(0, 3 - Math.abs(c - (state.size - 1) / 2)) * 4;
      const total = base + advance + center;
      score += p.side === aiSide ? total : -total;
    }
  }
  return score;
}

function alphaBeta(
  board: Array<Array<CheckersPiece | null>>,
  size: 8 | 10,
  variant: CheckersVariant,
  turn: CheckersSide,
  depth: number,
  alpha: number,
  beta: number,
  aiSide: CheckersSide
): number {
  const moves = getLegalCheckersMoves({ board, size, variant, turn });
  if (moves.length === 0) {
    return turn === aiSide ? -10000 - depth : 10000 + depth;
  }
  if (depth === 0) return evalBoard({ board, size }, aiSide);

  const nextTurn: CheckersSide = turn === "r" ? "b" : "r";
  if (turn === aiSide) {
    let best = -Infinity;
    for (const m of moves) {
      const { board: nb } = applyRawMove(board, size, m);
      const val = alphaBeta(nb, size, variant, nextTurn, depth - 1, alpha, beta, aiSide);
      if (val > best) best = val;
      if (val > alpha) alpha = val;
      if (alpha >= beta) break;
    }
    return best;
  } else {
    let best = Infinity;
    for (const m of moves) {
      const { board: nb } = applyRawMove(board, size, m);
      const val = alphaBeta(nb, size, variant, nextTurn, depth - 1, alpha, beta, aiSide);
      if (val < best) best = val;
      if (val < beta) beta = val;
      if (alpha >= beta) break;
    }
    return best;
  }
}

export const checkersModule: GameModule<CheckersState, CheckersMove, CheckersConfig> = {
  meta: GAMES_BY_SLUG.checkers as GameMetadata,

  createInitialState(players: PlayerSeat[], config: CheckersConfig = {}) {
    if (players.length !== 2) throw new Error("Checkers requires exactly 2 players.");
    const variant: CheckersVariant =
      config.variant === "international" ? "international" : "american";
    const size: 8 | 10 = variant === "international" ? 10 : 8;
    return {
      variant,
      size,
      board: createInitialBoard(variant),
      players,
      sides: { [players[0].id]: "r", [players[1].id]: "b" },
      turn: "r",
      moveCountNoCapture: 0,
      history: [],
      lastMove: null,
      phase: "playing",
      winnerId: null,
      isDraw: false,
      endReason: null,
    };
  },

  getCurrentPlayerId(state) {
    if (state.phase === "finished") return null;
    return state.players.find((p) => state.sides[p.id] === state.turn)?.id ?? null;
  },

  getLegalMoves(state, playerId) {
    if (state.phase === "finished") return [];
    if (checkersModule.getCurrentPlayerId(state) !== playerId) return [];
    return getLegalCheckersMoves(state);
  },

  validateMove(state, playerId, move): MoveValidationResult {
    if (state.phase === "finished") return { valid: false, reason: "Game is already over." };
    if (checkersModule.getCurrentPlayerId(state) !== playerId) {
      return { valid: false, reason: "It is not your turn." };
    }
    const legal = getLegalCheckersMoves(state);
    if (!move || !Array.isArray(move.path)) return { valid: false, reason: "Malformed move." };
    if (!legal.some((m) => sameMove(m, move))) {
      return { valid: false, reason: "Illegal move (check mandatory captures or diagonal rules)." };
    }
    return { valid: true };
  },

  applyMove(state, playerId, move): MoveResult<CheckersState> {
    const check = checkersModule.validateMove(state, playerId, move);
    if (!check.valid) throw new Error(check.reason || "Invalid Checkers move");
    const matched = getLegalCheckersMoves(state).find((m) => sameMove(m, move))!;

    const { board: nextBoard, crowned } = applyRawMove(state.board, state.size, matched);
    const nextTurn: CheckersSide = state.turn === "r" ? "b" : "r";
    const moveCountNoCapture = matched.captures.length > 0 ? 0 : state.moveCountNoCapture + 1;

    const oppMoves = getLegalCheckersMoves({
      board: nextBoard,
      size: state.size,
      variant: state.variant,
      turn: nextTurn,
    });

    let phase: "playing" | "finished" = "playing";
    let winnerId: string | null = null;
    let isDraw = false;
    let endReason: string | null = null;

    if (oppMoves.length === 0) {
      phase = "finished";
      winnerId = playerId;
      endReason = "Opponent has no legal moves";
    } else if (moveCountNoCapture >= 80) {
      phase = "finished";
      isDraw = true;
      endReason = "Draw by 40-move inactivity limit";
    }

    const from = matched.path[0];
    const to = matched.path[matched.path.length - 1];
    const nextState: CheckersState = {
      ...state,
      board: nextBoard,
      turn: nextTurn,
      moveCountNoCapture,
      lastMove: { from, to },
      history: [
        ...state.history,
        { side: state.turn, path: matched.path, captures: matched.captures.length, crowned },
      ],
      phase,
      winnerId,
      isDraw,
      endReason,
    };

    const events = [
      {
        type: matched.captures.length > 0 ? "capture" : "move",
        message: matched.captures.length > 0 ? `Captured ${matched.captures.length}` : "Moved piece",
      },
    ];
    if (crowned) events.push({ type: "crown", message: "Crowned King!" });

    return {
      state: nextState,
      events,
      status: checkersModule.getStatus(nextState),
      notation: `${from.c + 1},${from.r + 1}${matched.captures.length ? "x" : "-"}${to.c + 1},${to.r + 1}`,
    };
  },

  getStatus(state): GameStatus {
    if (state.phase === "finished") {
      return {
        phase: "finished",
        winnerIds: state.winnerId ? [state.winnerId] : [],
        isDraw: state.isDraw,
        reason: state.endReason || undefined,
      };
    }
    return { phase: "playing", winnerIds: [], isDraw: false };
  },

  serializePublicState(state) {
    return state;
  },

  getAiMove(state, playerId, difficulty: AIDifficulty, rng = Math.random) {
    if (state.phase === "finished") return null;
    if (checkersModule.getCurrentPlayerId(state) !== playerId) return null;
    const moves = getLegalCheckersMoves(state);
    if (moves.length === 0) return null;
    if (moves.length === 1 || difficulty === "easy" || difficulty === "beginner") {
      return moves[Math.floor(rng() * moves.length)];
    }

    const aiSide = state.sides[playerId];
    const nextTurn: CheckersSide = state.turn === "r" ? "b" : "r";
    const depth = difficulty === "medium" ? 2 : state.size === 10 ? 3 : 4;
    let bestVal = -Infinity;
    let bestMoves: CheckersMove[] = [];

    for (const m of moves) {
      const { board: nb } = applyRawMove(state.board, state.size, m);
      const val =
        alphaBeta(nb, state.size, state.variant, nextTurn, depth - 1, -Infinity, Infinity, aiSide) +
        (difficulty === "medium" ? (rng() - 0.5) * 40 : 0);
      if (val > bestVal) {
        bestVal = val;
        bestMoves = [m];
      } else if (Math.abs(val - bestVal) < 0.001) {
        bestMoves.push(m);
      }
    }
    return bestMoves[Math.floor(rng() * bestMoves.length)];
  },
};
