import { Chess, type PieceSymbol, type Square } from "chess.js";
import type { AIDifficulty } from "@/games/types";

const PIECE_VALUES: Record<PieceSymbol, number> = {
  p: 100,
  n: 320,
  b: 335,
  r: 500,
  q: 900,
  k: 20000,
};

// Piece-square tables oriented for White (index 0 = a8, index 63 = h1)
const PST_PAWN = [
  0,  0,  0,  0,  0,  0,  0,  0,
  50, 50, 50, 50, 50, 50, 50, 50,
  10, 10, 20, 30, 30, 20, 10, 10,
  5,  5, 10, 27, 27, 10,  5,  5,
  0,  0,  0, 24, 24,  0,  0,  0,
  5, -5,-10,  0,  0,-10, -5,  5,
  5, 10, 10,-22,-22, 10, 10,  5,
  0,  0,  0,  0,  0,  0,  0,  0,
];

const PST_KNIGHT = [
  -50,-40,-30,-30,-30,-30,-40,-50,
  -40,-20,  0,  0,  0,  0,-20,-40,
  -30,  0, 10, 15, 15, 10,  0,-30,
  -30,  5, 15, 20, 20, 15,  5,-30,
  -30,  0, 15, 20, 20, 15,  0,-30,
  -30,  5, 10, 15, 15, 10,  5,-30,
  -40,-20,  0,  5,  5,  0,-20,-40,
  -50,-40,-30,-30,-30,-30,-40,-50,
];

const PST_BISHOP = [
  -20,-10,-10,-10,-10,-10,-10,-20,
  -10,  0,  0,  0,  0,  0,  0,-10,
  -10,  0,  5, 10, 10,  5,  0,-10,
  -10,  5,  5, 10, 10,  5,  5,-10,
  -10,  0, 10, 10, 10, 10,  0,-10,
  -10, 10, 10, 10, 10, 10, 10,-10,
  -10,  5,  0,  0,  0,  0,  5,-10,
  -20,-10,-10,-10,-10,-10,-10,-20,
];

const PST_ROOK = [
  0,  0,  0,  0,  0,  0,  0,  0,
  5, 10, 10, 10, 10, 10, 10,  5,
  -5, 0,  0,  0,  0,  0,  0, -5,
  -5, 0,  0,  0,  0,  0,  0, -5,
  -5, 0,  0,  0,  0,  0,  0, -5,
  -5, 0,  0,  0,  0,  0,  0, -5,
  -5, 0,  0,  0,  0,  0,  0, -5,
  0,  0,  0,  5,  5,  0,  0,  0,
];

const PST_QUEEN = [
  -20,-10,-10, -5, -5,-10,-10,-20,
  -10,  0,  0,  0,  0,  0,  0,-10,
  -10,  0,  5,  5,  5,  5,  0,-10,
  -5,   0,  5,  5,  5,  5,  0, -5,
  0,    0,  5,  5,  5,  5,  0, -5,
  -10,  5,  5,  5,  5,  5,  0,-10,
  -10,  0,  5,  0,  0,  0,  0,-10,
  -20,-10,-10, -5, -5,-10,-10,-20,
];

const PST_KING_MID = [
  -30,-40,-40,-50,-50,-40,-40,-30,
  -30,-40,-40,-50,-50,-40,-40,-30,
  -30,-40,-40,-50,-50,-40,-40,-30,
  -30,-40,-40,-50,-50,-40,-40,-30,
  -20,-30,-30,-40,-40,-30,-30,-20,
  -10,-20,-20,-20,-20,-20,-20,-10,
  20,  20,  0,  0,  0,  0, 20, 20,
  20,  30, 10,  0,  0, 10, 30, 20,
];

