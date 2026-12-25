"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  getLegalCheckersMoves,
  type CheckersMove,
  type CheckersSide,
  type CheckersState,
  type Coord,
} from "@/games/checkers/engine";
import { cx } from "@/components/design-system";
import { sfx } from "@/lib/audio/sfx";

interface FlyingChecker {
  side: CheckersSide;
  king: boolean;
  r: number;
  c: number;
  hideEnd: Coord;
  lift: boolean;
}

function CheckerDisc({
  side,
  king,
  className,
}: {
  side: CheckersSide;
  king: boolean;
  className?: string;
}) {
  return (
    <span
      className={cx(
        "relative w-[78%] h-[78%] rounded-full border flex items-center justify-center transition-transform duration-150",
        side === "r"
          ? "disc-3d-crimson border-[#f7dfd9]/90"
          : "disc-3d-obsidian border-[#c8c5b8]/75",
        className
      )}
    >
      {/* Concentric lathe rings */}
      <span
        className={cx(
          "w-[72%] h-[72%] rounded-full border flex items-center justify-center",
          side === "r" ? "border-[#faf9f5]/35" : "border-[#faf9f5]/22"
        )}
      >
        <span
          className={cx(
            "w-[64%] h-[64%] rounded-full border flex items-center justify-center",
            side === "r" ? "border-[#faf9f5]/28" : "border-[#faf9f5]/16"
          )}
        >
          {king && (
            <svg viewBox="0 0 24 24" className="w-[82%] h-[82%] drop-shadow-[0_1px_1px_rgba(0,0,0,0.55)]" aria-label="King crown">
              <path
                d="M3 18L4.5 7.5L9.2 12L12 5.5L14.8 12L19.5 7.5L21 18H3Z"
                fill="#f1cf6d"
                stroke="#6b4e0e"
                strokeWidth="1.2"
                strokeLinejoin="round"
              />
              <rect x="3.5" y="18" width="17" height="2.4" rx="1" fill="#d9ad3c" stroke="#6b4e0e" strokeWidth="1" />
            </svg>
          )}
        </span>
      </span>
      {/* Subtle top-left gloss sheen */}
      <span className="pointer-events-none absolute top-[12%] left-[18%] w-[36%] h-[18%] rounded-full bg-white/25 -rotate-20 blur-[0.4px]" />
    </span>
  );
}

