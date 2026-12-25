"use client";

import React, { useEffect, useState } from "react";
import { RotateCcw, Cpu, Users } from "lucide-react";
import { Button, cx } from "@/components/design-system";
import { sfx } from "@/lib/audio/sfx";
import { saveLocalMatch } from "@/lib/local-archive";

/**
 * Standard Kalah Mancala indices (14 total pits):
 * P1 pits: 0..5 (left to right on bottom), P1 store: 6 (right)
 * P2/AI pits: 7..12 (right to left visually across top), P2 store: 13 (left)
 */
function initialBoard(): number[] {
  return [4, 4, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 4, 0];
}

function sowMove(
  board: number[],
  pit: number,
  player: 0 | 1
): { next: number[]; again: boolean; captured: number } {
  const b = [...board];
  let stones = b[pit];
  b[pit] = 0;
  let idx = pit;
  const oppStore = player === 0 ? 13 : 6;
  const ownStore = player === 0 ? 6 : 13;

  while (stones > 0) {
    idx = (idx + 1) % 14;
    if (idx === oppStore) continue;
    b[idx] += 1;
    stones -= 1;
  }

  let captured = 0;
  const landedOwnSide = player === 0 ? idx >= 0 && idx <= 5 : idx >= 7 && idx <= 12;
  if (landedOwnSide && b[idx] === 1) {
    const opposite = 12 - idx;
    if (b[opposite] > 0) {
      captured = b[opposite] + 1;
      b[ownStore] += captured;
      b[opposite] = 0;
      b[idx] = 0;
    }
  }

  // Sweep if either player's row is empty
  const p1Empty = b.slice(0, 6).every((v) => v === 0);
  const p2Empty = b.slice(7, 13).every((v) => v === 0);
  if (p1Empty || p2Empty) {
    for (let i = 0; i < 6; i++) {
      b[6] += b[i];
      b[i] = 0;
    }
    for (let i = 7; i < 13; i++) {
      b[13] += b[i];
      b[i] = 0;
    }
    return { next: b, again: false, captured };
  }

  return { next: b, again: idx === ownStore, captured };
}

function chooseAiPit(board: number[]): number {
  const legal = [7, 8, 9, 10, 11, 12].filter((i) => board[i] > 0);
  if (legal.length === 0) return -1;
  let bestPit = legal[0];
  let bestScore = -999;
  for (const pit of legal) {
    const res = sowMove(board, pit, 1);
    const score =
      (res.next[13] - board[13]) * 3 +
      (res.again ? 8 : 0) +
      res.captured * 4 +
      (res.next[13] - res.next[6]);
    if (score > bestScore) {
      bestScore = score;
      bestPit = pit;
    }
  }
  return bestPit;
}

const STONE_COLORS = ["#7c4d35", "#4d7c58", "#c47a4c", "#355e8a", "#d4a63a", "#6e5c82"];

function StoneCluster({ count, pitSeed }: { count: number; pitSeed: number }) {
  const shown = Math.min(count, 10);
  return (
    <div className="flex flex-col items-center justify-center gap-0.5">
      <div className="flex flex-wrap items-center justify-center gap-0.5 max-w-[38px] min-h-[24px]">
        {Array.from({ length: shown }).map((_, i) => (
          <span
            key={i}
            className="w-2.5 h-2.5 rounded-full border border-[#141413]/40 shadow-[inset_0_1px_1px_rgba(255,255,255,0.45)]"
            style={{ backgroundColor: STONE_COLORS[(pitSeed + i) % STONE_COLORS.length] }}
          />
        ))}
      </div>
      <span className="type-mono-xs font-bold leading-none">{count}</span>
    </div>
  );
}

