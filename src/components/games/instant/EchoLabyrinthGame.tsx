"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ArrowUp, ArrowDown, ArrowLeft, ArrowRight, RotateCcw, KeyRound, Eye } from "lucide-react";
import { Button, cx } from "@/components/design-system";
import { sfx } from "@/lib/audio/sfx";
import { saveLocalMatch } from "@/lib/local-archive";

const COLS = 13;
const ROWS = 9;

interface MazeFloor {
  grid: number[][]; // 0 open, 1 wall
  player: [number, number];
  keyPos: [number, number];
  exit: [number, number];
  sentinels: Array<{ r: number; c: number; dr: number; dc: number }>;
  shifters: Array<[number, number]>;
}

function generateFloor(floorNum: number): MazeFloor {
  const g = Array.from({ length: ROWS }, () => Array(COLS).fill(1));
  // Randomized DFS maze on odd coordinates
  const carve = (r: number, c: number) => {
    g[r][c] = 0;
    const dirs = [
      [0, 2],
      [0, -2],
      [2, 0],
      [-2, 0],
    ].sort(() => Math.random() - 0.5);
    for (const [dr, dc] of dirs) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr > 0 && nr < ROWS - 1 && nc > 0 && nc < COLS - 1 && g[nr][nc] === 1) {
        g[r + dr / 2][c + dc / 2] = 0;
        carve(nr, nc);
      }
    }
  };
  carve(1, 1);

  // Add a few extra loop passages so shifting walls never trap permanently
  const shifters: Array<[number, number]> = [];
  for (let i = 0; i < 6; i++) {
    const r = 1 + Math.floor(Math.random() * (ROWS - 2));
    const c = 2 + Math.floor(Math.random() * (COLS - 4));
    if (g[r][c] === 1) {
      g[r][c] = 0;
      if (shifters.length < 3) shifters.push([r, c]);
    }
  }

  const keyPos: [number, number] = [ROWS - 2, 1];
  g[keyPos[0]][keyPos[1]] = 0;
  const exit: [number, number] = [ROWS - 2, COLS - 2];
  g[exit[0]][exit[1]] = 0;

  const sentinels: MazeFloor["sentinels"] = [];
  if (floorNum >= 2) {
    sentinels.push({ r: 3, c: 5, dr: 0, dc: 1 });
  }
  if (floorNum >= 3) {
    sentinels.push({ r: 5, c: 7, dr: 1, dc: 0 });
  }
  for (const s of sentinels) g[s.r][s.c] = 0;

  return { grid: g, player: [1, 1], keyPos, exit, sentinels, shifters };
}

