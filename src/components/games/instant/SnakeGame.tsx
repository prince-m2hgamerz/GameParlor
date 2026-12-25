"use client";

import React, { useEffect, useRef, useState } from "react";
import { RotateCcw, ArrowUp, ArrowDown, ArrowLeft, ArrowRight } from "lucide-react";
import { Button, cx } from "@/components/design-system";
import { sfx } from "@/lib/audio/sfx";

const GRID = 16;
type Pt = { x: number; y: number };
type Dir = "U" | "D" | "L" | "R";

function spawnFood(snake: Pt[]): Pt {
  const occupied = new Set(snake.map((p) => `${p.x},${p.y}`));
  const open: Pt[] = [];
  for (let x = 0; x < GRID; x++) for (let y = 0; y < GRID; y++) if (!occupied.has(`${x},${y}`)) open.push({ x, y });
  return open[Math.floor(Math.random() * open.length)] || { x: 0, y: 0 };
}

export function SnakeGame() {
  const [speedMs, setSpeedMs] = useState(145);
  const [snake, setSnake] = useState<Pt[]>([{ x: 7, y: 8 }, { x: 6, y: 8 }, { x: 5, y: 8 }]);
  const [food, setFood] = useState<Pt>({ x: 11, y: 8 });
  const [running, setRunning] = useState(false);
  const [over, setOver] = useState(false);
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(0);
  const dirRef = useRef<Dir>("R");
  const nextDirRef = useRef<Dir>("R");
  const touchRef = useRef<Pt | null>(null);

  useEffect(() => {
    setBest(Number(window.localStorage.getItem("parlor-snake-best") || "0"));
  }, []);

  function queueDir(d: Dir) {
    const cur = dirRef.current;
    if ((d === "L" && cur === "R") || (d === "R" && cur === "L") || (d === "U" && cur === "D") || (d === "D" && cur === "U")) return;
    nextDirRef.current = d;
    if (!running && !over) setRunning(true);
  }

  function reset() {
    const init = [{ x: 7, y: 8 }, { x: 6, y: 8 }, { x: 5, y: 8 }];
    setSnake(init);
    setFood(spawnFood(init));
    dirRef.current = "R";
    nextDirRef.current = "R";
    setScore(0);
    setOver(false);
    setRunning(true);
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowUp" || e.key === "w") { e.preventDefault(); queueDir("U"); }
      if (e.key === "ArrowDown" || e.key === "s") { e.preventDefault(); queueDir("D"); }
      if (e.key === "ArrowLeft" || e.key === "a") { e.preventDefault(); queueDir("L"); }
      if (e.key === "ArrowRight" || e.key === "d") { e.preventDefault(); queueDir("R"); }
    };
    window.addEventListener("keydown", onKey, { passive: false });
    return () => window.removeEventListener("keydown", onKey);
  });

  useEffect(() => {
    if (!running || over) return;
    const t = window.setInterval(() => {
      setSnake((prev) => {
        const d = nextDirRef.current;
        dirRef.current = d;
        const head = { ...prev[0] };
        if (d === "U") head.y -= 1;
        if (d === "D") head.y += 1;
        if (d === "L") head.x -= 1;
        if (d === "R") head.x += 1;

        if (head.x < 0 || head.x >= GRID || head.y < 0 || head.y >= GRID || prev.some((p) => p.x === head.x && p.y === head.y)) {
          setOver(true);
          setRunning(false);
          sfx.hit();
          return prev;
        }
        const ate = head.x === food.x && head.y === food.y;
        const next = [head, ...(ate ? prev : prev.slice(0, -1))];
        if (ate) {
          sfx.flip();
          setFood(spawnFood(next));
          setScore((sc) => {
            const ns = sc + 1;
            if (ns > best) {
              setBest(ns);
              window.localStorage.setItem("parlor-snake-best", String(ns));
            }
            return ns;
          });
        }
        return next;
      });
    }, speedMs);
    return () => clearInterval(t);
  }, [running, over, food, speedMs, best]);

  const snakeSet = new Map<string, number>();
  snake.forEach((p, idx) => snakeSet.set(`${p.x},${p.y}`, idx));

  return (
    <div className="w-full max-w-[420px] mx-auto flex flex-col gap-4 items-center">
      <div className="w-full flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1.5">
          {([
            [190, "Slow"],
            [145, "Normal"],
            [95, "Fast"],
          ] as const).map(([ms, label]) => (
            <button
              key={label}
              type="button"
              onClick={() => setSpeedMs(ms)}
              className={cx(
                "h-7 px-3 rounded-full type-caption cursor-pointer border",
                speedMs === ms ? "bg-[#141413] text-[#faf9f5] border-[#141413]" : "bg-[var(--bg-card)] border-[var(--line)]"
              )}
            >
              {label}
            </button>
          ))}
        </div>
        <span className="type-mono-xs text-[var(--fg-muted)]">SCORE {score} · BEST {best}</span>
      </div>

      <div
        className="relative w-full aspect-square rounded-[12px] bg-[#141413] border-2 border-[#141413] grid p-1 touch-none"
        style={{ gridTemplateColumns: `repeat(${GRID}, minmax(0, 1fr))` }}
        onTouchStart={(e) => { touchRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; }}
        onTouchEnd={(e) => {
          if (!touchRef.current) return;
          const dx = e.changedTouches[0].clientX - touchRef.current.x;
          const dy = e.changedTouches[0].clientY - touchRef.current.y;
          touchRef.current = null;
          if (Math.max(Math.abs(dx), Math.abs(dy)) < 20) return;
          if (Math.abs(dx) > Math.abs(dy)) queueDir(dx > 0 ? "R" : "L");
          else queueDir(dy > 0 ? "D" : "U");
        }}
      >
        {Array.from({ length: GRID * GRID }).map((_, idx) => {
          const x = idx % GRID;
          const y = Math.floor(idx / GRID);
          const sIdx = snakeSet.get(`${x},${y}`);
          const isFood = food.x === x && food.y === y;
          return (
            <div key={idx} className="flex items-center justify-center p-[1px]">
              {sIdx !== undefined ? (
                <span className={cx("w-full h-full rounded-[3px]", sIdx === 0 ? "bg-[#65a36e]" : "bg-[#4d7c58]")} />
              ) : isFood ? (
                <span className="w-[82%] h-[82%] rounded-full bg-[#d4a63a]" />
              ) : null}
            </div>
          );
        })}

        {(!running || over) && (
          <div className="absolute inset-0 bg-[#141413]/82 text-[#faf9f5] rounded-[10px] flex flex-col items-center justify-center gap-3">
            <h3 className="type-heading-lg">{over ? `Score: ${score}` : "Snake"}</h3>
            <Button variant="light" onClick={reset}>
              <RotateCcw className="w-3.5 h-3.5" /> {over ? "Play again" : "Start"}
            </Button>
          </div>
        )}
      </div>

      {/* Mobile D-Pad */}
      <div className="grid grid-cols-3 gap-2">
        <div />
        <button type="button" onClick={() => queueDir("U")} aria-label="Up" className="w-14 h-12 rounded-[10px] bg-[var(--bg-card)] border border-[var(--line)] flex items-center justify-center cursor-pointer active:scale-95"><ArrowUp className="w-4 h-4" /></button>
        <div />
        <button type="button" onClick={() => queueDir("L")} aria-label="Left" className="w-14 h-12 rounded-[10px] bg-[var(--bg-card)] border border-[var(--line)] flex items-center justify-center cursor-pointer active:scale-95"><ArrowLeft className="w-4 h-4" /></button>
        <button type="button" onClick={() => queueDir("D")} aria-label="Down" className="w-14 h-12 rounded-[10px] bg-[var(--bg-card)] border border-[var(--line)] flex items-center justify-center cursor-pointer active:scale-95"><ArrowDown className="w-4 h-4" /></button>
        <button type="button" onClick={() => queueDir("R")} aria-label="Right" className="w-14 h-12 rounded-[10px] bg-[var(--bg-card)] border border-[var(--line)] flex items-center justify-center cursor-pointer active:scale-95"><ArrowRight className="w-4 h-4" /></button>
      </div>
    </div>
  );
}
