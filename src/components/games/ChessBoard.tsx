"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Chess, type Square, type PieceSymbol } from "chess.js";
import { RotateCcw, BookOpen, Download, Upload, FlipVertical2, Flag, Handshake } from "lucide-react";
import {
  computeCapturedPieces,
  type ChessMoveInput,
  type ChessState,
} from "@/games/chess/engine";
import { CHESS_OPENINGS } from "@/games/chess/openings";
import { Button, CodeChip, Modal, cx } from "@/components/design-system";
import { sfx } from "@/lib/audio/sfx";

const PIECE_UNICODE: Record<string, string> = {
  wp: "♙", wn: "♘", wb: "♗", wr: "♖", wq: "♕", wk: "♔",
  bp: "♟", bn: "♞", bb: "♝", br: "♜", bq: "♛", bk: "♚",
};

const FILES = ["a", "b", "c", "d", "e", "f", "g", "h"];
const RANKS = ["8", "7", "6", "5", "4", "3", "2", "1"];

function formatClock(ms: number): string {
  const safe = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function squareToPercent(sq: string, flipped: boolean): { x: number; y: number } {
  const fileIdx = FILES.indexOf(sq[0]);
  const rankIdx = RANKS.indexOf(sq[1]);
  const col = flipped ? 7 - fileIdx : fileIdx;
  const row = flipped ? 7 - rankIdx : rankIdx;
  return { x: col * 12.5, y: row * 12.5 };
}

interface FlyingPiece {
  id: string;
  glyph: string;
  color: "w" | "b";
  from: { x: number; y: number };
  to: { x: number; y: number };
  active: boolean;
  hideSq: string;
}

export function ChessBoard({
  state,
  canAct,
  viewerId,
  mode,
  clocksDisplay,
  onMove,
  onUndo,
  onLoadFen,
  onAnimationChange,
}: {
  state: ChessState;
  canAct: boolean;
  viewerId: string | null;
  mode: "ai" | "local" | "online";
  clocksDisplay?: Record<string, number>;
  onMove: (move: ChessMoveInput) => void;
  onUndo?: () => void;
  onLoadFen?: (fen: string) => void;
  onAnimationChange?: (animating: boolean) => void;
}) {
  const [selected, setSelected] = useState<Square | null>(null);
  const [flipped, setFlipped] = useState(() => mode === "online" && viewerId === state.blackPlayerId);
  const [promotionPending, setPromotionPending] = useState<{ from: Square; to: Square } | null>(null);
  const [openingsOpen, setOpeningsOpen] = useState(false);
  const [fenModalOpen, setFenModalOpen] = useState(false);
  const [fenInput, setFenInput] = useState(state.fen);
  const [pgnFeedback, setPgnFeedback] = useState("");
  const [replayIdx, setReplayIdx] = useState<number | null>(null);
  const [flyingPieces, setFlyingPieces] = useState<FlyingPiece[]>([]);
  const [fadingCapture, setFadingCapture] = useState<{ glyph: string; color: "w" | "b"; pos: { x: number; y: number } } | null>(null);
  const prevLenRef = useRef<number>(state.history.length);

  const displayedFen =
    replayIdx !== null && state.history[replayIdx] ? state.history[replayIdx].fen : state.fen;

  const chess = useMemo(() => new Chess(displayedFen), [displayedFen]);
  const liveBoard = chess.board();
  const captured = useMemo(() => computeCapturedPieces(displayedFen), [displayedFen]);

  // Smooth GPU travel animation for pieces (normal moves, captures, en passant, castling!)
  useEffect(() => {
    const curLen = state.history.length;
    const prevLen = prevLenRef.current;
    prevLenRef.current = curLen;

    if (replayIdx !== null || curLen <= prevLen || curLen === 0) return;
    const last = state.history[curLen - 1];
    const tmp = new Chess(last.fen);
    const landed = tmp.get(last.to as Square);
    if (!landed) return;

    const flyers: FlyingPiece[] = [
      {
        id: `m-${curLen}-main`,
        glyph: PIECE_UNICODE[`${last.color}${landed.type}`],
        color: last.color,
        from: squareToPercent(last.from, flipped),
        to: squareToPercent(last.to, flipped),
        active: false,
        hideSq: last.to,
      },
    ];

    // Simultaneous Rook glide on castling
    if (last.san.startsWith("O-O")) {
      const rank = last.color === "w" ? "1" : "8";
      const isQueenSide = last.san.startsWith("O-O-O");
      const rookFrom = `${isQueenSide ? "a" : "h"}${rank}`;
      const rookTo = `${isQueenSide ? "d" : "f"}${rank}`;
      flyers.push({
        id: `m-${curLen}-rook`,
        glyph: PIECE_UNICODE[`${last.color}r`],
        color: last.color,
        from: squareToPercent(rookFrom, flipped),
        to: squareToPercent(rookTo, flipped),
        active: false,
        hideSq: rookTo,
      });
    }

    if (last.captured) {
      const oppColor: "w" | "b" = last.color === "w" ? "b" : "w";
      const isEnPassant =
        landed.type === "p" && last.from[0] !== last.to[0] && last.captured === "p";
      const capSq = isEnPassant ? `${last.to[0]}${last.from[1]}` : last.to;
      setFadingCapture({
        glyph: PIECE_UNICODE[`${oppColor}${last.captured}`],
        color: oppColor,
        pos: squareToPercent(capSq, flipped),
      });
    } else {
      setFadingCapture(null);
    }

    setFlyingPieces(flyers);
    onAnimationChange?.(true);

    const raf1 = requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        setFlyingPieces((cur) => cur.map((f) => ({ ...f, active: true })));
      });
    });

    const endTimer = setTimeout(() => {
      setFlyingPieces([]);
      setFadingCapture(null);
      onAnimationChange?.(false);
    }, 310);

    return () => {
      cancelAnimationFrame(raf1);
      clearTimeout(endTimer);
    };
  }, [state.history, flipped, replayIdx, onAnimationChange]);

  const hiddenSquares = useMemo(
    () => new Set(flyingPieces.map((f) => f.hideSq)),
    [flyingPieces]
  );

  const legalTargets = useMemo(() => {
    if (!selected || replayIdx !== null) return new Map<string, boolean>();
    const map = new Map<string, boolean>();
    const moves = chess.moves({ square: selected, verbose: true });
    for (const m of moves) map.set(m.to, Boolean(m.promotion));
    return map;
  }, [chess, selected, replayIdx]);

  const checkedSquare = useMemo(() => {
    if (!chess.isCheck()) return null;
    const turn = chess.turn();
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = liveBoard[r][c];
        if (p && p.type === "k" && p.color === turn) {
          return `${FILES[c]}${8 - r}`;
        }
      }
    }
    return null;
  }, [chess, liveBoard]);

  function attemptMove(from: Square, to: Square) {
    const moves = chess.moves({ square: from, verbose: true });
    const match = moves.filter((m) => m.to === to);
    if (match.length === 0) return false;
    if (match.some((m) => m.promotion)) {
      setPromotionPending({ from, to });
      return true;
    }
    const chosen = match[0];
    if (chosen.captured) sfx.capture();
    else sfx.move();
    onMove({ type: "move", from, to });
    setSelected(null);
    return true;
  }

  function handleSquareClick(sq: Square) {
    if (!canAct || replayIdx !== null || state.phase !== "playing") return;
    if (selected) {
      if (selected === sq) {
        setSelected(null);
        return;
      }
      if (attemptMove(selected, sq)) return;
    }
    const piece = chess.get(sq);
    if (piece && piece.color === chess.turn()) {
      setSelected(sq);
    } else {
      setSelected(null);
    }
  }

  const orderedRanks = flipped ? [...RANKS].reverse() : RANKS;
  const orderedFiles = flipped ? [...FILES].reverse() : FILES;
  const drawOfferForMe = state.drawOfferFrom && state.drawOfferFrom !== viewerId;

  function handleCopyPgn() {
    navigator.clipboard?.writeText(state.pgn || state.fen);
    setPgnFeedback("Copied PGN/FEN");
    setTimeout(() => setPgnFeedback(""), 2200);
  }

  function handleImportFen() {
    try {
      new Chess(fenInput.trim());
      onLoadFen?.(fenInput.trim());
      setFenModalOpen(false);
    } catch {
      setPgnFeedback("Invalid FEN string");
    }
  }

  const topPlayer = flipped ? state.players[0] : state.players[1];
  const bottomPlayer = flipped ? state.players[1] : state.players[0];
  const topCaptured = flipped ? captured.capturedByWhite : captured.capturedByBlack;
  const bottomCaptured = flipped ? captured.capturedByBlack : captured.capturedByWhite;
  const clocks = clocksDisplay ?? state.clocksMs;

  return (
    <div className="w-full grid grid-cols-1 xl:grid-cols-12 gap-6 items-start board-lock">
      {/* Main Board Column */}
      <div className="xl:col-span-8 flex flex-col gap-3">
        {/* Top Player Strip (fixed min-h prevents captured pieces line wrap jump) */}
        <div className="min-h-[36px] flex items-center justify-between gap-3 px-1">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <span
              className="w-3.5 h-3.5 rounded-full border border-[#141413] shrink-0"
              style={{ backgroundColor: topPlayer.id === state.whitePlayerId ? "#faf9f5" : "#141413" }}
            />
            <span className="type-title-sm truncate shrink-0 max-w-[140px]">{topPlayer.name}</span>
            <span className="type-caption text-[var(--fg-muted)] truncate whitespace-nowrap min-w-0">
              {topCaptured.map((p) => PIECE_UNICODE[`${topPlayer.id === state.whitePlayerId ? "b" : "w"}${p}`]).join("")}
            </span>
          </div>
          {state.timeControl && (
            <span
              className={cx(
                "px-3 py-1 rounded-[6px] type-code border transition-colors",
                chess.turn() === (topPlayer.id === state.whitePlayerId ? "w" : "b")
                  ? "bg-[#141413] text-[#faf9f5] border-[#141413]"
                  : "bg-[var(--bg-card)] text-[var(--fg-ink)] border-[var(--line)]"
              )}
            >
              {formatClock(clocks[topPlayer.id] ?? state.timeControl.initialMs)}
            </span>
          )}
        </div>

        {/* 8x8 Chessboard with beveled frame, grounded piece shadows & GPU glide */}
        <div className="relative w-full max-w-[600px] mx-auto aspect-square rounded-[10px] overflow-hidden border-[4px] border-[#382f27] wood-frame touch-game">
          <div className="w-full h-full grid grid-cols-8 grid-rows-8">
            {orderedRanks.map((rank, rIdx) =>
              orderedFiles.map((file, fIdx) => {
                const sq = `${file}${rank}` as Square;
                const fileNum = FILES.indexOf(file);
                const rankNum = 8 - Number(rank);
                const piece = liveBoard[rankNum][fileNum];
                const isLight = (fileNum + rankNum) % 2 === 0;
                const isSelected = selected === sq;
                const isLast =
                  state.lastMove && (state.lastMove.from === sq || state.lastMove.to === sq) && replayIdx === null;
                const isLegal = legalTargets.has(sq);
                const isCheck = checkedSquare === sq;
                const isHidden = hiddenSquares.has(sq);

                return (
                  <button
                    key={sq}
                    type="button"
                    onClick={() => handleSquareClick(sq)}
                    onDragOver={(e) => {
                      if (isLegal) e.preventDefault();
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      const fromSq = e.dataTransfer.getData("text/plain") as Square;
                      if (fromSq) attemptMove(fromSq, sq);
                    }}
                    aria-label={`${sq}${piece ? ` ${piece.color === "w" ? "white" : "black"} ${piece.type}` : ""}`}
                    className={cx(
                      "group relative w-full h-full flex items-center justify-center cursor-pointer transition-colors duration-150 touch-game",
                      isLight ? "bg-[#f2eee0]" : "bg-[#5c7058]",
                      isLast && (isLight ? "!bg-[#eadba2]" : "!bg-[#8c9658]"),
                      isSelected && "!bg-[#cba855]",
                      isCheck && "!bg-[#b94235] animate-check-pulse"
                    )}
                  >
                    {fIdx === 0 && (
                      <span
                        className={cx(
                          "absolute top-0.5 left-1 text-[9px] sm:text-[10px] font-mono leading-none pointer-events-none opacity-80",
                          isLight ? "text-[#5a5850]" : "text-[#f2eee0]"
                        )}
                      >
                        {rank}
                      </span>
                    )}
                    {rIdx === 7 && (
                      <span
                        className={cx(
                          "absolute bottom-0.5 right-1 text-[9px] sm:text-[10px] font-mono leading-none pointer-events-none opacity-80",
                          isLight ? "text-[#5a5850]" : "text-[#f2eee0]"
                        )}
                      >
                        {file}
                      </span>
                    )}

                    {isLegal && !piece && (
                      <span className="w-[28%] h-[28%] rounded-full bg-[#141413]/30 shadow-[inset_0_1px_1px_rgba(255,255,255,0.2)] pointer-events-none animate-fade-in" />
                    )}
                    {isLegal && piece && (
                      <span className="absolute inset-0 pointer-events-none">
                        <span className="absolute top-1 left-1 w-2.5 h-2.5 border-t-[3px] border-l-[3px] border-[#141413]/55 rounded-tl-[2px]" />
                        <span className="absolute top-1 right-1 w-2.5 h-2.5 border-t-[3px] border-r-[3px] border-[#141413]/55 rounded-tr-[2px]" />
                        <span className="absolute bottom-1 left-1 w-2.5 h-2.5 border-b-[3px] border-l-[3px] border-[#141413]/55 rounded-bl-[2px]" />
                        <span className="absolute bottom-1 right-1 w-2.5 h-2.5 border-b-[3px] border-r-[3px] border-[#141413]/55 rounded-br-[2px]" />
                      </span>
                    )}

                    {piece && !isHidden && (
                      <span
                        draggable={canAct && replayIdx === null && piece.color === chess.turn()}
                        onDragStart={(e) => {
                          setSelected(sq);
                          e.dataTransfer.setData("text/plain", sq);
                        }}
                        className={cx(
                          "text-[clamp(1.5rem,7vw,3.2rem)] leading-none select-none transition-transform duration-150",
                          canAct && replayIdx === null && piece.color === chess.turn() && "group-hover:scale-105 group-hover:-translate-y-0.5",
                          isSelected && "!scale-112 !-translate-y-1",
                          piece.color === "w"
                            ? "text-[#fffdf7] [text-shadow:0_0_2px_#141413,0_1px_1px_#141413,0_-1px_1px_#141413,1px_0_1px_#141413,-1px_0_1px_#141413,0_3px_4px_rgba(20,20,19,0.42)]"
                            : "text-[#171614] [text-shadow:0_1px_0_rgba(255,255,245,0.22),0_3px_4px_rgba(20,20,19,0.42)]"
                        )}
                      >
                        {PIECE_UNICODE[`${piece.color}${piece.type}`]}
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>

          {/* Capture Fade-Out Layer */}
          {fadingCapture && (
            <div
              className="absolute w-[12.5%] h-[12.5%] flex items-center justify-center pointer-events-none z-10 animate-capture-fade"
              style={{ left: `${fadingCapture.pos.x}%`, top: `${fadingCapture.pos.y}%` }}
            >
              <span
                className={cx(
                  "text-[clamp(1.45rem,6.8vw,3.1rem)] leading-none",
                  fadingCapture.color === "w"
                    ? "text-[#faf9f5] [text-shadow:0_0_2px_#141413,0_1px_1px_#141413]"
                    : "text-[#141413]"
                )}
              >
                {fadingCapture.glyph}
              </span>
            </div>
          )}

          {/* Smooth Traveling Piece Overlay */}
          {flyingPieces.map((fp) => (
            <div
              key={fp.id}
              className="absolute top-0 left-0 w-[12.5%] h-[12.5%] flex items-center justify-center pointer-events-none z-20 will-change-transform"
              style={{
                transform: `translate(${(fp.active ? fp.to.x : fp.from.x) * 8}%, ${(fp.active ? fp.to.y : fp.from.y) * 8}%)`,
                transition: "transform 280ms cubic-bezier(0.22, 1, 0.36, 1)",
              }}
            >
              <span
                className={cx(
                  "text-[clamp(1.45rem,6.8vw,3.1rem)] leading-none scale-105",
                  fp.color === "w"
                    ? "text-[#faf9f5] [text-shadow:0_0_2px_#141413,0_1px_1px_#141413,0_-1px_1px_#141413,1px_0_1px_#141413,-1px_0_1px_#141413]"
                    : "text-[#141413]"
                )}
              >
                {fp.glyph}
              </span>
            </div>
          ))}
        </div>

        {/* Bottom Player Strip (fixed min-h prevents captured pieces line wrap jump) */}
        <div className="min-h-[36px] flex items-center justify-between gap-3 px-1">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <span
              className="w-3.5 h-3.5 rounded-full border border-[#141413] shrink-0"
              style={{ backgroundColor: bottomPlayer.id === state.whitePlayerId ? "#faf9f5" : "#141413" }}
            />
            <span className="type-title-sm truncate shrink-0 max-w-[140px]">{bottomPlayer.name}</span>
            <span className="type-caption text-[var(--fg-muted)] truncate whitespace-nowrap min-w-0">
              {bottomCaptured.map((p) => PIECE_UNICODE[`${bottomPlayer.id === state.whitePlayerId ? "b" : "w"}${p}`]).join("")}
            </span>
          </div>
          {state.timeControl && (
            <span
              className={cx(
                "px-3 py-1 rounded-[6px] type-code border transition-colors",
                chess.turn() === (bottomPlayer.id === state.whitePlayerId ? "w" : "b")
                  ? "bg-[#141413] text-[#faf9f5] border-[#141413]"
                  : "bg-[var(--bg-card)] text-[var(--fg-ink)] border-[var(--line)]"
              )}
            >
              {formatClock(clocks[bottomPlayer.id] ?? state.timeControl.initialMs)}
            </span>
          )}
        </div>

        {drawOfferForMe && state.phase === "playing" && (
          <div className="rounded-[10px] bg-[var(--bg-strong)] border border-[var(--line)] px-4 py-3 flex flex-wrap items-center justify-between gap-3 animate-fade-in">
            <span className="type-body-sm">Your opponent offered a draw.</span>
            <div className="flex gap-2">
              <Button variant="primary" onClick={() => onMove({ type: "accept_draw" })}>
                Accept
              </Button>
              <Button variant="secondary" onClick={() => onMove({ type: "decline_draw" })}>
                Decline
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Right Side Chess Panel */}
      <div className="xl:col-span-4 flex flex-col gap-4">
        <div className="rounded-[12px] bg-[var(--bg-card)] border border-[var(--line)] p-4">
          <div className="flex items-center justify-between pb-3 border-b border-[var(--line)]">
            <span className="type-mono-xs text-[var(--fg-subtle)]">MOVE HISTORY (SAN)</span>
            <span className="type-mono-xs text-[var(--fg-muted)]">
              {captured.materialDiff === 0
                ? "EVEN"
                : captured.materialDiff > 0
                  ? `W +${captured.materialDiff}`
                  : `B +${Math.abs(captured.materialDiff)}`}
            </span>
          </div>

          <div className="max-h-[240px] overflow-y-auto mt-2 pr-1">
            {state.history.length === 0 ? (
              <p className="type-caption text-[var(--fg-muted)] py-4 text-center">
                No moves yet. White opens.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-1">
                {Array.from({ length: Math.ceil(state.history.length / 2) }).map((_, pairIdx) => {
                  const wIdx = pairIdx * 2;
                  const bIdx = pairIdx * 2 + 1;
                  const w = state.history[wIdx];
                  const b = state.history[bIdx];
                  return (
                    <div key={pairIdx} className="grid grid-cols-12 items-center type-code py-0.5">
                      <span className="col-span-2 text-[var(--fg-subtle)]">{pairIdx + 1}.</span>
                      <button
                        type="button"
                        onClick={() => setReplayIdx(replayIdx === wIdx ? null : wIdx)}
                        className={cx(
                          "col-span-5 text-left px-2 py-0.5 rounded-[4px] cursor-pointer transition-colors",
                          replayIdx === wIdx ? "bg-[#141413] text-[#faf9f5]" : "hover:bg-[var(--bg-strong)]"
                        )}
                      >
                        {w.san}
                      </button>
                      {b ? (
                        <button
                          type="button"
                          onClick={() => setReplayIdx(replayIdx === bIdx ? null : bIdx)}
                          className={cx(
                            "col-span-5 text-left px-2 py-0.5 rounded-[4px] cursor-pointer transition-colors",
                            replayIdx === bIdx ? "bg-[#141413] text-[#faf9f5]" : "hover:bg-[var(--bg-strong)]"
                          )}
                        >
                          {b.san}
                        </button>
                      ) : (
                        <span className="col-span-5" />
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {replayIdx !== null && (
            <div className="mt-3 pt-2 border-t border-[var(--line)] flex items-center justify-between">
              <span className="type-mono-xs text-[var(--fg-muted)]">PREVIEWING MOVE {replayIdx + 1}</span>
              <Button variant="small" onClick={() => setReplayIdx(null)}>
                Live position
              </Button>
            </div>
          )}
        </div>

        <div className="rounded-[12px] bg-[var(--bg-card)] border border-[var(--line)] p-4 flex flex-col gap-2">
          <div className="flex flex-wrap gap-2">
            <Button variant="small" onClick={() => setFlipped((v) => !v)}>
              <FlipVertical2 className="w-3.5 h-3.5" /> Flip
            </Button>
            {mode !== "online" && onUndo && state.history.length > 0 && state.phase === "playing" && (
              <Button variant="small" onClick={onUndo}>
                <RotateCcw className="w-3.5 h-3.5" /> Undo
              </Button>
            )}
            {state.phase === "playing" && canAct && mode === "online" && (
              <Button variant="small" onClick={() => onMove({ type: "offer_draw" })}>
                <Handshake className="w-3.5 h-3.5" /> Offer draw
              </Button>
            )}
            {state.phase === "playing" && (
              <Button variant="small" onClick={() => onMove({ type: "resign" })}>
                <Flag className="w-3.5 h-3.5" /> Resign
              </Button>
            )}
          </div>

          <div className="flex flex-wrap gap-2 pt-2 border-t border-[var(--line)]">
            <Button variant="small" onClick={() => setOpeningsOpen(true)}>
              <BookOpen className="w-3.5 h-3.5" /> Openings
            </Button>
            <Button variant="small" onClick={handleCopyPgn}>
              <Download className="w-3.5 h-3.5" /> Copy PGN
            </Button>
            {mode !== "online" && onLoadFen && (
              <Button
                variant="small"
                onClick={() => {
                  setFenInput(state.fen);
                  setFenModalOpen(true);
                }}
              >
                <Upload className="w-3.5 h-3.5" /> Load FEN
              </Button>
            )}
          </div>
          {pgnFeedback && (
            <p className="type-caption text-[var(--fg-muted)]">{pgnFeedback}</p>
          )}
        </div>

        <div className="rounded-[12px] bg-[var(--bg-card)] border border-[var(--line)] p-3 overflow-hidden">
          <div className="type-mono-xs text-[var(--fg-subtle)] mb-1">POSITION (FEN)</div>
          <CodeChip className="w-full overflow-x-auto block whitespace-nowrap text-[11px]">
            {displayedFen}
          </CodeChip>
        </div>
      </div>

      <Modal
        open={Boolean(promotionPending)}
        onClose={() => setPromotionPending(null)}
        title="Promote pawn"
        maxWidth="max-w-sm"
      >
        <div className="grid grid-cols-4 gap-3">
          {(["q", "r", "b", "n"] as PieceSymbol[]).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => {
                if (!promotionPending) return;
                onMove({
                  type: "move",
                  from: promotionPending.from,
                  to: promotionPending.to,
                  promotion: p as "q" | "r" | "b" | "n",
                });
                setPromotionPending(null);
                setSelected(null);
                sfx.capture();
              }}
              className="aspect-square rounded-[10px] border border-[var(--line)] bg-[var(--bg-card)] hover:bg-[var(--bg-strong)] text-4xl flex items-center justify-center cursor-pointer transition-transform active:scale-95"
            >
              {PIECE_UNICODE[`${chess.turn()}${p}`]}
            </button>
          ))}
        </div>
      </Modal>

      <Modal
        open={openingsOpen}
        onClose={() => setOpeningsOpen(false)}
        title="Opening lessons"
        maxWidth="max-w-2xl"
      >
        <div className="divide-y divide-[var(--line)]">
          {CHESS_OPENINGS.map((op) => (
            <div key={op.id} className="py-4 first:pt-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="type-mono-xs text-[var(--fg-subtle)] mr-2">{op.eco}</span>
                  <span className="type-title-sm">{op.name}</span>
                </div>
                {mode !== "online" && onLoadFen && (
                  <Button
                    variant="small"
                    onClick={() => {
                      onLoadFen(op.fen);
                      setOpeningsOpen(false);
                    }}
                  >
                    Practice position
                  </Button>
                )}
              </div>
              <p className="type-code text-[var(--fg-muted)] mt-1">{op.moves.join(" ")}</p>
              <p className="type-body-serif text-[var(--fg-muted)] mt-1">{op.summary}</p>
            </div>
          ))}
        </div>
      </Modal>

      <Modal
        open={fenModalOpen}
        onClose={() => setFenModalOpen(false)}
        title="Import FEN position"
        maxWidth="max-w-lg"
      >
        <div className="space-y-4">
          <input
            type="text"
            value={fenInput}
            onChange={(e) => setFenInput(e.target.value)}
            className="w-full h-10 px-3 rounded-[8px] bg-[var(--bg-card)] border border-[var(--line)] type-code"
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setFenModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={handleImportFen}>
              Load board
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
