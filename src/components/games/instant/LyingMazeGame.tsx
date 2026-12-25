"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ArrowUp, ArrowDown, ArrowLeft, ArrowRight, RotateCcw } from "lucide-react";
import { Button, cx } from "@/components/design-system";
import { sfx } from "@/lib/audio/sfx";
import { saveLocalMatch } from "@/lib/local-archive";

const COLS = 11;
const ROWS = 9;

interface LyingStage {
  grid: number[][]; // 0 open, 1 wall, 2 trap floor, 3 fake arrow
  start: [number, number];
  goal: [number, number];
  altGoal: [number, number];
  hint: string;
}

function makeSeededMaze(stageNum: number): LyingStage {
  const g = Array.from({ length: ROWS }, () => Array(COLS).fill(1));
  // Deterministic carved layout per stage + random endless past stage 4
  const rng = () => Math.random();
  const carve = (r: number, c: number) => {
    g[r][c] = 0;
    const dirs = [
      [0, 2],
      [0, -2],
      [2, 0],
      [-2, 0],
    ].sort(() => rng() - 0.5);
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
  // Open 3 extra corridors for deceitful loops
  for (let i = 0; i < 4; i++) {
    const rr = 1 + Math.floor(rng() * (ROWS - 2));
    const cc = 2 + Math.floor(rng() * (COLS - 4));
    g[rr][cc] = 0;
  }

  // Place 3 hidden floor traps on open non-start/non-goal tiles
  let placed = 0;
  for (let tries = 0; tries < 40 && placed < Math.min(5, stageNum + 1); tries++) {
    const rr = 1 + Math.floor(rng() * (ROWS - 2));
    const cc = 1 + Math.floor(rng() * (COLS - 2));
    if (g[rr][cc] === 0 && !(rr === 1 && cc === 1) && !(rr === ROWS - 2 && cc === COLS - 2)) {
      g[rr][cc] = 2;
      placed += 1;
    }
  }

  const goals: Array<[number, number]> = [
    [ROWS - 2, COLS - 2],
    [1, COLS - 2],
    [ROWS - 2, 1],
  ];
  goals.forEach(([gr, gc]) => {
    g[gr][gc] = 0;
  });

  const hints = [
    "Trap tiles glow faintly right before you step — look closely!",
    "Halfway there, the Exit gets shy and hops corners!",
    "Controls might reverse on random turns — watch the HUD!",
    "Darkness flickers every 4 moves. Remember the walls!",
  ];

  return {
    grid: g,
    start: [1, 1],
    goal: goals[0],
    altGoal: goals[1 + (stageNum % 2)],
    hint: hints[(stageNum - 1) % hints.length],
  };
}

export function LyingMazeGame() {
  const [stageNum, setStageNum] = useState(1);
  const [stage, setStage] = useState<LyingStage>(() => makeSeededMaze(1));
  const [pos, setPos] = useState<[number, number]>([1, 1]);
  const [goalMoved, setGoalMoved] = useState(false);
  const [reversed, setReversed] = useState(false);
  const [blackout, setBlackout] = useState(false);
  const [deaths, setDeaths] = useState(0);
  const [moves, setMoves] = useState(0);
  const [msg, setMsg] = useState(stage.hint);
  const [startedAt, setStartedAt] = useState(Date.now());

  const activeGoal = goalMoved ? stage.altGoal : stage.goal;

  const loadNext = useCallback((num: number) => {
    const next = makeSeededMaze(num);
    setStageNum(num);
    setStage(next);
    setPos(next.start);
    setGoalMoved(false);
    setReversed(false);
    setBlackout(false);
    setMoves(0);
    setMsg(next.hint);
  }, []);

  const move = useCallback(
    (dr: number, dc: number) => {
      const mdr = reversed ? -dr : dr;
      const mdc = reversed ? -dc : dc;
      const nr = pos[0] + mdr;
      const nc = pos[1] + mdc;
      if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS || stage.grid[nr][nc] === 1) {
        sfx.invalid();
        return;
      }

      const nextMoves = moves + 1;
      setMoves(nextMoves);

      // Floor spike trap resets position!
      if (stage.grid[nr][nc] === 2) {
        sfx.hit();
        setDeaths((d) => d + 1);
        setPos(stage.start);
        setReversed(false);
        setMsg("TROLL TILE! Dropped back to start!");
        return;
      }

      setPos([nr, nc]);
      sfx.move();

      // Flicker blackout briefly on stage 2+
      if (stageNum >= 2 && nextMoves % 7 === 0) {
        setBlackout(true);
        window.setTimeout(() => setBlackout(false), 650);
      }

      // Shy exit jumps the first time you get adjacent on stage 2+
      if (stageNum >= 2 && !goalMoved && Math.abs(nr - activeGoal[0]) + Math.abs(nc - activeGoal[1]) <= 1) {
        setGoalMoved(true);
        sfx.flip();
        setMsg("EXIT TELEPORTED! Chase it down!");
        return;
      }

      // Reversed curse toggles temporarily on move 9!
      if (stageNum >= 3 && nextMoves % 9 === 0) {
        setReversed((r) => !r);
        sfx.check();
      }

      if (nr === activeGoal[0] && nc === activeGoal[1]) {
        sfx.win();
        saveLocalMatch({
          gameId: "lying-maze",
          mode: "local",
          opponentLabel: `Maze ${stageNum}`,
          result: "win",
          durationMs: Date.now() - startedAt,
          movesCount: nextMoves,
          endedAt: Date.now(),
        });
        loadNext(stageNum + 1);
      }
    },
    [reversed, pos, stage, moves, stageNum, goalMoved, activeGoal, startedAt, loadNext]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)) e.preventDefault();
      if (e.key === "ArrowUp" || e.key === "w") move(-1, 0);
      if (e.key === "ArrowDown" || e.key === "s") move(1, 0);
      if (e.key === "ArrowLeft" || e.key === "a") move(0, -1);
      if (e.key === "ArrowRight" || e.key === "d") move(0, 1);
    };
    window.addEventListener("keydown", onKey, { passive: false });
    return () => window.removeEventListener("keydown", onKey);
  }, [move]);

  return (
    <div className="w-full max-w-[540px] mx-auto flex flex-col gap-4 board-lock touch-game">
      <div className="h-9 rounded-[10px] bg-[var(--bg-card)] border border-[var(--line)] px-3.5 flex items-center justify-between gap-2">
        <span className={cx("type-caption truncate", reversed && "text-[#b94a3e] font-semibold")}>
          {reversed ? "CURSED: ARROWS INVERTED! · " : ""}
          {msg}
        </span>
        <div className="flex items-center gap-2 shrink-0">
          <span className="type-mono-xs text-[var(--fg-muted)]">M{stageNum} · {deaths} 💀</span>
          <Button variant="small" onClick={() => loadNext(stageNum)}>
            <RotateCcw className="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>

      <div
        className="w-full aspect-[11/9] rounded-[12px] bg-[#141413] border-2 border-[#141413] p-1.5 grid gap-0.5 select-none"
        style={{ gridTemplateColumns: `repeat(${COLS}, minmax(0, 1fr))` }}
      >
        {stage.grid.map((row, r) =>
          row.map((cell, c) => {
            const isPlayer = r === pos[0] && c === pos[1];
            const isGoal = r === activeGoal[0] && c === activeGoal[1];
            const dist = Math.abs(r - pos[0]) + Math.abs(c - pos[1]);
            const hiddenByDark = blackout && dist > 2;

            return (
              <div
                key={`${r}-${c}`}
                className={cx(
                  "rounded-[3px] flex items-center justify-center transition-colors",
                  hiddenByDark
                    ? "bg-[#0a0a09]"
                    : cell === 1
                      ? "bg-[#30302e]"
                      : isGoal
                        ? "bg-[#4d7c58]"
                        : cell === 2 && dist <= 1
                          ? "bg-[#e8cfc9]"
                          : "bg-[#ebe7dc]"
                )}
              >
                {isPlayer && (
                  <span className="w-[72%] h-[72%] rounded-full bg-[#b94a3e] border border-[#141413]" />
                )}
                {!hiddenByDark && !isPlayer && isGoal && (
                  <span className="type-mono-xs font-bold text-[#faf9f5]">★</span>
                )}
              </div>
            );
          })
        )}
      </div>

      <div className="grid grid-cols-3 gap-2 w-fit mx-auto select-none">
        <div />
        <button type="button" onClick={() => move(-1, 0)} aria-label="Up" className="w-14 h-12 rounded-[10px] bg-[var(--bg-card)] border border-[var(--line-strong)] flex items-center justify-center cursor-pointer active:scale-95"><ArrowUp className="w-4 h-4" /></button>
        <div />
        <button type="button" onClick={() => move(0, -1)} aria-label="Left" className="w-14 h-12 rounded-[10px] bg-[var(--bg-card)] border border-[var(--line-strong)] flex items-center justify-center cursor-pointer active:scale-95"><ArrowLeft className="w-4 h-4" /></button>
        <button type="button" onClick={() => move(1, 0)} aria-label="Down" className="w-14 h-12 rounded-[10px] bg-[var(--bg-card)] border border-[var(--line-strong)] flex items-center justify-center cursor-pointer active:scale-95"><ArrowDown className="w-4 h-4" /></button>
        <button type="button" onClick={() => move(0, 1)} aria-label="Right" className="w-14 h-12 rounded-[10px] bg-[var(--bg-card)] border border-[var(--line-strong)] flex items-center justify-center cursor-pointer active:scale-95"><ArrowRight className="w-4 h-4" /></button>
      </div>
    </div>
  );
}
