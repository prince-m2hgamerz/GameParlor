"use client";

import React, { useEffect, useState } from "react";
import { RotateCcw, Eraser, Lightbulb } from "lucide-react";
import { Button, cx } from "@/components/design-system";
import { sfx } from "@/lib/audio/sfx";
import { saveLocalMatch } from "@/lib/local-archive";

// Valid solved 9×9 base grid, shuffled via symmetry-preserving transforms for infinite valid puzzles
const BASE_SOLUTION = [
  [5, 3, 4, 6, 7, 8, 9, 1, 2],
  [6, 7, 2, 1, 9, 5, 3, 4, 8],
  [1, 9, 8, 3, 4, 2, 5, 6, 7],
  [8, 5, 9, 7, 6, 1, 4, 2, 3],
  [4, 2, 6, 8, 5, 3, 7, 9, 1],
  [7, 1, 3, 9, 2, 4, 8, 5, 6],
  [9, 6, 1, 5, 3, 7, 2, 8, 4],
  [2, 8, 7, 4, 1, 9, 6, 3, 5],
  [3, 4, 5, 2, 8, 6, 1, 7, 9],
];

function shuffleArr<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function generateSudoku(difficulty: "easy" | "medium" | "hard") {
  const digitMap = shuffleArr([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  const bandOrder = shuffleArr([0, 1, 2]);
  const rowOrder = bandOrder.flatMap((b) => shuffleArr([0, 1, 2]).map((r) => b * 3 + r));
  const stackOrder = shuffleArr([0, 1, 2]);
  const colOrder = stackOrder.flatMap((s) => shuffleArr([0, 1, 2]).map((c) => s * 3 + c));

  const solution = rowOrder.map((r) => colOrder.map((c) => digitMap[BASE_SOLUTION[r][c] - 1]));
  const blanks = difficulty === "easy" ? 32 : difficulty === "medium" ? 44 : 52;
  const puzzle = solution.map((r) => [...r]);
  const given = Array.from({ length: 9 }, () => Array(9).fill(true));
  const indices = shuffleArr(Array.from({ length: 81 }, (_, i) => i)).slice(0, blanks);
  for (const idx of indices) {
    const r = Math.floor(idx / 9);
    const c = idx % 9;
    puzzle[r][c] = 0;
    given[r][c] = false;
  }
  return { solution, puzzle, given };
}

export function SudokuGame() {
  const [diff, setDiff] = useState<"easy" | "medium" | "hard">("easy");
  const [data, setData] = useState(() => generateSudoku("easy"));
  const [board, setBoard] = useState<number[][]>(() => data.puzzle.map((r) => [...r]));
  const [selected, setSelected] = useState<[number, number] | null>(null);
  const [mistakes, setMistakes] = useState(0);
  const [won, setWon] = useState(false);
  const [startedAt, setStartedAt] = useState(Date.now());

  function newGame(nextDiff: "easy" | "medium" | "hard" = diff) {
    const g = generateSudoku(nextDiff);
    setDiff(nextDiff);
    setData(g);
    setBoard(g.puzzle.map((r) => [...r]));
    setSelected(null);
    setMistakes(0);
    setWon(false);
    setStartedAt(Date.now());
  }

  function applyDigit(num: number) {
    if (!selected || won) return;
    const [r, c] = selected;
    if (data.given[r][c]) return;
    const next = board.map((row) => [...row]);
    next[r][c] = num;
    if (num !== 0 && num !== data.solution[r][c]) {
      setMistakes((m) => m + 1);
      sfx.invalid();
    } else if (num !== 0) {
      sfx.place();
    }
    setBoard(next);
    const solved = next.every((row, ri) => row.every((v, ci) => v === data.solution[ri][ci]));
    if (solved) {
      setWon(true);
      sfx.win();
      saveLocalMatch({ gameId: "sudoku", mode: "local", opponentLabel: diff, result: "win", durationMs: Date.now() - startedAt, movesCount: 81, endedAt: Date.now() });
    }
  }

  function giveHint() {
    if (won) return;
    const empty: Array<[number, number]> = [];
    for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) if (board[r][c] !== data.solution[r][c]) empty.push([r, c]);
    if (empty.length === 0) return;
    const [r, c] = selected && board[selected[0]][selected[1]] !== data.solution[selected[0]][selected[1]]
      ? selected
      : empty[Math.floor(Math.random() * empty.length)];
    const next = board.map((row) => [...row]);
    next[r][c] = data.solution[r][c];
    setSelected([r, c]);
    setBoard(next);
    sfx.flip();
    if (next.every((row, ri) => row.every((v, ci) => v === data.solution[ri][ci]))) {
      setWon(true);
      sfx.win();
    }
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!selected) return;
      if (e.key >= "1" && e.key <= "9") applyDigit(Number(e.key));
      if (e.key === "Backspace" || e.key === "Delete" || e.key === "0") applyDigit(0);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <div className="w-full max-w-[460px] mx-auto flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1.5">
          {(["easy", "medium", "hard"] as const).map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => newGame(d)}
              className={cx(
                "h-7 px-3 rounded-full type-caption capitalize cursor-pointer border",
                diff === d ? "bg-[#141413] text-[#faf9f5] border-[#141413]" : "bg-[var(--bg-card)] border-[var(--line)]"
              )}
            >
              {d}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <span className="type-mono-xs text-[var(--fg-muted)]">ERR: {mistakes}</span>
          <Button variant="small" onClick={() => newGame()}><RotateCcw className="w-3.5 h-3.5" /></Button>
        </div>
      </div>

      {/* 9x9 Grid */}
      <div className="w-full aspect-square grid grid-cols-9 border-2 border-[#141413] bg-[#faf9f5] rounded-[6px] overflow-hidden select-none">
        {board.map((row, r) =>
          row.map((val, c) => {
            const isSel = selected?.[0] === r && selected?.[1] === c;
            const sameLine = selected && (selected[0] === r || selected[1] === c);
            const isGiven = data.given[r][c];
            const isWrong = val !== 0 && !isGiven && val !== data.solution[r][c];
            return (
              <button
                key={`${r}-${c}`}
                type="button"
                onClick={() => setSelected([r, c])}
                className={cx(
                  "flex items-center justify-center font-serif text-base sm:text-lg border-r border-b border-[#dedcd1] cursor-pointer transition-colors",
                  c % 3 === 2 && c !== 8 && "border-r-2 border-r-[#141413]",
                  r % 3 === 2 && r !== 8 && "border-b-2 border-b-[#141413]",
                  isSel ? "bg-[#e6c77a]" : sameLine ? "bg-[#f5f4ed]" : "bg-[#faf9f5]",
                  isGiven ? "font-bold text-[#141413]" : isWrong ? "text-[#b94a3e]" : "text-[#355e8a]"
                )}
              >
                {val !== 0 ? val : ""}
              </button>
            );
          })
        )}
      </div>

      {/* Digit Keypad */}
      <div className="grid grid-cols-5 gap-2">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => applyDigit(n)}
            className="h-11 rounded-[10px] bg-[var(--bg-card)] border border-[var(--line)] hover:bg-[var(--bg-strong)] type-title-sm cursor-pointer active:scale-95"
          >
            {n}
          </button>
        ))}
        <button
          type="button"
          onClick={() => applyDigit(0)}
          aria-label="Erase"
          className="h-11 rounded-[10px] bg-[var(--bg-strong)] border border-[var(--line)] flex items-center justify-center cursor-pointer"
        >
          <Eraser className="w-4 h-4" />
        </button>
      </div>

      <div className="flex justify-between gap-2">
        <Button variant="secondary" onClick={giveHint}><Lightbulb className="w-4 h-4" /> Hint</Button>
        {won && <span className="type-title-sm text-[#4d7c58] self-center">Solved!</span>}
        <Button variant="primary" onClick={() => newGame()}>New puzzle</Button>
      </div>
    </div>
  );
}