export function MancalaGame() {
  const [mode, setMode] = useState<"ai" | "local">("ai");
  const [board, setBoard] = useState<number[]>(initialBoard);
  const [turn, setTurn] = useState<0 | 1>(0);
  const [lastMsg, setLastMsg] = useState("Sow stones counter-clockwise from any bottom pit.");
  const [startedAt, setStartedAt] = useState(Date.now());

  const isGameOver =
    board.slice(0, 6).every((v) => v === 0) && board.slice(7, 13).every((v) => v === 0);

  function reset(nextMode: "ai" | "local" = mode) {
    setMode(nextMode);
    setBoard(initialBoard());
    setTurn(0);
    setLastMsg("Bottom player opens — land in your right store for a bonus turn!");
    setStartedAt(Date.now());
  }

  function handlePit(pit: number) {
    if (isGameOver) return;
    if (turn === 0 && (pit < 0 || pit > 5 || board[pit] === 0)) return;
    if (turn === 1 && (pit < 7 || pit > 12 || board[pit] === 0)) return;

    const { next, again, captured } = sowMove(board, pit, turn);
    setBoard(next);

    const p1Done = next.slice(0, 6).every((v) => v === 0) && next.slice(7, 13).every((v) => v === 0);
    if (p1Done) {
      const won = next[6] > next[13];
      if (won) sfx.win();
      else if (next[6] === next[13]) sfx.check();
      else sfx.lose();
      setLastMsg(
        next[6] === next[13]
          ? `Draw ${next[6]}–${next[13]}!`
          : won
            ? `You win ${next[6]}–${next[13]}!`
            : `${mode === "ai" ? "AI" : "Player 2"} wins ${next[13]}–${next[6]}!`
      );
      saveLocalMatch({
        gameId: "mancala",
        mode,
        opponentLabel: mode === "ai" ? "Kalah AI" : "2P Local",
        result: next[6] === next[13] ? "draw" : won ? "win" : "loss",
        durationMs: Date.now() - startedAt,
        movesCount: next[6] + next[13],
        endedAt: Date.now(),
      });
      return;
    }

    if (captured > 0) sfx.capture();
    else sfx.place();

    if (again) {
      setLastMsg(
        `${turn === 0 ? "Your" : mode === "ai" ? "AI" : "P2"} stone landed in the store — bonus turn!`
      );
    } else {
      const nextTurn: 0 | 1 = turn === 0 ? 1 : 0;
      setTurn(nextTurn);
      setLastMsg(
        captured > 0
          ? `Captured ${captured} stones! ${nextTurn === 0 ? "Your turn." : mode === "ai" ? "AI thinking..." : "Player 2 turn."}`
          : nextTurn === 0
            ? "Your turn."
            : mode === "ai"
              ? "AI thinking..."
              : "Player 2 turn."
      );
    }
  }

  useEffect(() => {
    if (mode !== "ai" || turn !== 1 || isGameOver) return;
    const t = window.setTimeout(() => {
      const aiPit = chooseAiPit(board);
      if (aiPit >= 0) handlePit(aiPit);
    }, 520);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, turn, board, isGameOver]);

  const topPits = [12, 11, 10, 9, 8, 7];
  const botPits = [0, 1, 2, 3, 4, 5];

  return (
    <div className="w-full max-w-[680px] mx-auto flex flex-col gap-4 board-lock touch-game">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1.5">
          <Button variant={mode === "ai" ? "primary" : "small"} onClick={() => reset("ai")}>
            <Cpu className="w-3.5 h-3.5" /> vs AI
          </Button>
          <Button variant={mode === "local" ? "primary" : "small"} onClick={() => reset("local")}>
            <Users className="w-3.5 h-3.5" /> 2P Local
          </Button>
        </div>
        <Button variant="small" onClick={() => reset()}>
          <RotateCcw className="w-3.5 h-3.5" /> New board
        </Button>
      </div>

      {/* Fixed-height status strip */}
      <div className="h-9 rounded-[10px] bg-[var(--bg-card)] border border-[var(--line)] px-3.5 flex items-center justify-between gap-2">
        <span className="type-caption truncate">{lastMsg}</span>
        <span className="type-mono-xs text-[var(--fg-subtle)] shrink-0">
          YOU {board[6]} · {mode === "ai" ? "AI" : "P2"} {board[13]}
        </span>
      </div>

      {/* Wooden Kalah Board */}
      <div
        className="w-full rounded-[24px] border-[4px] border-[#4b3324] wood-frame p-3 sm:p-5 grid grid-cols-8 gap-2 sm:gap-3 items-stretch select-none"
        style={{ background: "linear-gradient(155deg, #c9a273 0%, #a5794d 55%, #845c36 100%)" }}
      >
        {/* Left Store (AI / P2 = index 13) */}
        <div className="col-span-1 rounded-[16px] bg-[#69462a]/85 border border-[#3d281a] shadow-[inset_0_4px_10px_rgba(0,0,0,0.45)] flex flex-col items-center justify-between py-3 px-1 text-[#faf9f5]">
          <span className="type-mono-xs opacity-75">{mode === "ai" ? "AI" : "P2"}</span>
          <span className="type-heading-lg">{board[13]}</span>
          <span className="type-mono-xs opacity-60">STORE</span>
        </div>

        {/* Center 2x6 Pits */}
        <div className="col-span-6 flex flex-col gap-2.5 sm:gap-3">
          {/* Top Row (12..7) */}
          <div className="grid grid-cols-6 gap-1.5 sm:gap-2.5">
            {topPits.map((idx) => {
              const clickable = !isGameOver && mode === "local" && turn === 1 && board[idx] > 0;
              return (
                <button
                  key={idx}
                  type="button"
                  disabled={!clickable}
                  onClick={() => handlePit(idx)}
                  aria-label={`Top pit ${13 - idx}: ${board[idx]} stones`}
                  className={cx(
                    "aspect-square rounded-full bg-[#69462a]/80 border border-[#3d281a] shadow-[inset_0_4px_8px_rgba(0,0,0,0.45)] flex items-center justify-center text-[#faf9f5] transition-transform touch-game",
                    clickable ? "cursor-pointer hover:ring-2 hover:ring-[#e6c77a] active:scale-95" : "cursor-default"
                  )}
                >
                  <StoneCluster count={board[idx]} pitSeed={idx} />
                </button>
              );
            })}
          </div>

          {/* Bottom Row (0..5) */}
          <div className="grid grid-cols-6 gap-1.5 sm:gap-2.5">
            {botPits.map((idx) => {
              const clickable = !isGameOver && turn === 0 && board[idx] > 0;
              return (
                <button
                  key={idx}
                  type="button"
                  disabled={!clickable}
                  onClick={() => handlePit(idx)}
                  aria-label={`Your pit ${idx + 1}: ${board[idx]} stones`}
                  className={cx(
                    "aspect-square rounded-full bg-[#69462a]/80 border border-[#3d281a] shadow-[inset_0_4px_8px_rgba(0,0,0,0.45)] flex items-center justify-center text-[#faf9f5] transition-all touch-game",
                    clickable ? "cursor-pointer hover:ring-2 hover:ring-[#faf9f5] active:scale-95" : "cursor-default opacity-85"
                  )}
                >
                  <StoneCluster count={board[idx]} pitSeed={idx} />
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Store (Player 1 = index 6) */}
        <div className="col-span-1 rounded-[16px] bg-[#69462a]/85 border border-[#3d281a] shadow-[inset_0_4px_10px_rgba(0,0,0,0.45)] flex flex-col items-center justify-between py-3 px-1 text-[#faf9f5]">
          <span className="type-mono-xs opacity-75">YOU</span>
          <span className="type-heading-lg">{board[6]}</span>
          <span className="type-mono-xs opacity-60">STORE</span>
        </div>
      </div>

      {isGameOver && (
        <div className="flex justify-center">
          <Button variant="primary" onClick={() => reset()}>
            Play again
          </Button>
        </div>
      )}
    </div>
  );
}
