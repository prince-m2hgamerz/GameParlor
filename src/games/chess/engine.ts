import { Chess, type Square, type PieceSymbol } from "chess.js";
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
import { getBestChessMove } from "./ai";

export interface ChessTimeControl {
  initialMs: number;
  incrementMs: number;
}

export interface ChessConfig {
  fen?: string;
  timeControl?: ChessTimeControl | null;
}

export interface ChessMoveRecord {
  san: string;
  from: string;
  to: string;
  fen: string;
  color: "w" | "b";
  captured?: string;
}

export interface ChessState {
  fen: string;
  pgn: string;
  players: PlayerSeat[];
  whitePlayerId: string;
  blackPlayerId: string;
  history: ChessMoveRecord[];
  lastMove: { from: string; to: string } | null;
  timeControl: ChessTimeControl | null;
  clocksMs: Record<string, number>;
  resignedPlayerId: string | null;
  drawAgreed: boolean;
  drawOfferFrom: string | null;
  phase: "playing" | "finished";
  winnerId: string | null;
  endReason: string | null;
}

export type ChessMoveInput =
  | { type: "move"; from: string; to: string; promotion?: "q" | "r" | "b" | "n" }
  | { type: "resign" }
  | { type: "offer_draw" }
  | { type: "accept_draw" }
  | { type: "decline_draw" };

export function computeCapturedPieces(fen: string): {
  capturedByWhite: PieceSymbol[];
  capturedByBlack: PieceSymbol[];
  materialDiff: number;
} {
  const start: Record<PieceSymbol, number> = { p: 8, n: 2, b: 2, r: 2, q: 1, k: 1 };
  const values: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  const presentW: Record<PieceSymbol, number> = { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 };
  const presentB: Record<PieceSymbol, number> = { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 };

  const chess = new Chess(fen);
  for (const row of chess.board()) {
    for (const cell of row) {
      if (!cell) continue;
      if (cell.color === "w") presentW[cell.type]++;
      else presentB[cell.type]++;
    }
  }

  const order: PieceSymbol[] = ["q", "r", "b", "n", "p"];
  const capturedByWhite: PieceSymbol[] = [];
  const capturedByBlack: PieceSymbol[] = [];
  let materialDiff = 0;

  for (const p of order) {
    const missingB = Math.max(0, start[p] - presentB[p]);
    const missingW = Math.max(0, start[p] - presentW[p]);
    for (let i = 0; i < missingB; i++) capturedByWhite.push(p);
    for (let i = 0; i < missingW; i++) capturedByBlack.push(p);
    materialDiff += (presentW[p] - presentB[p]) * values[p];
  }

  return { capturedByWhite, capturedByBlack, materialDiff };
}

export function getEndReason(chess: Chess): {
  finished: boolean;
  winnerColor: "w" | "b" | null;
  reason: string | null;
} {
  if (chess.isCheckmate()) {
    return {
      finished: true,
      winnerColor: chess.turn() === "w" ? "b" : "w",
      reason: "Checkmate",
    };
  }
  if (chess.isStalemate()) return { finished: true, winnerColor: null, reason: "Stalemate" };
  if (chess.isThreefoldRepetition()) return { finished: true, winnerColor: null, reason: "Threefold repetition" };
  if (chess.isInsufficientMaterial()) return { finished: true, winnerColor: null, reason: "Insufficient material" };
  if (chess.isDrawByFiftyMoves()) return { finished: true, winnerColor: null, reason: "Fifty-move rule" };
  if (chess.isDraw()) return { finished: true, winnerColor: null, reason: "Draw" };
  return { finished: false, winnerColor: null, reason: null };
}

