"use client";

import React, { useEffect, useState } from "react";
import { RotateCcw } from "lucide-react";
import { Button, cx } from "@/components/design-system";
import { sfx } from "@/lib/audio/sfx";

const SZ = 13;
type Stone = "B" | "W" | null;

function checkFive(board: Stone[][], r: number, c: number, s: "B" | "W"): boolean {
  const dirs = [[0, 1], [1, 0], [1, 1], [1, -1]];
  for (const [dr, dc] of dirs) {
    let cnt = 1;
    for (const sign of [-1, 1]) {
      let nr = r + dr * sign;
      let nc = c + dc * sign;
      while (nr >= 0 && nr < SZ && nc >= 0 && nc < SZ && board[nr][nc] === s) {
        cnt++;
        nr += dr * sign;
        nc += dc * sign;
      }
    }
    if (cnt >= 5) return true;
  }
  return false;
}

function lineScore(board: Stone[][], r: number, c: number, s: "B" | "W"): number {
  const dirs = [[0, 1], [1, 0], [1, 1], [1, -1]];
  let score = 0;
  for (const [dr, dc] of dirs) {
    let cnt = 1;
    let open = 0;
    for (const sign of [-1, 1]) {
      let nr = r + dr * sign;
      let nc = c + dc * sign;
      while (nr >= 0 && nr < SZ && nc >= 0 && nc < SZ && board[nr][nc] === s) {
        cnt++;
        nr += dr * sign;
        nc += dc * sign;
      }
      if (nr >= 0 && nr < SZ && nc >= 0 && nc < SZ && board[nr][nc] === null) open++;
    }
    if (cnt >= 5) score += 100000;
    else if (cnt === 4 && open === 2) score += 10000;
    else if (cnt === 4 && open === 1) score += 2500;
    else if (cnt === 3 && open === 2) score += 900;
    else if (cnt === 2 && open === 2) score += 120;
    else score += cnt * 10;
  }
  return score;
}

export function GomokuGame() {
  const [vsAi, setVsAi] = useState(true);
  const [board, setBoard] = useState<Stone[][]>(() => Array.from({ length: SZ }, () => Array(SZ).fill(null)));
  const [turn, setTurn] = useState<"B" | "W">("B");
  const [winner, setWinner] = useState<"B" | "W" | null>(null);
  const [last, setLast] = useState<[number, number] | null>(null);

  function reset(ai = vsAi) {
    setVsAi(ai);
    setBoard(Array.from({ length: SZ }, () => Array(SZ).fill(null)));
    setTurn("B");
    setWinner(null);
    setLast(null);
  }

  function place(r: number, c: number) {
    if (winner || board[r][c] !== null) return;
    const next = board.map((row) => [...row]);
    next[r][c] = turn;
    setBoard(next);
    setLast([r, c]);
    if (checkFive(next, r, c, turn)) {
      setWinner(turn);
      sfx.win();
    } else {
      sfx.place();
      setTurn(turn === "B" ? "W" : "B");
    }
  }

  useEffect(() => {
    if (!vsAi || turn !== "W" || winner) return;
    const timer = window.setTimeout(() => {
      let bestScore = -1;
      let best: [number, number] = [6, 6];
      for (let r = 0; r < SZ; r++) {
        for (let c = 0; c < SZ; c++) {
          if (board[r][c] !== null) continue;
          const off = lineScore(board, r, c, "W");
          const def = lineScore(board, r, c, "B") * 0.92;
          const center = Math.max(0, 8 - (Math.abs(r - 6) + Math.abs(c - 6)));
          const total = off + def + center;
          if (total > bestScore) { bestScore = total; best = [r, c]; }
        }
      }
      place(best[0], best[1]);
    }, 260);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turn, vsAi, winner, board]);

  return (
    <div className="w-full max-w-[520px] mx-auto flex flex-col gap-4 items-center">
      <div className="w-full flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1.5">
          <button type="button" onClick={() => reset(true)} className={cx("h-7 px-3 rounded-full type-caption border cursor-pointer", vsAi ? "bg-[#141413] text-[#faf9f5] border-[#141413]" : "bg-[var(--bg-card)] border-[var(--line)]")}>vs AI</button>
          <button type="button" onClick={() => reset(false)} className={cx("h-7 px-3 rounded-full type-caption border cursor-pointer", !vsAi ? "bg-[#141413] text-[#faf9f5] border-[#141413]" : "bg-[var(--bg-card)] border-[var(--line)]")}>2P Local</button>
        </div>
        <span className="type-mono-xs text-[var(--fg-muted)]">
          {winner ? `${winner === "B" ? "BLACK" : "WHITE"} WINS!` : `${turn === "B" ? "BLACK" : "WHITE"} TO MOVE`}
        </span>
        <Button variant="small" onClick={() => reset()}><RotateCcw className="w-3.5 h-3.5" /></Button>
      </div>

      <div className="w-full aspect-square rounded-[10px] bg-[#e4c99a] border-2 border-[#141413] p-2 grid" style={{ gridTemplateColumns: `repeat(${SZ}, minmax(0, 1fr))` }}>
        {board.map((row, r) =>
          row.map((cell, c) => (
            <button
              key={`${r}-${c}`}
              type="button"
              onClick={() => (!vsAi || turn === "B") && place(r, c)}
              aria-label={`Intersection ${r + 1},${c + 1}`}
              className="relative flex items-center justify-center cursor-pointer"
            >
              <span className="absolute inset-x-0 top-1/2 h-[1px] bg-[#141413]/35 pointer-events-none" />
              <span className="absolute inset-y-0 left-1/2 w-[1px] bg-[#141413]/35 pointer-events-none" />
              {cell && (
                <span
                  className={cx(
                    "relative z-10 w-[82%] h-[82%] rounded-full border border-[#141413] animate-disc-pop",
                    cell === "B" ? "bg-[#141413]" : "bg-[#faf9f5]",
                    last?.[0] === r && last?.[1] === c && "ring-2 ring-[#b84339]"
                  )}
                />
              )}
            </button>
          ))
        )}
      </div>
    </div>
  );
}