export function CheckersBoard({
  state,
  canAct,
  onMove,
  onAnimationChange,
}: {
  state: CheckersState;
  canAct: boolean;
  onMove: (move: CheckersMove) => void;
  onAnimationChange?: (animating: boolean) => void;
}) {
  const [selected, setSelected] = useState<Coord | null>(null);
  const [flyer, setFlyer] = useState<FlyingChecker | null>(null);
  const prevLenRef = useRef(state.history.length);
  const timersRef = useRef<number[]>([]);

  // Waypoint-by-waypoint multi-jump travel animation
  useEffect(() => {
    const curLen = state.history.length;
    const prevLen = prevLenRef.current;
    prevLenRef.current = curLen;

    if (curLen <= prevLen || curLen === 0) return;
    const last = state.history[curLen - 1];
    if (!last.path || last.path.length < 2) return;

    for (const t of timersRef.current) clearTimeout(t);
    timersRef.current = [];
    onAnimationChange?.(true);

    const endCoord = last.path[last.path.length - 1];
    const landedPiece = state.board[endCoord.r]?.[endCoord.c];
    const stepMs = 230;

    setFlyer({
      side: last.side,
      king: Boolean(landedPiece?.king && !last.crowned),
      r: last.path[0].r,
      c: last.path[0].c,
      hideEnd: endCoord,
      lift: true,
    });

    last.path.slice(1).forEach((wp, idx) => {
      const id = window.setTimeout(() => {
        if (last.captures > 0) sfx.capture();
        else sfx.move();
        setFlyer({
          side: last.side,
          king: Boolean(landedPiece?.king && (!last.crowned || idx === last.path.length - 2)),
          r: wp.r,
          c: wp.c,
          hideEnd: endCoord,
          lift: idx < last.path.length - 2,
        });
      }, 24 + idx * stepMs);
      timersRef.current.push(id);
    });

    const doneId = window.setTimeout(() => {
      setFlyer(null);
      onAnimationChange?.(false);
    }, 24 + (last.path.length - 1) * stepMs + 260);
    timersRef.current.push(doneId);

    return () => {
      for (const t of timersRef.current) clearTimeout(t);
      timersRef.current = [];
    };
  }, [state.history, state.board, onAnimationChange]);

  const legalMoves = useMemo(
    () => (canAct && !flyer && state.phase === "playing" ? getLegalCheckersMoves(state) : []),
    [state, canAct, flyer]
  );

  const hasMandatoryCapture = legalMoves.some((m) => m.captures.length > 0);
  const selectableStarts = useMemo(() => {
    const s = new Set<string>();
    for (const m of legalMoves) s.add(`${m.path[0].r},${m.path[0].c}`);
    return s;
  }, [legalMoves]);

  const destinations = useMemo(() => {
    const map = new Map<string, CheckersMove>();
    if (!selected) return map;
    for (const m of legalMoves) {
      if (m.path[0].r === selected.r && m.path[0].c === selected.c) {
        const dest = m.path[m.path.length - 1];
        map.set(`${dest.r},${dest.c}`, m);
      }
    }
    return map;
  }, [legalMoves, selected]);

  function handleSquareClick(r: number, c: number) {
    if (!canAct || flyer || state.phase !== "playing") return;
    const key = `${r},${c}`;
    const destMove = destinations.get(key);
    if (destMove) {
      onMove(destMove);
      setSelected(null);
      return;
    }
    if (selectableStarts.has(key)) setSelected({ r, c });
    else setSelected(null);
  }

  const rCount = state.board.flat().filter((p) => p?.side === "r").length;
  const bCount = state.board.flat().filter((p) => p?.side === "b").length;
  const cellPct = 100 / state.size;

  return (
    <div className="flex flex-col items-center gap-4 w-full">
      <div className="w-full max-w-[560px] flex flex-wrap items-center justify-between gap-2 px-1">
        <span className="type-mono-xs text-[var(--fg-subtle)]">
          {state.variant === "american" ? "AMERICAN CHECKERS (8×8)" : "INTERNATIONAL DRAUGHTS (10×10)"}
        </span>
        <span className="type-caption text-[var(--fg-muted)]">
          Crimson: {rCount} · Ink: {bCount}
          {hasMandatoryCapture && canAct && (
            <span className="ml-2 type-mono-xs text-[#8f3d2e]">· CAPTURE REQUIRED</span>
          )}
        </span>
      </div>

      <div className="relative w-full max-w-[560px] aspect-square rounded-[10px] overflow-hidden border-[4px] border-[#3d3128] wood-frame touch-game">
        <div
          className="w-full h-full grid"
          style={{
            gridTemplateColumns: `repeat(${state.size}, minmax(0, 1fr))`,
            gridTemplateRows: `repeat(${state.size}, minmax(0, 1fr))`,
          }}
        >
          {state.board.map((row, r) =>
            row.map((piece, c) => {
              const isDark = (r + c) % 2 === 1;
              const key = `${r},${c}`;
              const isSel = selected?.r === r && selected?.c === c;
              const isStart = canAct && selectableStarts.has(key);
              const isDest = destinations.has(key);
              const isHidden = flyer && flyer.hideEnd.r === r && flyer.hideEnd.c === c;
              const isLast =
                state.lastMove &&
                ((state.lastMove.from.r === r && state.lastMove.from.c === c) ||
                  (state.lastMove.to.r === r && state.lastMove.to.c === c));

              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleSquareClick(r, c)}
                  aria-label={`Row ${r + 1} Col ${c + 1}`}
                  className={cx(
                    "relative w-full h-full flex items-center justify-center transition-colors touch-game",
                    isDark ? "bg-[#55483d]" : "bg-[#f1ede0]",
                    isLast && isDark && "!bg-[#7a694c]",
                    isSel && "!bg-[#c4a45a]",
                    (isStart || isDest) && "cursor-pointer hover:brightness-105"
                  )}
                >
                  {isDest && (
                    <span className="w-[34%] h-[34%] rounded-full bg-[#e6c77a] border-2 border-[#141413]/70 shadow-sm pointer-events-none animate-fade-in" />
                  )}
                  {piece && !isHidden && (
                    <CheckerDisc
                      side={piece.side}
                      king={Boolean(piece.king)}
                      className={cx(
                        isStart && !isSel && hasMandatoryCapture && "ring-2 ring-[#f1cf6d] ring-offset-1 ring-offset-[#55483d]",
                        isSel && "scale-110 -translate-y-1 shadow-[0_10px_14px_-4px_rgba(0,0,0,0.45)]"
                      )}
                    />
                  )}
                </button>
              );
            })
          )}
        </div>

        {/* Smooth Multi-Jump Traveling Checker Overlay */}
        {flyer && (
          <div
            className="absolute top-0 left-0 flex items-center justify-center pointer-events-none z-20 will-change-transform"
            style={{
              width: `${cellPct}%`,
              height: `${cellPct}%`,
              transform: `translate(${flyer.c * 100}%, ${flyer.r * 100}%) scale(${flyer.lift ? 1.15 : 1})`,
              transition: "transform 220ms cubic-bezier(0.22, 1, 0.36, 1)",
            }}
          >
            <CheckerDisc
              side={flyer.side}
              king={flyer.king}
              className="shadow-[0_12px_18px_-4px_rgba(0,0,0,0.45)]"
            />
          </div>
        )}
      </div>
    </div>
  );
}