const PST_KING_END = [
  -50,-40,-30,-20,-20,-30,-40,-50,
  -30,-20,-10,  0,  0,-10,-20,-30,
  -30,-10, 20, 30, 30, 20,-10,-30,
  -30,-10, 30, 40, 40, 30,-10,-30,
  -30,-10, 30, 40, 40, 30,-10,-30,
  -30,-10, 20, 30, 30, 20,-10,-30,
  -30,-30,  0,  0,  0,  0,-30,-30,
  -50,-30,-30,-30,-30,-30,-30,-50,
];

const PST_BY_TYPE: Record<PieceSymbol, number[]> = {
  p: PST_PAWN,
  n: PST_KNIGHT,
  b: PST_BISHOP,
  r: PST_ROOK,
  q: PST_QUEEN,
  k: PST_KING_MID,
};

// Lightweight classic opening book keyed by normalized FEN piece+turn prefix
const OPENING_BOOK: Record<string, string[]> = {
  "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w": ["e4", "d4", "c4", "Nf3"],
  "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b": ["e5", "c5", "e6", "c6"],
  "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w": ["Nf3", "Nc3", "Bc4"],
  "rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b": ["Nc6", "Nf6"],
  "r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w": ["Bb5", "Bc4", "d4"],
  "rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w": ["Nf3", "Nc3"],
  "rnbqkbnr/pppppppp/8/8/3P4/8/PPP1PPPP/RNBQKBNR b": ["d5", "Nf6"],
  "rnbqkbnr/ppp1pppp/8/3p4/3P4/8/PPP1PPPP/RNBQKBNR w": ["c4", "Nf3", "Bf4"],
  "rnbqkbnr/ppp1pppp/8/3p4/2PP4/8/PP2PPPP/RNBQKBNR b": ["e6", "c6", "dxc4"],
};

export function evaluateBoard(chess: Chess): number {
  const board = chess.board();
  let material = 0;
  let scoreWhite = 0;
  let nonPawnMaterial = 0;
  let wBishops = 0;
  let bBishops = 0;

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = board[r][c];
      if (!piece) continue;
      if (piece.type !== "p" && piece.type !== "k") {
        nonPawnMaterial += PIECE_VALUES[piece.type];
      }
      if (piece.type === "b") {
        if (piece.color === "w") wBishops++;
        else bBishops++;
      }
      const idx = piece.color === "w" ? r * 8 + c : (7 - r) * 8 + c;
      const base = PIECE_VALUES[piece.type];
      const pst =
        piece.type === "k" && nonPawnMaterial < 1500
          ? PST_KING_END[idx]
          : PST_BY_TYPE[piece.type][idx];
      const total = base + pst;
      if (piece.color === "w") {
        scoreWhite += total;
        material += base;
      } else {
        scoreWhite -= total;
        material -= base;
      }
    }
  }

  if (wBishops >= 2) scoreWhite += 30;
  if (bBishops >= 2) scoreWhite -= 30;
  void material;
  return chess.turn() === "w" ? scoreWhite : -scoreWhite;
}

function orderMoves(moves: ReturnType<Chess["moves"]>) {
  return [...moves].sort((a, b) => {
    const scoreMove = (m: (typeof moves)[number]) => {
      if (typeof m === "string") return 0;
      let s = 0;
      if (m.captured) {
        s += 10 * PIECE_VALUES[m.captured] - PIECE_VALUES[m.piece];
      }
      if (m.promotion) s += PIECE_VALUES[m.promotion];
      if (m.san.includes("+")) s += 35;
      if (m.san.includes("#")) s += 10000;
      return s;
    };
    return scoreMove(b) - scoreMove(a);
  });
}

function quiescence(chess: Chess, alpha: number, beta: number, qDepth: number): number {
  const standPat = evaluateBoard(chess);
  if (standPat >= beta) return beta;
  if (alpha < standPat) alpha = standPat;
  if (qDepth <= 0) return standPat;

  const tactical = chess
    .moves({ verbose: true })
    .filter((m) => m.captured || m.promotion);
  const ordered = orderMoves(tactical) as Array<{ san: string }>;

  for (const m of ordered) {
    chess.move(m.san);
    const score = -quiescence(chess, -beta, -alpha, qDepth - 1);
    chess.undo();
    if (score >= beta) return beta;
    if (score > alpha) alpha = score;
  }
  return alpha;
}