export const chessModule: GameModule<ChessState, ChessMoveInput, ChessConfig> = {
  meta: GAMES_BY_SLUG.chess as GameMetadata,

  createInitialState(players: PlayerSeat[], config: ChessConfig = {}) {
    if (players.length !== 2) throw new Error("Chess requires exactly 2 players.");
    const chess = config.fen ? new Chess(config.fen) : new Chess();
    const tc = config.timeControl ?? null;
    const clocksMs: Record<string, number> = {};
    if (tc) {
      clocksMs[players[0].id] = tc.initialMs;
      clocksMs[players[1].id] = tc.initialMs;
    }
    const end = getEndReason(chess);
    return {
      fen: chess.fen(),
      pgn: chess.pgn(),
      players,
      whitePlayerId: players[0].id,
      blackPlayerId: players[1].id,
      history: [],
      lastMove: null,
      timeControl: tc,
      clocksMs,
      resignedPlayerId: null,
      drawAgreed: false,
      drawOfferFrom: null,
      phase: end.finished ? "finished" : "playing",
      winnerId: end.winnerColor
        ? end.winnerColor === "w"
          ? players[0].id
          : players[1].id
        : null,
      endReason: end.reason,
    };
  },

  getCurrentPlayerId(state) {
    if (state.phase === "finished") return null;
    const turn = state.fen.split(" ")[1];
    return turn === "w" ? state.whitePlayerId : state.blackPlayerId;
  },

  getLegalMoves(state, playerId) {
    if (state.phase === "finished") return [];
    const current = chessModule.getCurrentPlayerId(state);
    if (current !== playerId) return [];
    const chess = new Chess(state.fen);
    return chess.moves({ verbose: true }).map((m) => ({
      type: "move" as const,
      from: m.from,
      to: m.to,
      promotion: m.promotion as "q" | "r" | "b" | "n" | undefined,
    }));
  },

  validateMove(state, playerId, move): MoveValidationResult {
    if (state.phase === "finished") return { valid: false, reason: "Game is already over." };
    if (!state.players.some((p) => p.id === playerId)) {
      return { valid: false, reason: "You are not a player in this game." };
    }
    if (!move || typeof move !== "object") return { valid: false, reason: "Malformed move." };

    if (move.type === "resign" || move.type === "offer_draw" || move.type === "decline_draw") {
      return { valid: true };
    }
    if (move.type === "accept_draw") {
      if (!state.drawOfferFrom || state.drawOfferFrom === playerId) {
        return { valid: false, reason: "No pending draw offer from your opponent." };
      }
      return { valid: true };
    }
    if (move.type !== "move") return { valid: false, reason: "Unknown chess action." };

    const active = chessModule.getCurrentPlayerId(state);
    if (active !== playerId) return { valid: false, reason: "It is not your turn." };

    try {
      const chess = new Chess(state.fen);
      const res = chess.move({
        from: move.from as Square,
        to: move.to as Square,
        promotion: move.promotion ?? "q",
      });
      if (!res) return { valid: false, reason: "Illegal chess move." };
      return { valid: true };
    } catch {
      return { valid: false, reason: "Illegal chess move." };
    }
  },

  applyMove(state, playerId, move): MoveResult<ChessState> {
    const check = chessModule.validateMove(state, playerId, move);
    if (!check.valid) throw new Error(check.reason || "Invalid chess move");

    if (move.type === "resign") {
      const winner = state.players.find((p) => p.id !== playerId)!;
      const next: ChessState = {
        ...state,
        resignedPlayerId: playerId,
        phase: "finished",
        winnerId: winner.id,
        endReason: "Resignation",
        drawOfferFrom: null,
      };
      return {
        state: next,
        events: [{ type: "resign", message: "Player resigned." }],
        status: chessModule.getStatus(next),
        notation: "resign",
      };
    }

    if (move.type === "offer_draw") {
      const next: ChessState = { ...state, drawOfferFrom: playerId };
      return {
        state: next,
        events: [{ type: "draw_offer", message: "Draw offered." }],
        status: chessModule.getStatus(next),
      };
    }

    if (move.type === "decline_draw") {
      const next: ChessState = { ...state, drawOfferFrom: null };
      return {
        state: next,
        events: [{ type: "draw_decline", message: "Draw offer declined." }],
        status: chessModule.getStatus(next),
      };
    }

    if (move.type === "accept_draw") {
      const next: ChessState = {
        ...state,
        drawAgreed: true,
        drawOfferFrom: null,
        phase: "finished",
        winnerId: null,
        endReason: "Draw by agreement",
      };
      return {
        state: next,
        events: [{ type: "draw_accept", message: "Draw agreed." }],
        status: chessModule.getStatus(next),
        notation: "½–½",
      };
    }

    // Reconstruct full move history in PGN so threefold repetition & 50-move work across moves!
    const chess = new Chess();
    if (state.pgn) {
      try {
        chess.loadPgn(state.pgn);
      } catch {
        chess.load(state.fen);
      }
    } else {
      chess.load(state.fen);
    }

    const applied = chess.move({
      from: move.from as Square,
      to: move.to as Square,
      promotion: move.promotion,
    });
    if (!applied) throw new Error("Illegal move");

    const clocksMs = { ...state.clocksMs };
    if (state.timeControl && clocksMs[playerId] !== undefined) {
      clocksMs[playerId] += state.timeControl.incrementMs;
    }

    const end = getEndReason(chess);
    const events: MoveResult<ChessState>["events"] = [
      {
        type: applied.captured ? "capture" : "move",
        message: applied.san,
        payload: { from: applied.from, to: applied.to, check: chess.isCheck() },
      },
    ];
    if (chess.isCheck() && !end.finished) {
      events.push({ type: "check", message: "Check!" });
    }
    if (end.finished) {
      events.push({ type: "game_over", message: end.reason || "Game over" });
    }

    const next: ChessState = {
      ...state,
      fen: chess.fen(),
      pgn: chess.pgn(),
      lastMove: { from: applied.from, to: applied.to },
      clocksMs,
      drawOfferFrom: null,
      history: [
        ...state.history,
        {
          san: applied.san,
          from: applied.from,
          to: applied.to,
          fen: chess.fen(),
          color: applied.color,
          captured: applied.captured,
        },
      ],
      phase: end.finished ? "finished" : "playing",
      winnerId: end.winnerColor
        ? end.winnerColor === "w"
          ? state.whitePlayerId
          : state.blackPlayerId
        : null,
      endReason: end.reason,
    };

    return {
      state: next,
      events,
      status: chessModule.getStatus(next),
      notation: applied.san,
    };
  },

  getStatus(state): GameStatus {
    if (state.phase === "finished") {
      return {
        phase: "finished",
        winnerIds: state.winnerId ? [state.winnerId] : [],
        isDraw: state.winnerId === null,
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
    if (chessModule.getCurrentPlayerId(state) !== playerId) return null;
    const choice = getBestChessMove(state.fen, difficulty, rng);
    if (!choice) return null;
    return {
      type: "move",
      from: choice.from,
      to: choice.to,
      promotion: choice.promotion,
    };
  },
};
