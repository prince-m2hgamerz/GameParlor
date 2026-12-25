"use client";

import React, { useEffect, useRef, useState } from "react";
import { RotateCcw, ArrowUp, ArrowDown, ArrowLeft, ArrowRight } from "lucide-react";
import { Button, cx } from "@/components/design-system";
import { sfx } from "@/lib/audio/sfx";

const GRID = 16;
type Pt = { x: number; y: number };
type Dir = "U" | "D" | "L" | "R";
type FruitKind = "gold" | "reverse" | "dodge";

interface Fruit extends Pt {
  kind: FruitKind;
  dodgedOnce?: boolean;
}

function randomFreeCell(occupied: Pt[]): Pt {
  const taken = new Set(occupied.map((p) => `${p.x},${p.y}`));
  const open: Pt[] = [];
  for (let x = 1; x < GRID - 1; x++) {
    for (let y = 1; y < GRID - 1; y++) {
      if (!taken.has(`${x},${y}`)) open.push({ x, y });
    }
  }
  return open[Math.floor(Math.random() * open.length)] || { x: 8, y: 8 };
}

export function RageSnakeGame() {
  const [snake, setSnake] = useState<Pt[]>([{ x: 7, y: 8 }, { x: 6, y: 8 }, { x: 5, y: 8 }]);
  const [blocks, setBlocks] = useState<Pt[]>([]);
  const [fruit, setFruit] = useState<Fruit>({ x: 11, y: 8, kind: "gold" });
  const [running, setRunning] = useState(false);
  const [over, setOver] = useState(false);
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(0);
  const [reversedUntil, setReversedUntil] = useState(0);
  const [trollNote, setTrollNote] = useState("Gold grows. Red inverts steering! Blue blocks trap!");

  const dirRef = useRef<Dir>("R");
  const nextDirRef = useRef<Dir>("R");
  const touchRef = useRef<Pt | null>(null);

  useEffect(() => {
    setBest(Number(window.localStorage.getItem("parlor-ragesnake-best") || "0"));
  }, []);

  const isReversed = Date.now() < reversedUntil;

  function queueDir(rawDir: Dir) {
    const revMap: Record<Dir, Dir> = { U: "D", D: "U", L: "R", R: "L" };
    const d = Date.now() < reversedUntil ? revMap[rawDir] : rawDir;
    const cur = dirRef.current;
    if ((d === "L" && cur === "R") || (d === "R" && cur === "L") || (d === "U" && cur === "D") || (d === "D" && cur === "U")) {
      return;
    }
    nextDirRef.current = d;
    if (!running && !over) setRunning(true);
  }

  function reset() {
    const init = [{ x: 7, y: 8 }, { x: 6, y: 8 }, { x: 5, y: 8 }];
    setSnake(init);
    setBlocks([]);
    setFruit({ ...randomFreeCell(init), kind: "gold" });
    dirRef.current = "R";
    nextDirRef.current = "R";
    setScore(0);
    setReversedUntil(0);
    setOver(false);
    setRunning(true);
    setTrollNote("Watch out — some apples dodge or reverse controls!");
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

        if (
          head.x < 0 ||
          head.x >= GRID ||
          head.y < 0 ||
          head.y >= GRID ||
          prev.some((p) => p.x === head.x && p.y === head.y) ||
          blocks.some((b) => b.x === head.x && b.y === head.y)
        ) {
          setOver(true);
          setRunning(false);
          sfx.hit();
          return prev;
        }

        // Sneaky dodging apple! Jumps away ONCE right when you're 1 square away!
        if (
          fruit.kind === "dodge" &&
          !fruit.dodgedOnce &&
          Math.abs(head.x - fruit.x) + Math.abs(head.y - fruit.y) <= 1 &&
          !(head.x === fruit.x && head.y === fruit.y)
        ) {
          const hop = randomFreeCell([...prev, ...blocks]);
          setFruit({ ...hop, kind: "dodge", dodgedOnce: true });
          setTrollNote("SIKE! That apple teleported!");
          sfx.flip();
        }

        const ate = head.x === fruit.x && head.y === fruit.y;
        const next = [head, ...(ate ? prev : prev.slice(0, -1))];

        if (ate) {
          const nextScore = score + (fruit.kind === "reverse" ? 2 : 1);
          setScore(nextScore);
          if (nextScore > best) {
            setBest(nextScore);
            window.localStorage.setItem("parlor-ragesnake-best", String(nextScore));
          }
          let nextBlocks = blocks;
          if (fruit.kind === "reverse") {
            setReversedUntil(Date.now() + 4200);
            setTrollNote("CURSED APPLE! Controls reversed for 4s!");
            sfx.invalid();
          } else {
            sfx.flip();
            if (nextScore % 2 === 0 && blocks.length < 8) {
              const blk = randomFreeCell([...next, ...blocks]);
              nextBlocks = [...blocks, blk];
              setBlocks(nextBlocks);
              setTrollNote("Sneaky brick dropped on board!");
            } else {
              setTrollNote("Nice! Keep dodging blocks.");
            }
          }
          const roll = Math.random();
          const nextKind: FruitKind =
            roll < 0.32 ? "reverse" : roll < 0.62 ? "dodge" : "gold";
          const nf = randomFreeCell([...next, ...nextBlocks]);
          setFruit({ ...nf, kind: nextKind, dodgedOnce: false });
        }

        return next;
      });
    }, 135);
    return () => clearInterval(t);
  }, [running, over, fruit, blocks, score, best]);

  const snakeMap = new Map<string, number>();
  snake.forEach((p, i) => snakeMap.set(`${p.x},${p.y}`, i));
  const blockSet = new Set(blocks.map((b) => `${b.x},${b.y}`));

  return (
    <div className="w-full max-w-[440px] mx-auto flex flex-col gap-4 items-center board-lock touch-game">
      <div className="w-full h-9 rounded-[10px] bg-[var(--bg-card)] border border-[var(--line)] px-3.5 flex items-center justify-between gap-2">
        <span className={cx("type-caption truncate", isReversed && "text-[#b94a3e] font-semibold")}>
          {isReversed ? "REVERSED! · " : ""}
          {trollNote}
        </span>
        <span className="type-mono-xs text-[var(--fg-muted)] shrink-0">
          {score} · BEST {best}
        </span>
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
          const sIdx = snakeMap.get(`${x},${y}`);
          const isFood = fruit.x === x && fruit.y === y;
          const isBlk = blockSet.has(`${x},${y}`);
          return (
            <div key={idx} className="flex items-center justify-center p-[1px]">
              {sIdx !== undefined ? (
                <span
                  className={cx(
                    "w-full h-full rounded-[3px]",
                    sIdx === 0 ? (isReversed ? "bg-[#e26d61]" : "bg-[#65a36e]") : "bg-[#4d7c58]"
                  )}
                />
              ) : isBlk ? (
                <span className="w-full h-full rounded-[2px] bg-[#355e8a]" />
              ) : isFood ? (
                <span
                  className={cx(
                    "w-[84%] h-[84%] rounded-full",
                    fruit.kind === "reverse"
                      ? "bg-[#b94a3e]"
                      : fruit.kind === "dodge"
                        ? "bg-[#6e5c82]"
                        : "bg-[#d4a63a]"
                  )}
                />
              ) : null}
            </div>
          );
        })}

        {(!running || over) && (
          <div className="absolute inset-0 bg-[#141413]/82 text-[#faf9f5] rounded-[10px] flex flex-col items-center justify-center gap-3 p-4 text-center">
            <h3 className="type-heading-lg">{over ? `Trolled! Score: ${score}` : "Troll Snake"}</h3>
            <p className="type-micro text-[#b0aea5]">Gold = +1 · Purple = Dodges · Red = Inverts Controls (+2)</p>
            <Button variant="light" onClick={reset}>
              <RotateCcw className="w-3.5 h-3.5" /> {over ? "Retry" : "Start"}
            </Button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-3 gap-2 select-none">
        <div />
        <button type="button" onClick={() => queueDir("U")} aria-label="Up" className="w-14 h-12 rounded-[10px] bg-[var(--bg-card)] border border-[var(--line-strong)] flex items-center justify-center cursor-pointer active:scale-95"><ArrowUp className="w-4 h-4" /></button>
        <div />
        <button type="button" onClick={() => queueDir("L")} aria-label="Left" className="w-14 h-12 rounded-[10px] bg-[var(--bg-card)] border border-[var(--line-strong)] flex items-center justify-center cursor-pointer active:scale-95"><ArrowLeft className="w-4 h-4" /></button>
        <button type="button" onClick={() => queueDir("D")} aria-label="Down" className="w-14 h-12 rounded-[10px] bg-[var(--bg-card)] border border-[var(--line-strong)] flex items-center justify-center cursor-pointer active:scale-95"><ArrowDown className="w-4 h-4" /></button>
        <button type="button" onClick={() => queueDir("R")} aria-label="Right" className="w-14 h-12 rounded-[10px] bg-[var(--bg-card)] border border-[var(--line-strong)] flex items-center justify-center cursor-pointer active:scale-95"><ArrowRight className="w-4 h-4" /></button>
      </div>
    </div>
  );
}