function negamax(
  chess: Chess,
  depth: number,
  alpha: number,
  beta: number,
  useQuiescence: boolean,
  ply: number
): number {
  if (chess.isCheckmate()) return -100000 + ply;
  if (chess.isDraw()) return 0;
  if (depth === 0) {
    return useQuiescence ? quiescence(chess, alpha, beta, 3) : evaluateBoard(chess);
  }

  const moves = orderMoves(chess.moves({ verbose: true })) as Array<{ san: string }>;
  if (moves.length === 0) return 0;

  let best = -Infinity;
  for (const m of moves) {
    chess.move(m.san);
    const score = -negamax(chess, depth - 1, -beta, -alpha, useQuiescence, ply + 1);
    chess.undo();
    if (score > best) best = score;
    if (score > alpha) alpha = score;
    if (alpha >= beta) break;
  }
  return best;
}

export interface ChessAiChoice {
  from: Square;
  to: Square;
  promotion?: "q" | "r" | "b" | "n";
  san: string;
  evalCp: number;
}

export function getBestChessMove(
  fen: string,
  difficulty: AIDifficulty,
  rng: () => number = Math.random
): ChessAiChoice | null {
  const chess = new Chess(fen);
  const legal = chess.moves({ verbose: true });
  if (legal.length === 0) return null;

  // Opening book lookup for medium/hard/expert
  if (difficulty === "medium" || difficulty === "hard" || difficulty === "expert") {
    const key = fen.split(" ").slice(0, 2).join(" ");
    const book = OPENING_BOOK[key];
    if (book && book.length > 0) {
      const choiceSan = book[Math.floor(rng() * book.length)];
      const found = legal.find((m) => m.san === choiceSan);
      if (found) {
        return {
          from: found.from,
          to: found.to,
          promotion: found.promotion as "q" | "r" | "b" | "n" | undefined,
          san: found.san,
          evalCp: 20,
        };
      }
    }
  }

  if (difficulty === "beginner") {
    // Mostly random legal moves with preference for captures & checks
    const captures = legal.filter((m) => m.captured || m.san.includes("+"));
    const pool = captures.length > 0 && rng() < 0.45 ? captures : legal;
    const pick = pool[Math.floor(rng() * pool.length)];
    return {
      from: pick.from,
      to: pick.to,
      promotion: pick.promotion as "q" | "r" | "b" | "n" | undefined,
      san: pick.san,
      evalCp: 0,
    };
  }

  const config =
    difficulty === "easy"
      ? { depth: 1, noise: 160, q: false }
      : difficulty === "medium"
        ? { depth: 2, noise: 45, q: false }
        : difficulty === "hard"
          ? { depth: 2, noise: 8, q: true }
          : { depth: 3, noise: 0, q: true };

  const ordered = orderMoves(legal) as typeof legal;
  let bestScore = -Infinity;
  let bestMove = ordered[0];
  let alpha = -Infinity;

  for (const m of ordered) {
    chess.move(m.san);
    let score = -negamax(chess, config.depth - 1, -Infinity, -alpha, config.q, 1);
    chess.undo();
    if (config.noise > 0) {
      score += (rng() - 0.5) * config.noise;
    }
    if (score > bestScore) {
      bestScore = score;
      bestMove = m;
    }
    if (score > alpha) alpha = score;
  }

  return {
    from: bestMove.from,
    to: bestMove.to,
    promotion: bestMove.promotion as "q" | "r" | "b" | "n" | undefined,
    san: bestMove.san,
    evalCp: Math.round(chess.turn() === "w" ? bestScore : -bestScore),
  };
}
