"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { RotateCcw, ArrowUp, ArrowDown, ArrowLeft, ArrowRight } from "lucide-react";
import { Button } from "@/components/design-system";
import { sfx } from "@/lib/audio/sfx";

type Grid4 = number[][];
type Dir = "left" | "right" | "up" | "down";

function empty4(): Grid4 {
  return Array.from({ length: 4 }, () => [0, 0, 0, 0]);
}

function addRandom(grid: Grid4): Grid4 {
  const next = grid.map((r) => [...r]);
  const empty: Array<[number, number]> = [];
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) if (next[r][c] === 0) empty.push([r, c]);
  if (empty.length === 0) return next;
  const [r, c] = empty[Math.floor(Math.random() * empty.length)];
  next[r][c] = Math.random() < 0.9 ? 2 : 4;
  return next;
}

function slideLine(line: number[]): { out: number[]; gained: number; moved: boolean } {
  const nonZero = line.filter((v) => v !== 0);
  const out: number[] = [];
  let gained = 0;
  let i = 0;
  while (i < nonZero.length) {
    if (i + 1 < nonZero.length && nonZero[i] === nonZero[i + 1]) {
      const merged = nonZero[i] * 2;
      out.push(merged);
      gained += merged;
      i += 2;
    } else {
      out.push(nonZero[i]);
      i += 1;
    }
  }
  while (out.length < 4) out.push(0);
  const moved = out.some((v, idx) => v !== line[idx]);
  return { out, gained, moved };
}

function moveGrid(grid: Grid4, dir: Dir): { grid: Grid4; gained: number; moved: boolean } {
  const next = empty4();
  let totalGain = 0;
  let anyMoved = false;

  for (let i = 0; i < 4; i++) {
    let line: number[];
    if (dir === "left") line = [...grid[i]];
    else if (dir === "right") line = [...grid[i]].reverse();
    else if (dir === "up") line = [grid[0][i], grid[1][i], grid[2][i], grid[3][i]];
    else line = [grid[3][i], grid[2][i], grid[1][i], grid[0][i]];

    const res = slideLine(line);
    totalGain += res.gained;
    if (res.moved) anyMoved = true;

    const finalLine = dir === "right" || dir === "down" ? [...res.out].reverse() : res.out;
    for (let j = 0; j < 4; j++) {
      if (dir === "left" || dir === "right") next[i][j] = finalLine[j];
      else next[j][i] = finalLine[j];
    }
  }
  return { grid: next, gained: totalGain, moved: anyMoved };
}

function hasMove(grid: Grid4): boolean {
  for (const d of ["left", "right", "up", "down"] as Dir[]) {
    if (moveGrid(grid, d).moved) return true;
  }
  return false;
}

const TILE_STYLE: Record<number, { bg: string; fg: string }> = {
  0: { bg: "#dedcd1", fg: "transparent" },
  2: { bg: "#f5f4ed", fg: "#141413" },
  4: { bg: "#e8e6dc", fg: "#141413" },
  8: { bg: "#e4c99a", fg: "#141413" },
  16: { bg: "#d4a63a", fg: "#141413" },
  32: { bg: "#c98b44", fg: "#faf9f5" },
  64: { bg: "#c85a3a", fg: "#faf9f5" },
  128: { bg: "#b94a3e", fg: "#faf9f5" },
  256: { bg: "#8f3d2e", fg: "#faf9f5" },
  512: { bg: "#355e8a", fg: "#faf9f5" },
  1024: { bg: "#2e5e44", fg: "#faf9f5" },
  2048: { bg: "#141413", fg: "#e6c77a" },
};

