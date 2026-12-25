"use client";

import React from "react";
import type { TTTMove, TTTState } from "@/games/tic-tac-toe/engine";
import { Button, cx } from "@/components/design-system";
import { sfx } from "@/lib/audio/sfx";

function cellCenter(idx: number): [number, number] {
  const row = Math.floor(idx / 3);
  const col = idx % 3;
  return [(col + 0.5) * 100, (row + 0.5) * 100];
}

export function TicTacToeBoard({
  state,
  canAct,
  viewerId,
  onMove,
}: {
  state: TTTState;
  canAct: boolean;
  viewerId: string | null;
  onMove: (move: TTTMove) => void;
}) {
  const winSet = new Set(state.winningLine ?? []);
  const roundEnded = Boolean(state.roundWinnerId || state.roundIsDraw);

  function handleCellClick(cell: number) {
    if (!canAct || roundEnded || state.board[cell] !== null) return;
    sfx.place();
    onMove({ type: "place", cell });
  }

  let winLineCoords: [number, number, number, number] | null = null;
  if (state.winningLine && state.winningLine.length === 3) {
    const [x1, y1] = cellCenter(state.winningLine[0]);
    const [x2, y2] = cellCenter(state.winningLine[2]);
    winLineCoords = [x1, y1, x2, y2];
  }

  return (
    <div className="flex flex-col items-center gap-6 w-full">
      <div className="w-full max-w-[380px] grid grid-cols-2 gap-3 text-center">
        {state.players.map((p) => {
          const isTurn = state.phase === "playing" && !roundEnded && state.turnPlayerId === p.id;
          return (
            <div
              key={p.id}
              className={cx(
                "rounded-[10px] py-2.5 px-3 border transition-colors",
                isTurn
                  ? "bg-[var(--bg-strong)] border-[var(--fg-ink)]"
                  : "bg-[var(--bg-card)] border-[var(--line)]"
              )}
            >
              <div className="type-mono-xs text-[var(--fg-subtle)]">{state.marks[p.id]}</div>
              <div className="type-caption-strong truncate">{p.name}</div>
              <div className="type-heading-sm mt-0.5">{state.scores[p.id] ?? 0}</div>
            </div>
          );
        })}
      </div>

      {state.bestOf === 3 && (
        <div className="type-mono-xs text-[var(--fg-subtle)]">
          ROUND {state.roundNumber} · BEST OF 3 · DRAWS: {state.draws}
        </div>
      )}

      {/* 3x3 Board with stroke-draw X/O and animated win beam */}
      <div className="relative w-full max-w-[380px] aspect-square p-3.5 sm:p-4 rounded-[18px] bg-[var(--bg-card)] border border-[var(--line-strong)] shadow-[0_10px_24px_-16px_rgba(20,20,19,0.4)] touch-game">
        <div
          className="w-full h-full grid grid-cols-3 gap-2.5 sm:gap-3"
          role="grid"
          aria-label="Tic-Tac-Toe board"
        >
          {state.board.map((val, idx) => {
            const isWin = winSet.has(idx);
            const playable = canAct && !roundEnded && val === null && state.phase === "playing";
            return (
              <button
                key={idx}
                type="button"
                role="gridcell"
                aria-label={`Cell ${idx + 1}${val ? ` ${val}` : " empty"}`}
                disabled={!playable}
                onClick={() => handleCellClick(idx)}
                className={cx(
                  "aspect-square rounded-[12px] border flex items-center justify-center transition-all duration-200 select-none active:scale-95 touch-game shadow-[inset_0_1px_0_rgba(255,255,255,0.55),0_2px_4px_-2px_rgba(20,20,19,0.16)]",
                  isWin
                    ? "bg-[#141413] border-[#141413] text-[#faf9f5]"
                    : "bg-[var(--bg-canvas)] border-[var(--line)]",
                  playable && "cursor-pointer hover:bg-[var(--bg-strong)] hover:border-[var(--line-strong)]",
                  !playable && "cursor-default"
                )}
              >
                {val === "X" && (
                  <svg viewBox="0 0 64 64" className="w-[58%] h-[58%]">
                    <line
                      x1="14"
                      y1="14"
                      x2="50"
                      y2="50"
                      stroke={isWin ? "#faf9f5" : "#c85a3a"}
                      strokeWidth="7"
                      strokeLinecap="round"
                      className="animate-stroke-draw"
                      style={{ strokeDasharray: 60, strokeDashoffset: 60 }}
                    />
                    <line
                      x1="50"
                      y1="14"
                      x2="14"
                      y2="50"
                      stroke={isWin ? "#faf9f5" : "#c85a3a"}
                      strokeWidth="7"
                      strokeLinecap="round"
                      className="animate-stroke-draw"
                      style={{ strokeDasharray: 60, strokeDashoffset: 60, animationDelay: "100ms" }}
                    />
                  </svg>
                )}
                {val === "O" && (
                  <svg viewBox="0 0 64 64" className="w-[58%] h-[58%]">
                    <circle
                      cx="32"
                      cy="32"
                      r="20"
                      fill="none"
                      stroke={isWin ? "#faf9f5" : "#2e4a62"}
                      strokeWidth="7"
                      strokeLinecap="round"
                      className="animate-stroke-draw"
                      style={{ strokeDasharray: 130, strokeDashoffset: 130 }}
                    />
                  </svg>
                )}
              </button>
            );
          })}
        </div>

        {winLineCoords && (
          <svg
            viewBox="0 0 300 300"
            className="absolute inset-4 w-[calc(100%-2rem)] h-[calc(100%-2rem)] pointer-events-none"
            aria-hidden="true"
          >
            <line
              x1={winLineCoords[0]}
              y1={winLineCoords[1]}
              x2={winLineCoords[2]}
              y2={winLineCoords[3]}
              stroke="#e6c77a"
              strokeWidth="6"
              strokeLinecap="round"
              className="animate-stroke-draw"
              style={{ strokeDasharray: 340, strokeDashoffset: 340, animationDuration: "380ms" }}
            />
          </svg>
        )}
      </div>

      {state.bestOf === 3 && state.phase === "playing" && roundEnded && viewerId !== null && (
        <div className="flex flex-col items-center gap-2 animate-fade-in">
          <p className="type-body-sm text-[var(--fg-muted)]">
            {state.roundIsDraw
              ? `Round ${state.roundNumber} ended in a draw.`
              : `${state.players.find((p) => p.id === state.roundWinnerId)?.name} took Round ${state.roundNumber}.`}
          </p>
          <Button variant="primary" onClick={() => onMove({ type: "next_round" })}>
            Start Round {state.roundNumber + 1}
          </Button>
        </div>
      )}
    </div>
  );
}
