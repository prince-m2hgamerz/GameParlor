"use client";

import React, { useState } from "react";
import { Flag, RotateCcw, Bomb } from "lucide-react";
import { Button, cx } from "@/components/design-system";
import { sfx } from "@/lib/audio/sfx";
import { saveLocalMatch } from "@/lib/local-archive";

interface Cell {
  mine: boolean;
  open: boolean;
  flag: boolean;
  adj: number;
}

const PRESETS = {
  easy: { label: "Easy 8×8", size: 8, mines: 10 },
  medium: { label: "Med 10×10", size: 10, mines: 18 },
  hard: { label: "Hard 12×12", size: 12, mines: 26 },
} as const;

type PresetKey = keyof typeof PRESETS;

function emptyGrid(size: number): Cell[][] {
  return Array.from({ length: size }, () =>
    Array.from({ length: size }, () => ({ mine: false, open: false, flag: false, adj: 0 }))
  );
}

function populateMines(grid: Cell[][], mines: number, safeR: number, safeC: number): Cell[][] {
  const size = grid.length;
  const next = grid.map((row) => row.map((c) => ({ ...c })));
  let placed = 0;
  while (placed < mines) {
    const r = Math.floor(Math.random() * size);
    const c = Math.floor(Math.random() * size);
    if (next[r][c].mine || (Math.abs(r - safeR) <= 1 && Math.abs(c - safeC) <= 1)) continue;
    next[r][c].mine = true;
    placed++;
  }
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (next[r][c].mine) continue;
      let count = 0;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr >= 0 && nr < size && nc >= 0 && nc < size && next[nr][nc].mine) count++;
        }
      }
      next[r][c].adj = count;
    }
  }
  return next;
}

const NUM_COLORS: Record<number, string> = {
  1: "#355e8a",
  2: "#4d7c58",
  3: "#b94a3e",
  4: "#6e5c82",
  5: "#7c4d35",
  6: "#2e5e44",
  7: "#141413",
  8: "#5e5d59",
};