export function Game2048() {
  const [grid, setGrid] = useState<Grid4>(() => addRandom(addRandom(empty4())));
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(0);
  const [over, setOver] = useState(false);
  const touchRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const saved = Number(window.localStorage.getItem("parlor-2048-best") || "0");
    if (saved) setBest(saved);
  }, []);

  const step = useCallback(
    (dir: Dir) => {
      if (over) return;
      const res = moveGrid(grid, dir);
      if (!res.moved) return;
      const spawned = addRandom(res.grid);
      const nextScore = score + res.gained;
      setGrid(spawned);
      setScore(nextScore);
      if (nextScore > best) {
        setBest(nextScore);
        window.localStorage.setItem("parlor-2048-best", String(nextScore));
      }
      if (res.gained > 0) sfx.flip();
      else sfx.move();
      if (!hasMove(spawned)) {
        setOver(true);
        sfx.lose();
      }
    },
    [grid, over, score, best]
  );

  function reset() {
    setGrid(addRandom(addRandom(empty4())));
    setScore(0);
    setOver(false);
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft" || e.key === "a") { e.preventDefault(); step("left"); }
      if (e.key === "ArrowRight" || e.key === "d") { e.preventDefault(); step("right"); }
      if (e.key === "ArrowUp" || e.key === "w") { e.preventDefault(); step("up"); }
      if (e.key === "ArrowDown" || e.key === "s") { e.preventDefault(); step("down"); }
    };
    window.addEventListener("keydown", onKey, { passive: false });
    return () => window.removeEventListener("keydown", onKey);
  }, [step]);

  return (
    <div className="w-full max-w-[400px] mx-auto flex flex-col gap-4 items-center">
      <div className="w-full flex items-center justify-between gap-2">
        <div className="flex gap-2">
          <div className="rounded-[10px] bg-[var(--bg-card)] border border-[var(--line)] px-3.5 py-1.5 text-center">
            <div className="type-mono-xs text-[var(--fg-subtle)]">SCORE</div>
            <div className="type-title-sm">{score}</div>
          </div>
          <div className="rounded-[10px] bg-[var(--bg-card)] border border-[var(--line)] px-3.5 py-1.5 text-center">
            <div className="type-mono-xs text-[var(--fg-subtle)]">BEST</div>
            <div className="type-title-sm">{best}</div>
          </div>
        </div>
        <Button variant="small" onClick={reset}><RotateCcw className="w-3.5 h-3.5" /> Reset</Button>
      </div>

      <div
        className="w-full aspect-square rounded-[14px] bg-[#c2c0b6] border-2 border-[#141413] p-3 grid grid-cols-4 gap-2.5 touch-none select-none relative"
        onTouchStart={(e) => {
          const t = e.touches[0];
          touchRef.current = { x: t.clientX, y: t.clientY };
        }}
        onTouchEnd={(e) => {
          if (!touchRef.current) return;
          const t = e.changedTouches[0];
          const dx = t.clientX - touchRef.current.x;
          const dy = t.clientY - touchRef.current.y;
          touchRef.current = null;
          if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
          if (Math.abs(dx) > Math.abs(dy)) step(dx > 0 ? "right" : "left");
          else step(dy > 0 ? "down" : "up");
        }}
      >
        {grid.flat().map((v, i) => {
          const st = TILE_STYLE[v] || { bg: "#141413", fg: "#faf9f5" };
          return (
            <div
              key={`${i}-${v}`}
              className="rounded-[10px] flex items-center justify-center font-bold transition-all duration-150 animate-disc-pop"
              style={{
                backgroundColor: st.bg,
                color: st.fg,
                fontSize: v >= 1024 ? "1.35rem" : v >= 128 ? "1.6rem" : "1.85rem",
              }}
            >
              {v || ""}
            </div>
          );
        })}

        {over && (
          <div className="absolute inset-0 bg-[#141413]/85 text-[#faf9f5] rounded-[12px] flex flex-col items-center justify-center gap-3">
            <h3 className="type-heading-lg">No moves left</h3>
            <p className="type-mono-xs text-[#b0aea5]">SCORE {score}</p>
            <Button variant="light" onClick={reset}>Play again</Button>
          </div>
        )}
      </div>

      {/* On-screen mobile arrows */}
      <div className="grid grid-cols-3 gap-2">
        <div />
        <button type="button" onClick={() => step("up")} aria-label="Up" className="w-12 h-11 rounded-[10px] bg-[var(--bg-card)] border border-[var(--line)] flex items-center justify-center cursor-pointer active:scale-95"><ArrowUp className="w-4 h-4" /></button>
        <div />
        <button type="button" onClick={() => step("left")} aria-label="Left" className="w-12 h-11 rounded-[10px] bg-[var(--bg-card)] border border-[var(--line)] flex items-center justify-center cursor-pointer active:scale-95"><ArrowLeft className="w-4 h-4" /></button>
        <button type="button" onClick={() => step("down")} aria-label="Down" className="w-12 h-11 rounded-[10px] bg-[var(--bg-card)] border border-[var(--line)] flex items-center justify-center cursor-pointer active:scale-95"><ArrowDown className="w-4 h-4" /></button>
        <button type="button" onClick={() => step("right")} aria-label="Right" className="w-12 h-11 rounded-[10px] bg-[var(--bg-card)] border border-[var(--line)] flex items-center justify-center cursor-pointer active:scale-95"><ArrowRight className="w-4 h-4" /></button>
      </div>
    </div>
  );
}
