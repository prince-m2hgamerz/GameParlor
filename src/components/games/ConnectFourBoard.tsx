"use client";

import React, { useEffect, useRef, useState } from "react";
import { C4_COLS, type C4Move, type C4State } from "@/games/connect-four/engine";
import { cx } from "@/components/design-system";
import { sfx } from "@/lib/audio/sfx";

export function ConnectFourBoard({
  state,
  canAct,
  onMove,
  onAnimationChange,
}: {
  state: C4State;
  canAct: boolean;
  onMove: (move: C4Move) => void;
  onAnimationChange?: (animating: boolean) => void;
}) {
  const [hoverCol, setHoverCol] = useState<number | null>(null);
  const [droppingKey, setDroppingKey] = useState<string | null>(null);
  const prevLenRef = useRef(state.history.length);

  useEffect(() => {
    const curLen = state.history.length;
    const prevLen = prevLenRef.current;
    prevLenRef.current = curLen;

    if (curLen <= prevLen || !state.lastMove) return;
    const key = `${curLen}-${state.lastMove.row}-${state.lastMove.col}`;
    setDroppingKey(key);
    onAnimationChange?.(true);
    const dur = 260 + state.lastMove.row * 42;
    const timer = window.setTimeout(() => {
      setDroppingKey(null);
      onAnimationChange?.(false);
    }, dur + 60);
    return () => clearTimeout(timer);
  }, [state.history.length, state.lastMove, onAnimationChange]);

  const winSet = new Set((state.winningCells ?? []).map(([r, c]) => `${r},${c}`));
  const activeDisc = state.discs[state.turnPlayerId] ?? "R";

  function handleDrop(col: number) {
    if (!canAct || droppingKey || state.phase !== "playing" || state.board[0][col] !== null) return;
    sfx.place();
    onMove({ type: "drop", col });
  }

  return (
    <div className="flex flex-col items-center gap-4 w-full">
      <div className="w-full max-w-[540px] grid grid-cols-7 gap-1.5 sm:gap-2 px-2.5 sm:px-3">
        {Array.from({ length: C4_COLS }).map((_, c) => {
          const playable = canAct && !droppingKey && state.phase === "playing" && state.board[0][c] === null;
          return (
            <button
              key={c}
              type="button"
              disabled={!playable}
              onMouseEnter={() => setHoverCol(c)}
              onMouseLeave={() => setHoverCol(null)}
              onClick={() => handleDrop(c)}
              aria-label={`Drop in column ${c + 1}`}
              className={cx(
                "h-9 flex items-center justify-center rounded-full transition-all",
                playable ? "cursor-pointer hover:bg-[var(--bg-strong)]" : "cursor-default opacity-25"
              )}
            >
              {hoverCol === c && playable ? (
                <span
                  className={cx(
                    "w-6 h-6 sm:w-8 sm:h-8 rounded-full border border-[#141413]/70 transition-transform scale-105 relative flex items-center justify-center",
                    activeDisc === "R" ? "disc-3d-ruby" : "disc-3d-amber"
                  )}
                >
                  <span className="w-[54%] h-[54%] rounded-full border border-white/25" />
                </span>
              ) : (
                <span className="type-mono-xs text-[var(--fg-subtle)]">↓{c + 1}</span>
              )}
            </button>
          );
        })}
      </div>

      {/* Classic 7x6 Brushed Steel-Blue Frame with Recessed Holes & 3D Discs */}
      <div
        className="w-full max-w-[540px] rounded-[16px] border-[3px] border-[#182734] p-2.5 sm:p-3.5 grid grid-cols-7 gap-1.5 sm:gap-2.5 touch-game wood-frame"
        style={{
          background: "linear-gradient(165deg, #3f6382 0%, #2c4a64 48%, #21374a 100%)",
        }}
      >
        {state.board.map((row, r) =>
          row.map((cell, c) => {
            const isWin = winSet.has(`${r},${c}`);
            const isLast = state.lastMove?.row === r && state.lastMove?.col === c;
            const isDropping = Boolean(droppingKey && isLast);
            const dropPct = -((r + 1.2) * 116);
            const durMs = 260 + r * 42;
            const playable = canAct && !droppingKey && state.phase === "playing" && state.board[0][c] === null;

            return (
              <button
                key={`${r}-${c}`}
                type="button"
                disabled={!playable}
                onMouseEnter={() => setHoverCol(c)}
                onMouseLeave={() => setHoverCol(null)}
                onClick={() => handleDrop(c)}
                aria-label={`Row ${r + 1}, Column ${c + 1}${cell ? ` ${cell === "R" ? "Red" : "Gold"}` : " empty"}`}
                className={cx(
                  "relative aspect-square rounded-full border border-[#14202b] flex items-center justify-center bg-[#f4f2ea] transition-shadow touch-game overflow-hidden",
                  "shadow-[inset_0_4px_7px_rgba(12,24,34,0.45),inset_0_-1px_2px_rgba(255,255,255,0.65)]",
                  playable ? "cursor-pointer" : "cursor-default",
                  hoverCol === c && playable && !cell && "ring-2 ring-inset ring-[#faf9f5]/45",
                  isWin && "!overflow-visible ring-3 ring-[#faf9f5] ring-offset-2 ring-offset-[#2c4a64] animate-win-pulse"
                )}
              >
                {cell && (
                  <span
                    className={cx(
                      "relative w-[96%] h-[96%] rounded-full flex items-center justify-center",
                      cell === "R" ? "disc-3d-ruby" : "disc-3d-amber",
                      isDropping && "will-change-transform"
                    )}
                    style={{
                      ["--drop-from" as string]: `${dropPct}%`,
                      animation: isDropping
                        ? `c4GravityDrop ${durMs}ms cubic-bezier(0.32, 0.04, 0.56, 1) forwards`
                        : undefined,
                    }}
                  >
                    <span className="w-[62%] h-[62%] rounded-full border border-white/28" />
                    <span className="pointer-events-none absolute top-[14%] left-[20%] w-[34%] h-[16%] rounded-full bg-white/35 -rotate-20 blur-[0.4px]" />
                  </span>
                )}
              </button>
            );
          })
        )}
      </div>

      <div className="w-full max-w-[540px] flex items-center justify-between gap-3 px-1">
        {state.players.map((p) => {
          const d = state.discs[p.id];
          return (
            <div key={p.id} className="flex items-center gap-2 type-caption-strong">
              <span
                className={cx(
                  "w-4 h-4 rounded-full border border-[#141413]/70",
                  d === "R" ? "disc-3d-ruby" : "disc-3d-amber"
                )}
              />
              <span>{p.name}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