export function EchoLabyrinthGame() {
  const [floor, setFloor] = useState(1);
  const [maze, setMaze] = useState<MazeFloor>(() => generateFloor(1));
  const [hasKey, setHasKey] = useState(false);
  const [pulseOn, setPulseOn] = useState(false);
  const [moves, setMoves] = useState(0);
  const [status, setStatus] = useState<"playing" | "caught">("playing");
  const [startedAt, setStartedAt] = useState(Date.now());

  const loadFloor = useCallback((num: number) => {
    setFloor(num);
    setMaze(generateFloor(num));
    setHasKey(false);
    setPulseOn(false);
    setStatus("playing");
  }, []);

  const stepMove = useCallback(
    (dr: number, dc: number) => {
      if (status !== "playing") return;
      setMaze((prev) => {
        const nr = prev.player[0] + dr;
        const nc = prev.player[1] + dc;
        if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS || prev.grid[nr][nc] === 1) {
          sfx.invalid();
          return prev;
        }
        sfx.move();
        const nextMoves = moves + 1;
        setMoves(nextMoves);

        // Key pickup
        let pickedKey = hasKey;
        if (nr === prev.keyPos[0] && nc === prev.keyPos[1] && !hasKey) {
          pickedKey = true;
          setHasKey(true);
          sfx.check();
        }

        // Advance sentinels gently
        const nextSentinels = prev.sentinels.map((s) => {
          const sr = s.r + s.dr;
          const sc = s.c + s.dc;
          if (sr >= 1 && sr < ROWS - 1 && sc >= 1 && sc < COLS - 1 && prev.grid[sr][sc] === 0) {
            return { ...s, r: sr, c: sc };
          }
          return { ...s, dr: -s.dr, dc: -s.dc };
        });

        // Toggle shifting wall every 5 steps
        const nextGrid = prev.grid.map((r) => [...r]);
        if (nextMoves % 5 === 0) {
          for (const [sr, sc] of prev.shifters) {
            if ((sr !== nr || sc !== nc) && !nextSentinels.some((sn) => sn.r === sr && sn.c === sc)) {
              nextGrid[sr][sc] = nextGrid[sr][sc] === 1 ? 0 : 1;
            }
          }
        }

        if (nextSentinels.some((sn) => sn.r === nr && sn.c === nc)) {
          sfx.hit();
          setStatus("caught");
          return { ...prev, player: [nr, nc], sentinels: nextSentinels, grid: nextGrid };
        }

        if (pickedKey && nr === prev.exit[0] && nc === prev.exit[1]) {
          sfx.win();
          saveLocalMatch({
            gameId: "echo-labyrinth",
            mode: "local",
            opponentLabel: `Floor ${floor}`,
            result: "win",
            durationMs: Date.now() - startedAt,
            movesCount: nextMoves,
            endedAt: Date.now(),
          });
          window.setTimeout(() => loadFloor(floor + 1), 160);
        }

        return { ...prev, player: [nr, nc], sentinels: nextSentinels, grid: nextGrid };
      });
    },
    [status, moves, hasKey, floor, startedAt, loadFloor]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)) e.preventDefault();
      if (e.key === "ArrowUp" || e.key === "w" || e.key === "W") stepMove(-1, 0);
      if (e.key === "ArrowDown" || e.key === "s" || e.key === "S") stepMove(1, 0);
      if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") stepMove(0, -1);
      if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") stepMove(0, 1);
    };
    window.addEventListener("keydown", onKey, { passive: false });
    return () => window.removeEventListener("keydown", onKey);
  }, [stepMove]);

  function triggerPulse() {
    setPulseOn(true);
    sfx.flip();
    window.setTimeout(() => setPulseOn(false), 1200);
  }

  return (
    <div className="w-full max-w-[580px] mx-auto flex flex-col gap-4 board-lock touch-game">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Button variant="small" onClick={triggerPulse}>
            <Eye className="w-3.5 h-3.5" /> Echo Pulse
          </Button>
          <span className="type-mono-xs text-[var(--fg-muted)]">
            FLOOR {floor} · {hasKey ? "KEY FOUND" : "FIND KEY"}
          </span>
        </div>
        <Button variant="small" onClick={() => { setMoves(0); setStartedAt(Date.now()); loadFloor(floor); }}>
          <RotateCcw className="w-3.5 h-3.5" /> Retry
        </Button>
      </div>

      {/* Maze Canvas Grid */}
      <div
        className="relative w-full aspect-[13/9] rounded-[12px] bg-[#141413] border-2 border-[#141413] p-1.5 grid gap-0.5 select-none overflow-hidden"
        style={{ gridTemplateColumns: `repeat(${COLS}, minmax(0, 1fr))` }}
      >
        {maze.grid.map((row, r) =>
          row.map((cell, c) => {
            const dist = Math.hypot(r - maze.player[0], c - maze.player[1]);
            const lit = pulseOn || dist <= 2.9;
            const isPlayer = r === maze.player[0] && c === maze.player[1];
            const isKey = !hasKey && r === maze.keyPos[0] && c === maze.keyPos[1];
            const isExit = r === maze.exit[0] && c === maze.exit[1];
            const isSent = maze.sentinels.some((s) => s.r === r && s.c === c);

            return (
              <div
                key={`${r}-${c}`}
                className={cx(
                  "rounded-[3px] flex items-center justify-center transition-colors duration-200",
                  !lit
                    ? "bg-[#0c0c0b]"
                    : cell === 1
                      ? "bg-[#3d3d3a]"
                      : isExit
                        ? hasKey ? "bg-[#4d7c58]" : "bg-[#6e5c82]/65"
                        : "bg-[#ebe7dc]"
                )}
              >
                {lit && isPlayer && <span className="w-[72%] h-[72%] rounded-full bg-[#c85a3a] border border-[#141413]" />}
                {lit && !isPlayer && isKey && <KeyRound className="w-3.5 h-3.5 text-[#d4a63a]" />}
                {lit && !isPlayer && isSent && <span className="w-[68%] h-[68%] rotate-45 bg-[#b94a3e] border border-[#141413]" />}
                {lit && !isPlayer && isExit && <span className="type-mono-xs font-bold text-[#faf9f5]">EXIT</span>}
              </div>
            );
          })
        )}

        {status === "caught" && (
          <div className="absolute inset-0 bg-[#141413]/85 text-[#faf9f5] flex flex-col items-center justify-center gap-3">
            <h3 className="type-heading-lg">Sentinel Caught You!</h3>
            <Button variant="light" onClick={() => loadFloor(floor)}>Retry Floor {floor}</Button>
          </div>
        )}
      </div>

      {/* Mobile D-Pad */}
      <div className="grid grid-cols-3 gap-2 w-fit mx-auto select-none">
        <div />
        <button type="button" onClick={() => stepMove(-1, 0)} aria-label="Up" className="w-14 h-12 rounded-[10px] bg-[var(--bg-card)] border border-[var(--line-strong)] flex items-center justify-center cursor-pointer active:scale-95"><ArrowUp className="w-4 h-4" /></button>
        <div />
        <button type="button" onClick={() => stepMove(0, -1)} aria-label="Left" className="w-14 h-12 rounded-[10px] bg-[var(--bg-card)] border border-[var(--line-strong)] flex items-center justify-center cursor-pointer active:scale-95"><ArrowLeft className="w-4 h-4" /></button>
        <button type="button" onClick={() => stepMove(1, 0)} aria-label="Down" className="w-14 h-12 rounded-[10px] bg-[var(--bg-card)] border border-[var(--line-strong)] flex items-center justify-center cursor-pointer active:scale-95"><ArrowDown className="w-4 h-4" /></button>
        <button type="button" onClick={() => stepMove(0, 1)} aria-label="Right" className="w-14 h-12 rounded-[10px] bg-[var(--bg-card)] border border-[var(--line-strong)] flex items-center justify-center cursor-pointer active:scale-95"><ArrowRight className="w-4 h-4" /></button>
      </div>
    </div>
  );
}