export function MinesweeperGame() {
  const [preset, setPreset] = useState<PresetKey>("easy");
  const [grid, setGrid] = useState<Cell[][]>(() => emptyGrid(PRESETS.easy.size));
  const [seeded, setSeeded] = useState(false);
  const [flagMode, setFlagMode] = useState(false);
  const [status, setStatus] = useState<"playing" | "won" | "lost">("playing");
  const [startedAt, setStartedAt] = useState(Date.now());

  const cfg = PRESETS[preset];
  const flagsUsed = grid.flat().filter((c) => c.flag).length;

  function reset(nextPreset: PresetKey = preset) {
    setPreset(nextPreset);
    setGrid(emptyGrid(PRESETS[nextPreset].size));
    setSeeded(false);
    setStatus("playing");
    setStartedAt(Date.now());
  }

  function reveal(r: number, c: number) {
    if (status !== "playing") return;
    let cur = grid.map((row) => row.map((cell) => ({ ...cell })));
    if (flagMode) {
      if (cur[r][c].open) return;
      cur[r][c].flag = !cur[r][c].flag;
      sfx.flip();
      setGrid(cur);
      return;
    }
    if (cur[r][c].flag || cur[r][c].open) return;
    if (!seeded) {
      cur = populateMines(cur, cfg.mines, r, c);
      setSeeded(true);
      setStartedAt(Date.now());
    }
    if (cur[r][c].mine) {
      cur.forEach((row) => row.forEach((cell) => { if (cell.mine) cell.open = true; }));
      setGrid(cur);
      setStatus("lost");
      sfx.hit();
      saveLocalMatch({ gameId: "minesweeper", mode: "local", opponentLabel: cfg.label, result: "loss", durationMs: Date.now() - startedAt, movesCount: flagsUsed, endedAt: Date.now() });
      return;
    }

    const stack: Array<[number, number]> = [[r, c]];
    while (stack.length > 0) {
      const [cr, cc] = stack.pop()!;
      const cell = cur[cr][cc];
      if (cell.open || cell.flag) continue;
      cell.open = true;
      if (cell.adj === 0) {
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            const nr = cr + dr;
            const nc = cc + dc;
            if (nr >= 0 && nr < cfg.size && nc >= 0 && nc < cfg.size && !cur[nr][nc].open) {
              stack.push([nr, nc]);
            }
          }
        }
      }
    }
    sfx.place();
    const safeLeft = cur.flat().filter((cell) => !cell.mine && !cell.open).length;
    setGrid(cur);
    if (safeLeft === 0) {
      setStatus("won");
      sfx.win();
      saveLocalMatch({ gameId: "minesweeper", mode: "local", opponentLabel: cfg.label, result: "win", durationMs: Date.now() - startedAt, movesCount: cfg.mines, endedAt: Date.now() });
    }
  }

  function toggleFlagRightClick(e: React.MouseEvent, r: number, c: number) {
    e.preventDefault();
    if (status !== "playing" || grid[r][c].open) return;
    const next = grid.map((row) => row.map((cell) => ({ ...cell })));
    next[r][c].flag = !next[r][c].flag;
    sfx.flip();
    setGrid(next);
  }

  return (
    <div className="w-full max-w-[540px] mx-auto flex flex-col gap-4 items-center">
      <div className="w-full flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1.5">
          {(Object.keys(PRESETS) as PresetKey[]).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => reset(k)}
              className={cx(
                "h-7 px-3 rounded-full type-caption cursor-pointer border",
                preset === k ? "bg-[#141413] text-[#faf9f5] border-[#141413]" : "bg-[var(--bg-card)] border-[var(--line)]"
              )}
            >
              {PRESETS[k].label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <Button variant={flagMode ? "primary" : "small"} onClick={() => setFlagMode((v) => !v)}>
            <Flag className="w-3.5 h-3.5" /> {flagMode ? "Flag ON" : "Flag"}
          </Button>
          <Button variant="small" onClick={() => reset()}>
            <RotateCcw className="w-3.5 h-3.5" /> New
          </Button>
        </div>
      </div>

      <div className="w-full flex items-center justify-between type-mono-xs text-[var(--fg-muted)] px-1">
        <span>MINES LEFT: {Math.max(0, cfg.mines - flagsUsed)}</span>
        <span>{status === "won" ? "CLEARED!" : status === "lost" ? "BOOM — TRY AGAIN" : "PLAYING"}</span>
      </div>

      <div
        className="w-full aspect-square rounded-[12px] bg-[var(--bg-strong)] border-2 border-[#141413] p-2 grid gap-1 select-none"
        style={{ gridTemplateColumns: `repeat(${cfg.size}, minmax(0, 1fr))` }}
      >
        {grid.map((row, r) =>
          row.map((cell, c) => (
            <button
              key={`${r}-${c}`}
              type="button"
              onClick={() => reveal(r, c)}
              onContextMenu={(e) => toggleFlagRightClick(e, r, c)}
              aria-label={`Cell ${r + 1},${c + 1}`}
              className={cx(
                "aspect-square rounded-[4px] flex items-center justify-center font-mono font-bold text-xs sm:text-sm transition-colors cursor-pointer",
                cell.open
                  ? cell.mine
                    ? "bg-[#b94a3e] text-[#faf9f5]"
                    : "bg-[var(--bg-canvas)] border border-[var(--line)]"
                  : "bg-[#c2c0b6] hover:bg-[#b0aea5] border border-[#87867f]"
              )}
              style={{ color: cell.open && !cell.mine ? NUM_COLORS[cell.adj] : undefined }}
            >
              {cell.open
                ? cell.mine
                  ? <Bomb className="w-3.5 h-3.5" />
                  : cell.adj > 0
                    ? cell.adj
                    : ""
                : cell.flag
                  ? <Flag className="w-3.5 h-3.5 text-[#b94a3e] fill-[#b94a3e]" />
                  : ""}
            </button>
          ))
        )}
      </div>

      {status !== "playing" && (
        <Button variant="primary" onClick={() => reset()}>
          Play again
        </Button>
      )}
    </div>
  );
}
