"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { getLegalReversiMoves, type ReversiMove, type ReversiState } from "@/games/reversi/engine";
import { cx } from "@/components/design-system";
import { sfx } from "@/lib/audio/sfx";

export function ReversiBoard({
  state,
  canAct,
  onMove,
  onAnimationChange,
}: {
  state: ReversiState;
  canAct: boolean;
  onMove: (move: ReversiMove) => void;
  onAnimationChange?: (animating: boolean) => void;
}) {
  const [animSeq, setAnimSeq] = useState(0);
  const prevLenRef = useRef(state.history.length);

  useEffect(() => {
    const curLen = state.history.length;
    const prevLen = prevLenRef.current;
    prevLenRef.current = curLen;
    if (curLen <= prevLen || !state.lastMove) return;

    setAnimSeq((s) => s + 1);
    const maxDist = Math.max(
      1,
      ...state.lastMove.flipped.map(
        ([fr, fc]) => Math.abs(fr - state.lastMove!.row) + Math.abs(fc - state.lastMove!.col)
      )
    );
    onAnimationChange?.(true);
    const timer = window.setTimeout(() => {
      onAnimationChange?.(false);
    }, maxDist * 55 + 420);
    return () => clearTimeout(timer);
  }, [state.history.length, state.lastMove, onAnimationChange]);

  const legalSet = useMemo(() => {
    const s = new Set<string>();
    if (!canAct || state.phase !== "playing") return s;
    for (const m of getLegalReversiMoves(state.board, state.turn)) {
      s.add(`${m.row},${m.col}`);
    }
    return s;
  }, [state, canAct]);

  const flippedDelays = useMemo(() => {
    const map = new Map<string, number>();
    if (!state.lastMove) return map;
    for (const [fr, fc] of state.lastMove.flipped) {
      const dist = Math.abs(fr - state.lastMove.row) + Math.abs(fc - state.lastMove.col);
      map.set(`${fr},${fc}`, dist * 55);
    }
    return map;
  }, [state.lastMove]);

  function handlePlace(row: number, col: number) {
    if (!legalSet.has(`${row},${col}`)) return;
    sfx.flip();
    onMove({ type: "place", row, col });
  }

  return (
    <div className="flex flex-col items-center gap-4 w-full">
      <div className="w-full max-w-[520px] grid grid-cols-2 gap-3">
        {state.players.map((p) => {
          const disc = state.discs[p.id];
          const isTurn = state.phase === "playing" && state.turn === disc;
          return (
            <div
              key={p.id}
              className={cx(
                "rounded-[10px] px-4 py-2.5 border flex items-center justify-between gap-2 transition-colors",
                isTurn ? "bg-[var(--bg-strong)] border-[var(--fg-ink)]" : "bg-[var(--bg-card)] border-[var(--line)]"
              )}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className={cx(
                    "w-4 h-4 rounded-full border border-[#141413]/70 shrink-0",
                    disc === "B" ? "disc-3d-obsidian" : "disc-3d-ivory"
                  )}
                />
                <span className="type-caption-strong truncate">{p.name}</span>
              </div>
              <span className="type-heading-sm">{state.counts[disc]}</span>
            </div>
          );
        })}
      </div>

      <div className="w-full max-w-[520px] aspect-square rounded-[10px] overflow-hidden border-[4px] border-[#1c2b22] felt-board grid grid-cols-8 grid-rows-8 touch-game">
        {state.board.map((row, r) =>
          row.map((cell, c) => {
            const key = `${r},${c}`;
            const isLegal = legalSet.has(key);
            const flipDelay = flippedDelays.get(key);
            const isLast = state.lastMove?.row === r && state.lastMove?.col === c;
            return (
              <button
                key={key}
                type="button"
                disabled={!isLegal}
                onClick={() => handlePlace(r, c)}
                aria-label={`Row ${r + 1} Column ${c + 1}${cell ? ` ${cell}` : ""}`}
                className={cx(
                  "relative border border-[#0f2419]/45 flex items-center justify-center transition-colors [perspective:450px] touch-game",
                  isLegal && "cursor-pointer hover:bg-[#3f7a58]/55",
                  isLast && "bg-[#437f5c]/45"
                )}
              >
                {cell ? (
                  <span
                    key={`${key}-${animSeq}-${flipDelay ?? 0}`}
                    className={cx(
                      "relative w-[80%] h-[80%] rounded-full border flex items-center justify-center",
                      cell === "B"
                        ? "disc-3d-obsidian border-[#4d4c47]"
                        : "disc-3d-ivory border-[#b8b3a4]",
                      isLast && "animate-disc-pop",
                      flipDelay !== undefined && "animate-reversi-flip"
                    )}
                    style={
                      flipDelay !== undefined
                        ? { animationDelay: `${flipDelay}ms` }
                        : undefined
                    }
                  >
                    <span
                      className={cx(
                        "w-[72%] h-[72%] rounded-full border",
                        cell === "B" ? "border-white/14" : "border-[#141413]/12"
                      )}
                    />
                    <span className="pointer-events-none absolute top-[12%] left-[20%] w-[34%] h-[16%] rounded-full bg-white/30 -rotate-20 blur-[0.4px]" />
                  </span>
                ) : (
                  isLegal && (
                    <span className="w-[26%] h-[26%] rounded-full bg-[#f0d174]/85 border border-[#141413]/45 shadow-[0_0_6px_rgba(240,209,116,0.45)] animate-fade-in" />
                  )
                )}
              </button>
            );
          })
        )}
      </div>

      <p className="type-caption text-[var(--fg-muted)]">{state.lastEvent}</p>
    </div>
  );
}
